// The login screen: the wallpaper for this time of day behind the user list,
// blurred for the password, like the lock screen.

import Clutter from 'gi://Clutter';
import Gio from 'gi://Gio';
import GnomeDesktop from 'gi://GnomeDesktop';
import Shell from 'gi://Shell';
import St from 'gi://St';

import {InjectionManager} from 'resource:///org/gnome/shell/extensions/extension.js';
import {LoginDialog} from 'resource:///org/gnome/shell/gdm/loginDialog.js';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import * as Sun from './sun.js';

const WALLPAPERS = '/usr/share/backgrounds/fjord';
const USERS = {brightness: 0.7, radius: 1};
const PROMPT = {brightness: 0.55, radius: 70};
const FADE_TIME = 300;

export class LoginScreen {
    constructor() {
        this._look = USERS;
        this._group = new Clutter.Actor();
        Main.screenShield?._lockDialogGroup.insert_child_at_index(this._group, 0);

        this._clock = new GnomeDesktop.WallClock();
        this._clock.connectObject('notify::clock', () => this._updatePicture(), this);
        Main.layoutManager.connectObject('monitors-changed',
            () => this._createBackgrounds(), this);
        this._createBackgrounds();

        const login = this;
        this._injections = new InjectionManager();
        this._injections.overrideMethod(LoginDialog.prototype, '_showUserList',
            original => function (...args) {
                original.call(this, ...args);
                login._fadeTo(USERS);
            });
        this._injections.overrideMethod(LoginDialog.prototype, '_showPrompt',
            original => function (...args) {
                original.call(this, ...args);
                login._fadeTo(PROMPT);
            });
    }

    destroy() {
        this._injections.clear();
        Main.layoutManager.disconnectObject(this);
        this._clock.disconnectObject(this);
        this._clock.run_dispose();
        this._group.destroy();
    }

    _createBackgrounds() {
        this._group.destroy_all_children();
        for (const {x, y, width, height} of Main.layoutManager.monitors) {
            const effect = new Shell.BlurEffect({name: 'blur'});
            this._group.add_child(new St.Widget({x, y, width, height, effect}));
        }
        this._picture = null;
        this._updatePicture();
        this._fadeTo(this._look, 0);
    }

    _updatePicture() {
        const {picture} = Sun.skyAt(Date.now(), Sun.placeFor(this._clock.timezone));
        if (picture === this._picture)
            return;
        this._picture = picture;
        const uri = Gio.File.new_for_path(`${WALLPAPERS}/${picture}.jpg`).get_uri();
        for (const widget of this._group)
            widget.style = `background-image: url("${uri}"); background-size: cover;`;
    }

    _fadeTo(look, duration = FADE_TIME) {
        this._look = look;
        const {scaleFactor} = St.ThemeContext.get_for_stage(global.stage);
        const mode = Clutter.AnimationMode.EASE_OUT_QUAD;
        for (const widget of this._group) {
            widget.ease_property('@effects.blur.brightness', look.brightness, {duration, mode});
            widget.ease_property('@effects.blur.radius', look.radius * scaleFactor, {duration, mode});
        }
    }
}
