// The wallpaper stays clear behind the clock, and blurs for the password.
// The clock sits in the upper part of the screen, where most wallpapers have sky.

import St from 'gi://St';

import {InjectionManager} from 'resource:///org/gnome/shell/extensions/extension.js';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import {UnlockDialog} from 'resource:///org/gnome/shell/ui/unlockDialog.js';

// The effect leaves out the brightness at radius 0
const CLOCK = {brightness: 0.75, radius: 1};
const PROMPT = {brightness: 0.55, radius: 70};
const CLOCK_RAISE = 0.17; // of the screen height

function mix(from, to, progress) {
    return from + (to - from) * progress;
}

function clockRaise() {
    return (Main.layoutManager.primaryMonitor?.height ?? 0) * CLOCK_RAISE;
}

function updateBackground(dialog) {
    const {scaleFactor} = St.ThemeContext.get_for_stage(global.stage);
    const progress = Math.min(Math.max(dialog._adjustment.value, 0), 1);
    for (const widget of dialog._backgroundGroup) {
        widget.get_effect('blur')?.set({
            brightness: mix(CLOCK.brightness, PROMPT.brightness, progress),
            radius: Math.round(mix(CLOCK.radius, PROMPT.radius, progress) * scaleFactor),
        });
    }
}

export class LockScreen {
    constructor() {
        this._injections = new InjectionManager();
        this._injections.overrideMethod(UnlockDialog.prototype, '_updateBackgroundEffects',
            () => function () {
                updateBackground(this);
            });
        this._injections.overrideMethod(UnlockDialog.prototype, '_setTransitionProgress',
            original => function (progress) {
                original.call(this, progress);
                this._clock.translation_y -= clockRaise();
                updateBackground(this);
            });
        // A new lock screen starts here, without a transition
        this._injections.overrideMethod(UnlockDialog.prototype, '_showClock',
            original => function () {
                original.call(this);
                if (this._adjustment.value === 0)
                    this._clock.translation_y = -clockRaise();
            });
        this._refresh();
    }

    destroy() {
        this._injections.clear();
        this._refresh();
    }

    // The lock screen may already be showing
    _refresh() {
        const dialog = Main.screenShield?._dialog;
        dialog?._updateBackgroundEffects?.();
        dialog?._setTransitionProgress?.(dialog._adjustment.value);
    }
}
