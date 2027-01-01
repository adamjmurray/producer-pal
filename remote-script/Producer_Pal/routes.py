# Copyright (C) Producer Pal contributors
# SPDX-License-Identifier: MIT

"""What the HTTP routes do. Every function here runs on Live's main thread."""

from . import browser, hot_reload, hotswap, undo
from .conversions import ROUTES as _CONVERSION_ROUTES
from .device_basics import ROUTES as _DEVICE_BASICS_ROUTES
from .device_conversions import ROUTES as _DEVICE_CONVERSION_ROUTES
from .device_copy import ROUTES as _DEVICE_COPY_ROUTES
from .envelopes import ROUTES as _ENVELOPE_ROUTES
from .errors import RouteError
from .params import parse_index
from .preset_guard import (
    remove_hotswapped_producer_pal,
    remove_loaded_producer_pal,
)
from .producer_pal_device import (
    holds_producer_pal,
    is_producer_pal,
    producer_pal_at,
    top_level_producer_pals,
)
from .generated_device import POST_ONLY as _GENERATED_DEVICE_POST_ONLY
from .generated_device import ROUTES as _GENERATED_DEVICE_ROUTES
from .plugin_host_slots import ROUTES as _PLUGIN_HOST_SLOT_ROUTES
from .rack_macros import ROUTES as _RACK_MACRO_ROUTES
from .simpler_settings import ROUTES as _SIMPLER_ROUTES
from .undo import ROUTES as _UNDO_ROUTES
from .version import VERSION, build_commit

# The generative UI's routes. Only a gen-UI build ships gen_ui_routes.py, so a
# missing module means a release build, not a broken install. Any other import
# error still surfaces.
try:
    from .gen_ui_routes import POST_ONLY as _GEN_UI_POST_ONLY
    from .gen_ui_routes import ROUTES as _GEN_UI_ROUTES
except ModuleNotFoundError as err:
    if err.name != __package__ + ".gen_ui_routes":
        raise
    _GEN_UI_POST_ONLY = tuple()
    _GEN_UI_ROUTES = {}

# A new track's type follows what's being loaded. When that's unknown (plugins),
# use MIDI: Live refuses an instrument on an audio track and makes a track of
# its own. Clients that know a plugin is an effect pass track_type.
TRACK_TYPE_FOR_KIND = {
    "instrument": "midi",
    "midi-effect": "midi",
    "audio-effect": "audio",
}
UNKNOWN_KIND_TRACK_TYPE = "midi"

# These types are named after the kind of device they hold.
KIND_TYPES = ("audio-effect", "instrument", "midi-effect")

# In the Max for Live section, the top folder says what a device is.
MFL_FOLDER_KINDS = {
    "Max Audio Effect": "audio-effect",
    "Max Instrument": "instrument",
    "Max MIDI Effect": "midi-effect",
}

# The `type` that names a file on disk by its absolute `path`.
FILE_TYPE = "file"

# Preset files a plug-in saves for itself. Loaded onto that plug-in, Live keeps
# the device and its name (measured with VST3), so nothing shows it loaded.
PLUGIN_PRESET_SUFFIXES = (".vstpreset", ".fxp", ".fxb", ".aupreset")

# Plugins often exist as AU, VST and VST3 under the same name, so ambiguity is
# normal - report the candidates instead of guessing.
MAX_CANDIDATES = 25
MAX_CHOICES = 50


def ping(bridge, params):
    app = bridge.app
    version = "%s.%s.%s" % (
        app.get_major_version(),
        app.get_minor_version(),
        app.get_bugfix_version(),
    )
    return {
        "ok": True,
        "live_version": version,
        "script_version": VERSION,
        # Where Live finds the files this script loads. None when unknown.
        "user_library": browser.user_library(),
        # getattr: a hot reload can put this route on a bridge from before it had one.
        "port": getattr(bridge, "port", None),
        # Of the implementation files when they were last loaded.
        "source_hash": hot_reload.loaded_hash,
        # Of every file as loaded: which build Live runs.
        "script_build": hot_reload.build_hash,
        # The commit of the device that installed this copy. Diagnostic only.
        "script_commit": build_commit(),
    }


