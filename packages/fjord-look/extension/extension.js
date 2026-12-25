import {Extension} from 'resource:///org/gnome/shell/extensions/extension.js';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {ClearPanel} from './clearPanel.js';
import {Daylight} from './daylight.js';
import {LockScreen} from './lockScreen.js';
import {LoginScreen} from './loginScreen.js';
import {StartOnDesktop} from './startOnDesktop.js';

// Also runs on the lock screen ("unlock-dialog" in metadata.json): it styles
// that screen, and sunrise or sunset may come while the computer is locked.
// On the login screen ("gdm"), only the part for that screen runs.
export default class FjordLook extends Extension {
    enable() {
        if (Main.sessionMode.isGreeter) {
            this._parts = [new LoginScreen()];
            return;
        }
        const settings = this.getSettings();
        this._parts = [
            new StartOnDesktop(settings),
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
