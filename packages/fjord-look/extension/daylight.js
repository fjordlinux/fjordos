// Light by day, dark by night, and the wallpaper that goes with it.

import Gio from 'gi://Gio';
import GnomeDesktop from 'gi://GnomeDesktop';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import * as Sun from './sun.js';

const WALLPAPERS = 'file:///usr/share/backgrounds/fjord';
// The entry in Settings that means "changes through the day"
const MOVING_WALLPAPER = `${WALLPAPERS}/lysefjord.xml`;

export class Daylight {
    constructor(settings) {
        this._settings = settings;
        this._interface = new Gio.Settings({schema_id: 'org.gnome.desktop.interface'});
        this._background = new Gio.Settings({schema_id: 'org.gnome.desktop.background'});

        // Ticks every minute, also right after waking from sleep
        this._clock = new GnomeDesktop.WallClock();
        this._clock.connectObject(
            'notify::clock', () => this._update(),
            'notify::timezone', () => this._findPlace(), this);
        this._settings.connectObject('changed::follow-sun', () => {
            // Turning it on applies the right style at once
            this._settings.reset('last-period');
            this._update();
        }, this);
        this._interface.connectObject('changed::color-scheme',
            () => this._completeLight(), this);
        this._background.connectObject('changed::picture-uri',
            () => this._update(), this);

        this._completeLight();
        this._findPlace();
    }

    destroy() {
        this._clock.disconnectObject(this);
        this._clock.run_dispose();
        this._settings.disconnectObject(this);
        this._interface.disconnectObject(this);
        this._background.disconnectObject(this);
        if (this._wallpaperIsOurs())
            this._setWallpaper(MOVING_WALLPAPER);
        this._settings.reset('last-wallpaper');
    }

    _findPlace() {
        this._place = Sun.placeFor(this._clock.timezone);
        this._update();
    }

    // GNOME's switch goes between dark and "default", where apps are light but
    // menus and the app list stay dark. In Fjord, light means light everywhere.
    _completeLight() {
        if (this._interface.get_string('color-scheme') === 'default')
            this._interface.set_string('color-scheme', 'prefer-light');
    }

    _update() {
        const {dark, period, picture} = Sun.skyAt(Date.now(), this._place);

        // Once per sunrise and sunset, so that a manual change lasts until then
        if (this._settings.get_boolean('follow-sun') &&
            this._settings.get_string('last-period') !== period) {
            this._settings.set_string('last-period', period);
            const scheme = dark ? 'prefer-dark' : 'prefer-light';
            if (this._interface.get_string('color-scheme') !== scheme) {
                if (!Main.sessionMode.isLocked)
                    Main.layoutManager.screenTransition.run();
                this._interface.set_string('color-scheme', scheme);
            }
        }

        const uri = `${WALLPAPERS}/${picture}.jpg`;
        if (this._wallpaperIsOurs() && this._background.get_string('picture-uri') !== uri)
            this._setWallpaper(uri);
    }

    _wallpaperIsOurs() {
        const current = this._background.get_string('picture-uri');
        return current === MOVING_WALLPAPER ||
            current === this._settings.get_string('last-wallpaper');
    }

    _setWallpaper(uri) {
        this._settings.set_string('last-wallpaper', uri);
        this._background.set_string('picture-uri-dark', uri);
        this._background.set_string('picture-uri', uri);
    }
}