def list_items(bridge, params):
    item_type = params.get("type")
    root, devices_only = _type_root(bridge, item_type)
    start, start_path = _resolve(root, params.get("path"))
    query = params.get("q")

    stop = False

    if not _as_bool(params.get("recursive", True)):
        items = browser.list_children(start, start_path, query)
    elif _as_bool(params.get("presets", False)):
        items = browser.list_presets(start, start_path, query)
    else:
        stop = _as_bool(params.get("plugins_only", False))
        items = browser.list_loadable(start, start_path, devices_only, query, stop)

    reply = {"type": item_type, "path": start_path, "count": len(items), "items": items}

    if stop:
        # Tells the caller this script knows the param: an older one ignores it.
        reply["plugins_only"] = True

    return reply


def load(bridge, params):
    item, path, kind = _find_item(bridge, params)
    song = bridge.song

    is_pal_item = is_producer_pal(item.name)
    if is_pal_item:
        _refuse_second_producer_pal(song)

    default_track_type = TRACK_TYPE_FOR_KIND.get(kind, UNKNOWN_KIND_TRACK_TYPE)
    track, created = _target_track(song, params, default_track_type)

    before = list(track.devices)
    try:
        removed = _load_onto(bridge, item, track, before, created, is_pal_item)
        reply = {
            "loaded": {"name": item.name, "path": path, "kind": kind},
            "track": {"index": list(song.tracks).index(track), "name": track.name},
            "devices": [device.name for device in track.devices],
        }
        if removed:
            reply["removed_producer_pal"] = True
        return reply
    except RouteError:
        raise
    except Exception as err:
        if created:
            _fail_after_creating_track(song, track, before, item.name, err)
        raise


def _load_onto(bridge, item, track, before, created, is_pal_item):
    """Load `item` onto `track`. True when Producer Pal was deleted from it."""
    song = bridge.song
    # load_item loads into whatever track is selected, so select it first.
    song.view.selected_track = track
    live_browser = bridge.app.browser
    # In hotswap mode (Live's own, or ours left on) load_item replaces the
    # target device instead of adding one.
    live_browser.hotswap_target = None
    live_browser.load_item(item)
    # Producer Pal itself loads when the Set has none; a preset never keeps it.
    return not is_pal_item and remove_loaded_producer_pal(
        song, track, before, created
    )


def _fail_after_creating_track(song, track, before, item_name, err):
    """Raise 500 after a failure on a track this load made.

    Nothing landed: delete the empty track. Something did (or can't be told):
    keep it, since the load itself worked. `changed` says whether the Set still
    differs.
    """
    reason = "%s: %s" % (type(err).__name__, err)
    if _device_landed(track, before):
        raise RouteError(
            500,
            "%r was loaded onto the new track, but the request then failed (%s); "
            "check the Set before retrying" % (item_name, reason),
            changed=True,
        )
    try:
        song.delete_track(list(song.tracks).index(track))
    except Exception as delete_err:
        raise RouteError(
            500,
            "loading %r failed (%s), and the new track couldn't be removed "
            "(%s); delete it by hand" % (item_name, reason, delete_err),
            changed=True,
        )
    raise RouteError(
        500,
        "loading %r failed (%s); the new track was removed" % (item_name, reason),
        changed=False,
    )


def _device_landed(track, before):
    """True when the track has a device it lacked before, or can't be read."""
    try:
        return any(device not in before for device in track.devices)
    except Exception:
        return True


def hotswap_device(bridge, params):
    item, path, kind = _find_item(bridge, params)
    if is_producer_pal(item.name):
        raise RouteError(409, "Producer Pal can't be loaded onto another device")

    song = bridge.song
    device_path = params.get("device_path")
    try:
        device = hotswap.device_at(song, device_path)
    except hotswap.DevicePathError as err:
        raise RouteError(400, str(err))

    # Devices can shift while a request waits in the queue.
    expected = params.get("device_name")
    if expected is not None and device.name != expected:
        raise RouteError(
            409, "the device there is now %r, not %r" % (device.name, expected)
        )

    # After the load, any Producer Pal inside the device is deleted.
    if holds_producer_pal(device):
        raise RouteError(
            409,
            "a preset can't be loaded onto the Producer Pal device or a rack "
            "holding it",
        )

    device_kind = hotswap.device_kind(device)
    if kind and device_kind and kind != device_kind:
        raise RouteError(
            409,
            "%r is %s, and the device is %s"
            % (item.name, _kind_words(kind), _kind_words(device_kind)),
        )

    before_name = device.name
    try:
        after = hotswap.hotswap(bridge.app.browser, item, device, device_path, song)
        removed = remove_hotswapped_producer_pal(song, device_path)
    except hotswap.DevicePathError as err:
        # Live has already swapped it; only reading the slot back failed.
        raise RouteError(
            500,
            "Live loaded %r onto the device, but the device at %s couldn't be "
            "read back (%s); read the device to check what's there"
            % (item.name, device_path, err),
            changed=True,
        )
    replaced = after != device
    # A preset for a different kind of device loads nothing. When the kind was
    # unknown up front, an untouched device is the only sign. A kept device is
    # renamed after the preset, so one already named for it counts as loaded,
    # and so does a plug-in's own preset, which Live never renames it for.
    if (
        kind is None
        and not replaced
        and after.name == before_name
        and not browser.same_name(after.name, item.name)
        and not _own_plugin_preset(after, path)
    ):
        raise RouteError(
            409,
            "Live didn't load %r onto %r; it may be for a different kind of device"
            % (item.name, before_name),
        )

    reply = {
        "loaded": {"name": item.name, "path": path, "kind": kind},
        "device": {"name": after.name, "replaced": replaced},
    }
    if removed:
        reply["removed_producer_pal"] = True
    return reply


