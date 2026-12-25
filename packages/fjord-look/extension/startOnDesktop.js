// After login, show the desktop. GNOME opens its overview instead.

import * as Main from 'resource:///org/gnome/shell/ui/main.js';

export class StartOnDesktop {
    constructor(settings) {
        // Only while GNOME Shell starts, not when the extension is turned on later.
        if (!settings.get_boolean('start-on-desktop') ||
                !Main.layoutManager._startingUp || !Main.sessionMode.hasOverview)
            return;
        // GNOME Shell reads this once to choose what to start with.
        Main.sessionMode.hasOverview = false;
        this._waiting = true;
        Main.layoutManager.connectObject('startup-complete', () => this._restore(), this);
    }

    destroy() {
        this._restore();
        Main.layoutManager.disconnectObject(this);
    }

    _restore() {
        if (this._waiting)
            Main.sessionMode.hasOverview = true;
        this._waiting = false;
    }
}
