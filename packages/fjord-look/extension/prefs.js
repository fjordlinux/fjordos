import Adw from 'gi://Adw';
import Gio from 'gi://Gio';

import {ExtensionPreferences} from 'resource:///org/gnome/Shell/Extensions/js/extensions/prefs.js';

const SWITCHES = [
    ['follow-sun', 'Follow the Sun', 'Light at sunrise, dark at sunset, for the city of your time zone'],
    ['start-on-desktop', 'Start on the Desktop', 'Instead of the overview, after login'],
    ['clear-panel', 'Clear Top Bar', 'Solid while a window touches it'],
];

export default class FjordLookPreferences extends ExtensionPreferences {
    fillPreferencesWindow(window) {
        const settings = this.getSettings();
        const group = new Adw.PreferencesGroup();
        for (const [key, title, subtitle] of SWITCHES) {
            const row = new Adw.SwitchRow({title, subtitle});
            settings.bind(key, row, 'active', Gio.SettingsBindFlags.DEFAULT);
            group.add(row);
        }
        const page = new Adw.PreferencesPage();
        page.add(group);
        window.add(page);
        window._settings = settings;
    }
}