def replace_producer_pal(bridge, params):
    """Swap the Set's one Producer Pal device for another build of itself.

    The caller passes the running device's own `device_path` and `device_name`,
    so a renamed device is found; without them it's found by name. The old
    device's server dies with the swap; the new one starts its own.
    """
    item, _, _ = _find_item(bridge, dict(params, type=FILE_TYPE))
    if not is_producer_pal(item.name):
        raise RouteError(409, "%r isn't the Producer Pal device" % item.name)

    song = bridge.song
    device_path = params.get("device_path")
    if device_path:
        target = producer_pal_at(song, device_path, params.get("device_name"))
        found = top_level_producer_pals(song, target)
    else:
        found = top_level_producer_pals(song)
    if not found:
        # Found by name, so say what was looked for: the caller may be an
        # older one, talking to a renamed device right now.
        raise RouteError(
            409,
            "no device named Producer_Pal sits directly on a track - if it was "
            "renamed, name it Producer_Pal again; if it's in a rack, move it "
            "onto the track",
        )
    if len(found) > 1:
        raise RouteError(
            409,
            "Producer Pal is in this Live Set %s times (%s) - a Set can only "
            "have one" % (len(found), ", ".join(pal.track_path for pal in found)),
        )

    pal = found[0]
    try:
        after = hotswap.hotswap(
            bridge.app.browser, item, pal.device, pal.device_path, song
        )
        name = after.name
    except hotswap.DevicePathError:
        # The swap was made; only reading the device back failed.
        name = item.name
    # The old server can't close the step, so close it here. Left open, the
    # swap merges with the next edit, and undoing that edit swaps it back.
    undo.end(bridge, {})

    return {
        "track": {"path": pal.track_path, "name": pal.track.name},
        "device": {"name": name},
    }


def _own_plugin_preset(device, path):
    """True when `path` is a plug-in preset filed under `device`'s plug-in."""
    if not path.lower().endswith(PLUGIN_PRESET_SUFFIXES):
        return False
    # The plug-in's own name; the device's name can be changed by the user.
    plugin = getattr(device, "class_display_name", None)
    return plugin is not None and plugin in path.split("/")[:-1]


def _kind_words(kind):
    return {
        "instrument": "an instrument",
        "audio-effect": "an audio effect",
        "midi-effect": "a MIDI effect",
    }[kind]


def _refuse_second_producer_pal(song):
    """Raise 409 when the Set already has Producer Pal, before anything loads.

    Top-level devices only: descending into every rack on every load costs more
    than the rare nested device is worth.
    """
    found = top_level_producer_pals(song)
    if found:
        raise RouteError(
            409,
            "Producer Pal is already in this Live Set, on %s %r - a Set can "
            "only have one" % (found[0].track_path, found[0].track.name),
        )


def _item_kind(item_type, path):
    """'instrument', 'audio-effect', 'midi-effect', or None when unknown.

    The browser doesn't say what a plugin is, so plugins are always unknown.
    """
    if item_type in KIND_TYPES:
        return item_type
    if item_type == "mfl-device":
        return MFL_FOLDER_KINDS.get(path.split("/", 1)[0])
    return None


def _type_root(bridge, item_type):
    try:
        return browser.type_root(bridge.app, item_type)
    except ValueError as err:
        raise RouteError(400, str(err))


def _resolve(root, path):
    try:
        return browser.resolve_path(root, path)
    except browser.PathNotFound as err:
        raise RouteError(404, str(err), choices=err.choices[:MAX_CHOICES])


