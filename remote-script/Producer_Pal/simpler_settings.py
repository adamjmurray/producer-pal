# Copyright (C) Producer Pal contributors
# SPDX-License-Identifier: MIT

"""A Simpler's pitch bend ranges. Max for Live's LOM doesn't have them; Live's
Python API does, as `SimplerDevice.pitch_bend_range` (semitones the pitch wheel
bends, 0-24) and `note_pitch_bend_range` (MPE per-note bend, 0-48). Both are
ints. Live clamps an out-of-range write silently, so writes are checked here.

Also turns a sliced Simpler into a Drum Rack, which only `Live.Conversions` can
do. See dev/live-api/conversions.md.

Main thread only."""

import Live

from . import hotswap
from .errors import RouteError
from .params import parse_device_paths, parse_whole

# Simpler's class_name, as Max reports it too.
SIMPLER_CLASS = "OriginalSimpler"

# Simpler's `playback_mode` when it plays slices.
SLICING_MODE = 2

# Each setting's inclusive range.
RANGES = {"pitch_bend_range": (0, 24), "note_pitch_bend_range": (0, 48)}


def read(bridge, params):
    """The pitch bend ranges of each Simpler in `device_paths`, in order.

    Each entry is `{pitch_bend_range, note_pitch_bend_range}`, or `{error}`
    when the path names nothing or a device that isn't a Simpler. One bad path
    doesn't fail the rest.
    """
    paths = parse_device_paths(params)

    return {"simplers": [_read_one(bridge.song, path) for path in paths]}


def write(bridge, params):
    """Set one Simpler's `pitch_bend_range`, `note_pitch_bend_range` or both.

    Answers both values as Live reads them back, None for one it can't read. A
    value outside its range, or one that isn't a whole number, is a 400 and
    nothing is written. When Live refuses one setting and takes the other, that's
    no error: the answer names the refused one in `refused`.
    """
    wanted = {}
    for name, (low, high) in RANGES.items():
        if params.get(name) is not None:
            wanted[name] = parse_whole(params[name], name, low, high)
    if not wanted:
        raise RouteError(400, "pass pitch_bend_range, note_pitch_bend_range or both")

    device = _simpler_at(bridge.song, params.get("device_path"))
    refused = []
    for name, value in wanted.items():
        try:
            setattr(device, name, value)
        except Exception:
            refused.append(name)
    if len(refused) == len(wanted):
        # Not the exception's own text: it names Python classes.
        raise RouteError(500, "Live refused to set %s" % " and ".join(refused))

    answer = {name: _read_back(device, name) for name in RANGES}
    if refused:
        answer["refused"] = refused
    return answer


def to_drum_rack(bridge, params):
    """Replace a sliced Simpler with a Drum Rack, one pad per slice.

    Live does it before the call returns, in the Simpler's place. Answers how
    many pads the rack has, or None when Live can't read the rack back: it has
    most likely converted by then, so that's no error. A Simpler still in place
    is a 409.

    Never load a sample here: Live crashes when a Simpler's sample is replaced
    and converted in the same main-thread call.
    """
    device_path = params.get("device_path")
    device = _simpler_at(bridge.song, device_path)
    if int(device.playback_mode) != SLICING_MODE:
        raise RouteError(409, "the Simpler isn't in slicing mode")

    convert = getattr(getattr(Live, "Conversions", None), "sliced_simpler_to_drum_rack", None)
    if convert is None:
        raise RouteError(409, "this Live version can't convert a Simpler's slices")
    try:
        convert(bridge.song, device)
    except RuntimeError as err:
        raise RouteError(409, "Live refused the conversion: %s" % err)

    try:
        after = hotswap.device_at(bridge.song, device_path)
        kept = after == device
        pads = None if kept else len(after.chains)
    except Exception:
        return {"pads": None}
    if kept:
        raise RouteError(409, "Live left the Simpler in place")
    return {"pads": pads}


def _read_back(device, name):
    """A setting's value, or None when Live can't read it."""
    try:
        return getattr(device, name)
    except Exception:
        return None


def _read_one(song, device_path):
    try:
        return _settings(_simpler_at(song, device_path))
    except RouteError as err:
        return {"error": str(err)}
    except Exception:
        return {"error": "Live couldn't read it"}


def _simpler_at(song, device_path):
    try:
        device = hotswap.device_at(song, device_path)
    except hotswap.DevicePathError as err:
        raise RouteError(400, str(err))

    if getattr(device, "class_name", None) != SIMPLER_CLASS:
        raise RouteError(
            400, "%r is not a Simpler" % getattr(device, "name", device_path)
        )
    return device


def _settings(device):
    return {name: getattr(device, name) for name in RANGES}


ROUTES = {
    "/device/simpler/read": read,
    "/device/simpler/write": write,
    "/device/simpler/to-drum-rack": to_drum_rack,
}
