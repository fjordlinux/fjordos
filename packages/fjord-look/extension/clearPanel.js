// A top bar that shows the wallpaper, and turns solid under a window.

import Gio from 'gi://Gio';
import GdkPixbuf from 'gi://GdkPixbuf';
import Meta from 'gi://Meta';
import St from 'gi://St';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';

const CLASSES = ['fjord-clear', 'fjord-dark-ink', 'fjord-shade'];
// Relative luminance of the two text colors in the stylesheets
const LIGHT_INK = 1;
const DARK_INK = 0.014;
// Below this, text gets a soft shade behind it
const MIN_CONTRAST = 4;

function luminance(r, g, b) {
    const linear = [r, g, b].map(v => {
        v /= 255;
        return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2];
}

function contrast(a, b) {
    return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

/**
 * Pick the text color that stays readable along the top of a picture.
 *
 * @param {GdkPixbuf.Pixbuf} pixbuf a small version of the wallpaper
 * @returns {{dark: boolean, shade: boolean}}
 */
function inkFor(pixbuf) {
    const pixels = pixbuf.get_pixels();
    const channels = pixbuf.get_n_channels();
    const rows = Math.max(1, Math.round(pixbuf.get_height() * 0.05));
    const values = [];
    for (let y = 0; y < rows; y++) {
        for (let x = 0; x < pixbuf.get_width(); x++) {
            const i = y * pixbuf.get_rowstride() + x * channels;
            values.push(luminance(pixels[i], pixels[i + 1], pixels[i + 2]));
        }
    }
    values.sort((a, b) => a - b);
    const low = values[Math.floor(values.length * 0.05)];
    const high = values[Math.floor(values.length * 0.95)];

    const withLight = contrast(LIGHT_INK, high);
    const withDark = contrast(DARK_INK, low);
    return {
        dark: withDark > withLight,
        shade: Math.max(withDark, withLight) < MIN_CONTRAST,
    };
}

export class ClearPanel {
    constructor(settings) {
        this._settings = settings;
        this._background = new Gio.Settings({schema_id: 'org.gnome.desktop.background'});
        this._interface = new Gio.Settings({schema_id: 'org.gnome.desktop.interface'});
        // Until the wallpaper is read, and for wallpapers that cannot be
        this._ink = {dark: false, shade: true};

        this._settings.connectObject('changed::clear-panel', () => this._update(), this);
        for (const key of ['picture-uri', 'picture-uri-dark', 'picture-options'])
            this._background.connectObject(`changed::${key}`, () => this._readWallpaper(), this);
        this._interface.connectObject('changed::color-scheme',
            () => this._readWallpaper(), this);
        St.Settings.get().connectObject('notify::high-contrast', () => this._update(), this);

        Main.overview.connectObject(
            'showing', () => this._update(),
            'hidden', () => this._update(), this);
        Main.sessionMode.connectObject('updated', () => this._update(), this);
        Main.layoutManager.connectObject('monitors-changed', () => this._update(), this);
        global.workspace_manager.connectObject('active-workspace-changed',
            () => this._update(), this);

        for (const actor of global.window_group)
            this._track(actor);
        global.window_group.connectObject(
            'child-added', (_group, actor) => this._track(actor),
            'child-removed', (_group, actor) => {
                actor.disconnectObject(this);
                this._update();
            }, this);

        // At log out the panel goes away before the windows do
        Main.panel.connectObject('destroy', () => this._disconnect(), this);

        this._readWallpaper();
    }

    destroy() {
        this._disconnect();
        for (const name of CLASSES)
            Main.panel.remove_style_class_name(name);
    }

    _disconnect() {
        this._cancellable?.cancel();
        for (const actor of global.window_group)
            actor.disconnectObject(this);
        for (const object of [
            this._settings, this._background, this._interface, St.Settings.get(),
            Main.overview, Main.sessionMode, Main.layoutManager,
            global.workspace_manager, global.window_group, Main.panel,
        ])
            object.disconnectObject(this);
    }

    _track(actor) {
        if (!(actor instanceof Meta.WindowActor))
            return;
        actor.connectObject(
            'notify::allocation', () => this._update(),
            'notify::visible', () => this._update(), this);
        this._update();
    }

    _windowTouchesPanel() {
        const monitor = Main.layoutManager.primaryMonitor;
        if (!monitor)
            return false;
        const {scaleFactor} = St.ThemeContext.get_for_stage(global.stage);
        const limit = monitor.y + Main.panel.height + 4 * scaleFactor;
        return global.window_group.get_children().some(actor => {
            const window = actor instanceof Meta.WindowActor ? actor.metaWindow : null;
            return window && actor.visible &&
                window.showing_on_its_workspace() &&
                window.is_on_primary_monitor() &&
                window.get_window_type() !== Meta.WindowType.DESKTOP &&
                !window.skip_taskbar &&
                window.get_frame_rect().y < limit;
        });
    }

    _update() {
        const clear = this._settings.get_boolean('clear-panel') &&
            !Main.sessionMode.isLocked &&
            !Main.overview.visible &&
            !St.Settings.get().high_contrast &&
            !this._windowTouchesPanel();
        const wanted = {
            'fjord-clear': clear,
            'fjord-dark-ink': clear && this._ink.dark,
            'fjord-shade': clear && this._ink.shade,
        };
        for (const name of CLASSES) {
            if (wanted[name])
                Main.panel.add_style_class_name(name);
            else
                Main.panel.remove_style_class_name(name);
        }
    }

    _readWallpaper() {
        this._cancellable?.cancel();
        const cancellable = this._cancellable = new Gio.Cancellable();

        const dark = this._interface.get_string('color-scheme') === 'prefer-dark';
        const uri = this._background.get_string(dark ? 'picture-uri-dark' : 'picture-uri');
        const finish = ink => {
            this._ink = ink;
            this._update();
        };
        const giveUp = () => finish({dark: false, shade: true});

        if (!uri || uri.endsWith('.xml') ||
            this._background.get_string('picture-options') === 'none') {
            giveUp();
            return;
        }
        Gio.File.new_for_uri(uri).read_async(0, cancellable, (file, result) => {
            try {
                const stream = file.read_finish(result);
                GdkPixbuf.Pixbuf.new_from_stream_at_scale_async(
                    stream, 160, -1, true, cancellable, (_source, res) => {
                        try {
                            finish(inkFor(GdkPixbuf.Pixbuf.new_from_stream_finish(res)));
                        } catch (e) {
                            if (!e.matches?.(Gio.IOErrorEnum, Gio.IOErrorEnum.CANCELLED))
                                giveUp();
                        }
                    });
            } catch (e) {
                if (!e.matches?.(Gio.IOErrorEnum, Gio.IOErrorEnum.CANCELLED))
                    giveUp();
            }
        });
    }
}