def _find_item(bridge, params):
    """The item a load names, its path, and its kind (None when unknown)."""
    item_type = params.get("type")
    if item_type == FILE_TYPE:
        file_path = params.get("path")
        if not file_path:
            raise RouteError(400, "type 'file' needs the file's absolute path")
        try:
            item, path = browser.find_file(bridge.app.browser, file_path)
        except browser.AmbiguousFile as err:
            raise RouteError(409, str(err))
        except LookupError as err:
            raise RouteError(404, str(err))
        if not item.is_loadable:
            raise RouteError(400, "%r is a folder, not something loadable" % path)
        return item, path, None

    root, devices_only = _type_root(bridge, item_type)
    item, path = _find_loadable(root, devices_only, params)
    return item, path, _item_kind(item_type, path)


def _find_loadable(root, devices_only, params):
    name = params.get("name")
    path = params.get("path")
    if name and path:
        raise RouteError(400, "pass name or path, not both")

    if path:
        item, resolved = _resolve(root, path)
        if not item.is_loadable:
            raise RouteError(400, "%r is a folder, not something loadable" % resolved)
        return item, resolved

    if not name:
        raise RouteError(400, "pass a name or a path")
    matches = browser.match_items(root, name, devices_only)
    if not matches:
        raise RouteError(404, "nothing named %r" % name)
    if len(matches) > 1:
        raise RouteError(
            409,
            "%r matches %s items - pass one as path" % (name, len(matches)),
            candidates=[path for _, path in matches[:MAX_CANDIDATES]],
        )
    return matches[0]


def _target_track(song, params, default_track_type):
    """(track, created): the track to load onto, and whether this call made it."""
    name = params.get("track_name")
    if name:
        return _track_named(song, str(name)), False

    index = _parse_track_index(params.get("track_index"))
    if index is not None:
        tracks = song.tracks
        if index >= len(tracks):
            raise RouteError(
                400, "track_index %s is out of range (%s tracks)" % (index, len(tracks))
            )
        return tracks[index], False

    track_type = str(params.get("track_type") or default_track_type).strip().lower()
    if track_type == "midi":
        return song.create_midi_track(-1) or song.tracks[-1], True
    if track_type == "audio":
        return song.create_audio_track(-1) or song.tracks[-1], True
    raise RouteError(400, "track_type must be 'midi' or 'audio', got %r" % track_type)


def _track_named(song, name):
    """The one track with this exact name. Unlike an index, it can't point at
    another track after tracks shift or this one is deleted."""
    matches = [track for track in song.tracks if track.name == name]
    if len(matches) != 1:
        raise RouteError(
            409, "expected 1 track named %r, found %s" % (name, len(matches))
        )
    return matches[0]


def _parse_track_index(value):
    """A 0-based track index, or None when absent."""
    return parse_index(value, "track_index")


def _as_bool(value):
    if isinstance(value, bool):
        return value
    return str(value).strip().lower() in ("1", "true", "yes", "on")


ROUTES = {
    "/ping": ping,
    "/list": list_items,
    "/load": load,
    "/hotswap": hotswap_device,
    "/replace-producer-pal": replace_producer_pal,
    **_DEVICE_COPY_ROUTES,
    **_ENVELOPE_ROUTES,
    **_RACK_MACRO_ROUTES,
    **_DEVICE_BASICS_ROUTES,
    **_CONVERSION_ROUTES,
    **_SIMPLER_ROUTES,
    **_DEVICE_CONVERSION_ROUTES,
    **_UNDO_ROUTES,
    **_GEN_UI_ROUTES,
    **_GENERATED_DEVICE_ROUTES,
    **_PLUGIN_HOST_SLOT_ROUTES,
}

# Routes that change the Set. A browser can send a GET with no Origin (an
# <img> tag), so these refuse GET.
POST_ONLY = (
    "/load",
    "/hotswap",
    "/replace-producer-pal",
    "/device/duplicate",
    "/envelope/write",
    "/envelope/clear",
    "/clip/convert",
    "/device/simpler/write",
    "/device/simpler/to-drum-rack",
    "/track/to-drum-rack",
    "/device/drum-pad/to-track",
    "/undo/end",
    "/undo/undo",
    "/undo/redo",
    *_GEN_UI_POST_ONLY,
    *_GENERATED_DEVICE_POST_ONLY,
)

# Routes that call browser.load_item(). Yield back to Live's main runloop after
# running one so Live and control surfaces (e.g. Push 3) finish processing the
# device swap before another job runs in the same update_display() tick.
YIELD_AFTER = (
    "/load",
    "/hotswap",
    "/replace-producer-pal",
)
