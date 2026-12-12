# Producer Pal
# Copyright (C) 2026 Adam Murray
# AI assistance: Claude (Anthropic)
# SPDX-License-Identifier: MIT

"""Recognizing the Producer Pal device. A Live Set can only have one."""

from collections import namedtuple

from .errors import RouteError

PRODUCER_PAL_NAME = "producer_pal"

# Live's class for a Max for Live MIDI effect, which Producer Pal is. Renaming
# the device doesn't change it.
MAX_MIDI_EFFECT_CLASS = "MxDeviceMidiEffect"

# The track lists a device path can start with, and how the tools name them.
_TRACK_LISTS = (("tracks", "t"), ("return_tracks", "rt"))

_RACK_WORDS = ("chains", "return_chains", "drum_pads")

# A Producer Pal device found on a track. `track_path` is how the tools name
# the track ("t2", "rt0", "mt"); `device_path` is the device's Live path.
FoundDevice = namedtuple("FoundDevice", "track_path track device_path device")


def is_producer_pal(name):
    """True for the Producer Pal device, any case, with or without .amxd."""
    text = str(name or "").strip().lower()
    if text.endswith(".amxd"):
        text = text[: -len(".amxd")]
    return text == PRODUCER_PAL_NAME


def holds_producer_pal(device):
    """True for the Producer Pal device, or a device with it somewhere inside.

    Looks in chains, return chains and drum pads. Goes by name only, so a
    renamed Producer Pal isn't found.
    """
    if is_producer_pal(device.name):
        return True
    return any(holds_producer_pal(inner) for inner in _inner_devices(device))


def nested_producer_pals(device):
    """(chain, device) for each Producer Pal inside `device`, at any depth."""
    found = []
    for chain in _inner_chains(device):
        for inner in chain.devices:
            if is_producer_pal(inner.name):
                found.append((chain, inner))
            else:
                found += nested_producer_pals(inner)
    return found


def top_level_producer_pals(song, target=None):
    """A FoundDevice for each Producer Pal device that sits directly on a track,
    return track or the main track, in Set order.

    Found by name. Given `target` (from producer_pal_at), also the target and
    any other Max MIDI effect with its name: a renamed copy that was duplicated.
    Racks aren't searched: descending into every rack costs more than the rare
    nested device is worth.
    """
    tracks = [
        ("t%s" % i, "tracks %s" % i, t)
        for i, t in enumerate(song.tracks)
    ]
    tracks += [
        ("rt%s" % i, "return_tracks %s" % i, t)
        for i, t in enumerate(song.return_tracks)
    ]
    tracks.append(("mt", "master_track", song.master_track))

    found = [
        FoundDevice(short, track, _device_path(live_path, index), device)
        for short, live_path, track in tracks
        for index, device in enumerate(track.devices)
    ]
    return [
        pal
        for pal in found
        if is_producer_pal(pal.device.name) or _named_like(pal.device, target)
    ]


def _named_like(device, target):
    """True for a Max MIDI effect with the target's name, the target included."""
    return (
        target is not None
        and device.name == target.device.name
        and getattr(device, "class_name", None) == MAX_MIDI_EFFECT_CLASS
    )


def producer_pal_at(song, device_path, device_name):
    """A FoundDevice for the running device, at the Live path it reported.

    It may have moved since it read its path, so it's only taken when the
    device there is still a Max MIDI effect with the name it reported. That is
    as close as Live's Python API gets: it can't say which file a Max device
    came from. Only a device directly on a track, as for the name search.
    """
    words = str(device_path).replace('"', " ").split()
    if words[:1] == ["live_set"]:
        words = words[1:]
    if any(word in _RACK_WORDS for word in words):
        raise RouteError(
            409, "Producer Pal is in a rack - move it onto the track"
        )
    if not device_name:
        raise RouteError(400, "device_name is needed with device_path")

    slot = _track_slot(song, words)
    if slot is None:
        raise RouteError(
            400, "device_path %r isn't a device on a track" % device_path
        )
    short, live_path, track, index = slot
    devices = list(track.devices) if track is not None else []
    if index >= len(devices):
        raise _moved(live_path, index, "there's no device there")

    device = devices[index]
    if (
        getattr(device, "class_name", None) != MAX_MIDI_EFFECT_CLASS
        or device.name != device_name
    ):
        raise _moved(live_path, index, "the device there is %r" % device.name)
    return FoundDevice(short, track, _device_path(live_path, index), device)


def _track_slot(song, words):
    """(short, track path, track, device index) for a device directly on a
    track, or None when `words` aren't that shape. The track is None when the
    path points past the last one."""
    if len(words) == 3 and words[:2] == ["master_track", "devices"]:
        index = _index(words[2])
        return None if index is None else ("mt", "master_track", song.master_track, index)
    for name, prefix in _TRACK_LISTS:
        if len(words) != 4 or words[0] != name or words[2] != "devices":
            continue
        track_index, index = _index(words[1]), _index(words[3])
        if track_index is None or index is None:
            return None
        tracks = list(getattr(song, name))
        track = tracks[track_index] if track_index < len(tracks) else None
        short, live_path = "%s%s" % (prefix, track_index), "%s %s" % (name, track_index)
        return short, live_path, track, index
    return None


def _index(word):
    """A non-negative index, or None. ASCII only: "²".isdigit() is True, but
    int() can't read it."""
    return int(word) if word.isascii() and word.isdigit() else None


def _device_path(track_path, index):
    return "live_set %s devices %s" % (track_path, index)


def _moved(track_path, index, what):
    """The refusal for a path that no longer holds the device."""
    return RouteError(
        409,
        "Producer Pal is no longer at %s: %s (it may have moved) - try again"
        % (_device_path(track_path, index), what),
    )


def count_producer_pal(song):
    """How many top-level devices in the Set are, or hold, Producer Pal.

    Looks at every track, return track and the main track. A rack holding it
    counts once, so a step that moves it in or out of a rack doesn't change the
    count.
    """
    tracks = list(song.tracks) + list(song.return_tracks) + [song.master_track]
    return sum(
        1 for track in tracks for device in track.devices if holds_producer_pal(device)
    )


def _inner_devices(device):
    return [inner for chain in _inner_chains(device) for inner in chain.devices]


def _inner_chains(device):
    chains = members(device, "chains") + members(device, "return_chains")
    for pad in members(device, "drum_pads"):
        chains += members(pad, "chains")
    return chains


def members(obj, name):
    """`obj.name` as a list, or [] where it has none. Live raises rather than
    answering empty: drum_pads on a rack that isn't a Drum Rack is a
    RuntimeError ("Only drum racks can have pads!")."""
    try:
        return list(getattr(obj, name, None) or [])
    except RuntimeError:
        return []
