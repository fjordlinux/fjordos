import {Extension} from 'resource:///org/gnome/shell/extensions/extension.js';

import {ClearPanel} from './clearPanel.js';
import {Daylight} from './daylight.js';
import {LockScreen} from './lockScreen.js';

// Also runs on the lock screen ("unlock-dialog" in metadata.json): it styles
// that screen, and sunrise or sunset may come while the computer is locked.
export default class FjordLook extends Extension {
    enable() {
        const settings = this.getSettings();
        this._parts = [
            new Daylight(settings),
            new ClearPanel(settings),
            new LockScreen(),
        ];
    }

    disable() {
        this._parts.forEach(part => part.destroy());
        this._parts = null;
    }
}
