// Sunrise and sunset for the city that the time zone is named after.
// No location service and no network needed. Accurate to a few minutes for
// that city, and off by up to about an hour at the edges of a wide zone.

import Gio from 'gi://Gio';
import GLib from 'gi://GLib';

const DAY = 86400000;
const MINUTE = 60000;
const RAD = Math.PI / 180;
const ZONE_TAB = '/usr/share/zoneinfo/zone.tab';

/**
 * Parse an ISO 6709 number such as +5230 or -0731020.
 *
 * @param {string} text sign, degrees, minutes and optional seconds
 * @param {number} degreeDigits 2 for latitude, 3 for longitude
 * @returns {number} degrees
 */
function parseAngle(text, degreeDigits) {
    const digits = text.slice(1);
    const degrees = Number(digits.slice(0, degreeDigits));
    const minutes = Number(digits.slice(degreeDigits, degreeDigits + 2));
    const seconds = Number(digits.slice(degreeDigits + 2) || 0);
    return (text[0] === '-' ? -1 : 1) * (degrees + minutes / 60 + seconds / 3600);
}

/**
 * @param {string} table contents of zone.tab
 * @param {string} zone such as Europe/Berlin
 * @returns {{latitude: number, longitude: number}|null}
 */
export function findPlace(table, zone) {
    for (const line of table.split('\n')) {
        const [, position, name] = line.split('\t');
        if (line.startsWith('#') || name?.trim() !== zone)
            continue;
        const match = position.match(/^([+-]\d+)([+-]\d+)$/);
        if (match) {
            return {
                latitude: parseAngle(match[1], 2),
                longitude: parseAngle(match[2], 3),
            };
        }
    }
    return null;
}

/**
 * @param {GLib.TimeZone} timeZone the current time zone
 * @returns {{latitude: number, longitude: number}} its city, or for zones
 *   without one, the equator at the right offset (sunrise 6:00, sunset 18:00)
 */
export function placeFor(timeZone) {
    try {
        const [, bytes] = Gio.File.new_for_path(ZONE_TAB).load_contents(null);
        const place = findPlace(new TextDecoder().decode(bytes), timeZone.get_identifier());
        if (place)
            return place;
    } catch (e) {
        console.warn(`Fjord Look: cannot read ${ZONE_TAB}: ${e.message}`);
    }
    const offset = GLib.DateTime.new_now(timeZone).get_utc_offset() / 3600000000;
    return {latitude: 0, longitude: offset * 15};
}

/**
 * The sun's day around a moment, from one solar midnight to the next.
 * Uses the sunrise equation.
 *
 * @param {number} now milliseconds since 1970
 * @param {{latitude: number, longitude: number}} place where
 * @returns {{day: number, sunrise: number, sunset: number}}
 */
export function sunAt(now, {latitude, longitude}) {
    // Days since 1 January 2000, 12:00 UTC
    const epoch = Date.UTC(2000, 0, 1, 12);
    const day = Math.round((now - epoch) / DAY + longitude / 360);
    const mean = day - longitude / 360;

    const anomaly = (357.5291 + 0.98560028 * mean) * RAD;
    const center = 1.9148 * Math.sin(anomaly) + 0.02 * Math.sin(2 * anomaly) +
        0.0003 * Math.sin(3 * anomaly);
    const ecliptic = anomaly + (center + 180 + 102.9372) * RAD;
    const noon = epoch + DAY * (mean + 0.0053 * Math.sin(anomaly) -
        0.0069 * Math.sin(2 * ecliptic));

    const sinDeclination = Math.sin(ecliptic) * Math.sin(23.44 * RAD);
    const cosDeclination = Math.cos(Math.asin(sinDeclination));
    const cosHour = (Math.sin(-0.833 * RAD) - Math.sin(latitude * RAD) * sinDeclination) /
        (Math.cos(latitude * RAD) * cosDeclination);

    // Where the sun stays up or down all day, 6:00 to 18:00 solar time
    const half = Math.abs(cosHour) > 1
        ? DAY / 4
        : Math.acos(cosHour) / (2 * Math.PI) * DAY;
    return {day, sunrise: noon - half, sunset: noon + half};
}

/**
 * @param {number} now milliseconds since 1970
 * @param {{latitude: number, longitude: number}} place where
 * @returns {{dark: boolean, period: string, picture: string}} period names
 *   this one day or night, and picture is the wallpaper for this time
 */
export function skyAt(now, place) {
    const {day, sunrise, sunset} = sunAt(now, place);
    const dark = now < sunrise || now >= sunset;
    const period = dark
        ? `night-${now < sunrise ? day - 1 : day}`
        : `day-${day}`;

    // A quarter of the day each for morning and evening, at most two hours,
    // so that short winter days keep some daylight
    const edge = Math.min((sunset - sunrise) / 4, 120 * MINUTE);
    let picture = 'night';
    if (now >= sunrise - 30 * MINUTE && now < sunrise + edge)
        picture = 'morning';
    else if (now >= sunrise + edge && now < sunset - edge)
        picture = 'day';
    else if (now >= sunset - edge && now < sunset + 45 * MINUTE)
        picture = 'evening';

    return {dark, period, picture};
}
