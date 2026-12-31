# Copyright (C) Producer Pal contributors
# SPDX-License-Identifier: MIT

"""Finding the other tracks routed to a track, for a conversion that makes Live
delete it: Live drops those routings, and the new track isn't one they follow.

They aren't put back here. Routing a track to the new one in the conversion's
tick doesn't stick, and a later write would be an undo step of its own.

Of the devices, only a Compressor has its sidechain input in Live's Python API.

Main thread only."""

from collections import namedtuple

from .producer_pal_device import members
from .track_mix_settings import read_channel, routing_key

# `track` holds the routing, on itself or on the device at `inner_path` in it.
DependentRouting = namedtuple("DependentRouting", "track inner_path prop channel")

_PROPS = ("input_routing", "output_routing")


def find_dependent_routings(song, track):
    """The routings on other tracks, and on their devices, that lead to `track`.
    Never raises.

    Found by the track they lead to, never by name: another track, or a
    hardware port, can have the same one."""
    pointer = getattr(track, "_live_ptr", None)
    if pointer is None:
        return []
    found = []
    for _, other in _tracks(song):
        if getattr(other, "_live_ptr", None) == pointer:
            continue
        for inner_path, holder in [("", other)] + _devices(other):
            for prop in _PROPS:
                if _pointer(holder, prop) == pointer:
                    channel = read_channel(holder, prop)
                    found.append(DependentRouting(other, inner_path, prop, channel))
    return found


def locate_routings(routings, song):
    """What the caller has to check, once Live has converted: the `path` of the
    track or device as it is now, the `routing`, and the `channel` it was on, or
    None when it had none. Never raises: the conversion already landed."""
    located = []
    for routing in routings:
        try:
            path = _track_path(song, routing.track)
        except Exception:
            continue
        if path is not None:
            located.append(
                {
                    "path": path + routing.inner_path,
                    "routing": routing.prop,
                    "channel": routing.channel,
                }
            )
    return located


def _tracks(song):
    tracks = [("live_set tracks %s" % i, t) for i, t in enumerate(song.tracks)]
    tracks += [
        ("live_set return_tracks %s" % i, t) for i, t in enumerate(song.return_tracks)
    ]
    return tracks + [("live_set master_track", song.master_track)]


def _track_path(song, track):
    pointer = getattr(track, "_live_ptr", None)
    for path, candidate in _tracks(song):
        if getattr(candidate, "_live_ptr", None) == pointer:
            return path
    return None


def _devices(holder, path=""):
    """(path, device) for each device in a track or chain, at any depth."""
    found = []
    for index, device in enumerate(_devices_of(holder)):
        inner_path = "%s devices %s" % (path, index)
        found.append((inner_path, device))
        # A Drum Rack's chains are its pads' chains too.
        for kind in ("chains", "return_chains"):
            for place, chain in enumerate(_chains_of(device, kind)):
                found += _devices(chain, "%s %s %s" % (inner_path, kind, place))
    return found


def _devices_of(holder):
    try:
        return list(holder.devices)
    except Exception:
        return []


def _chains_of(device, kind):
    try:
        return members(device, kind)
    except Exception:
        return []


def _pointer(holder, prop):
    """The track a routing leads to, or None for hardware, or no such routing."""
    try:
        return routing_key(getattr(holder, prop + "_type"))[1]
    except Exception:
        return None
