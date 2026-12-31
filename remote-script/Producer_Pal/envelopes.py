# Copyright (C) Producer Pal contributors
# SPDX-License-Identifier: MIT

"""Clip automation envelopes.

Max for Live's LOM can't reach clip envelopes; Live's Python API can, for
Session clips only (a regular track's, or a Live 13 return track's envelope
clip, addressed `rt0`). Arrangement clips raise on write and read as empty, so a
Session clip is the only way in - duplicate it to the Arrangement afterwards.

Only automation on track and device parameters is reachable: modulation,
clip-level (Gain...) and MIDI CC envelopes are invisible, and
`clear_all_envelopes` leaves them.

Curves: each event carries `control_coefficients` (`x1, y1, x2, y2`), a bezier
that shapes the segment the event starts. Reads return them as a list when they
aren't straight (0.5 four times), and writes take the same list on a point. This
side never interprets them: Node maps them to and from the notation's `~N`.

Units: writes, `value_at_time` and `parameter.value` are raw `min..max`;
`events_in_range` values are Live's own units (linear gain for dB, Hz,
seconds), not raw. Times are beats (quarter notes) from the clip start.
"""

import math
import re

from .clip_address import clip_in_track, clip_track, whole_number
from .errors import RouteError
from .producer_pal_device import members

MAX_EVENTS = 1000
EPSILON = 1e-6
# Live keeps events past the clip end, so a read covers them unless told not to.
MAX_TIME = 1e6
# `automation_state` after the user moves an automated parameter.
OVERRIDDEN = 2
# What Live stores on an event for a straight segment.
STRAIGHT = (0.5, 0.5, 0.5, 0.5)


def list_envelopes(bridge, params):
    """Every parameter this clip automates, with its event count."""
    track = clip_track(bridge.song, params.get("track"))
    clip = clip_in_track(track, params)
    out = [
        dict(
            target,
            parameter=_describe(param),
            event_count=len(list(env.events_in_range(0, MAX_TIME))),
        )
        for target, param, env in _automated(track, clip)
    ]
    return {"envelopes": out}


def read(bridge, params):
    """One envelope's events between `from` and `to` (beats), up to `limit`."""
    track = clip_track(bridge.song, params.get("track"))
    param = _parameter(track, params)
    clip = clip_in_track(track, params)
    env = clip.automation_envelope(param)
    if env is None:
        return {"exists": False, "parameter": _describe(param)}

    start = _query_num(params.get("from", 0))
    end = _query_num(params.get("to", MAX_TIME))
    limit = MAX_EVENTS
    if params.get("limit") is not None:
        limit = min(whole_number(params["limit"], "limit", 1), MAX_EVENTS)
    events = list(env.events_in_range(start, end))
    out = []
    for i, event in enumerate(events[:limit]):
        raw = _raw_value(env, events, i)
        item = {
            "time": event.time,
            "value": raw,
            "display": event.value,
            "display_str": param.str_for_value(raw),
        }
        coefficients = _coefficients(event)
        if coefficients != STRAIGHT:
            item["coefficients"] = list(coefficients)
        out.append(item)
    return {
        "exists": True,
        "parameter": _describe(param),
        "from": start,
        "to": end,
        "event_count": len(events),
        "events": out,
        "truncated": len(events) > limit,
    }


def write(bridge, params):
    """Replace the envelope with `points`: raw values, each ramping to the next
    unless the next has `jump`, which holds until its time and then jumps. A
    point may carry `coefficients`: the curve of the segment it starts."""
    song = bridge.song
    track = clip_track(song, params.get("track"))
    param = _parameter(track, params)
    clip = clip_in_track(track, params)
    if not param.is_enabled:
        raise RouteError(409, "parameter is disabled or controlled by a macro")

    points = _points(params, param)
    # Read before the write: re_enable_automation takes effect after it returns,
    # so a read afterwards still says overridden. A Session clip's override ends
    # when the clip stops, so an overridden parameter would ignore this write.
    overridden = int(param.automation_state) == OVERRIDDEN

    env = _replace_envelope(clip, param, points)

    # Just after each time, so a jump reads its new value.
    result = {
        "parameter": _describe(param),
        "samples": [
            {"time": t, "value": env.value_at_time(t + EPSILON)} for t, _, _, _ in points
        ],
    }
    if overridden:
        result["re_enabled"] = True
    return result


def _replace_envelope(clip, param, points):
    """Clear the parameter's envelope and write `points`; returns the new one.

    If the write fails, the half-written envelope is removed and the old one
    put back, and the error says what is left.
    """
    old = clip.automation_envelope(param)
    saved = _snapshot(old) if old is not None else None
    if old is not None:
        clip.clear_envelope(param)
    try:
        env = clip.create_automation_envelope(param)
        _write_events(env, points)
        # Safe in any state, so always called.
        param.re_enable_automation()
    except Exception as err:
        outcome = _undo_write(clip, param, old is not None, saved)
        raise RouteError(
            500, "writing the envelope failed (%s: %s); %s" % (type(err).__name__, err, outcome)
        )
    return env


def _snapshot(env):
    """The envelope's events as write points, or None if they can't be read.

    A failed read must not block the write, which replaces them anyway.
    """
    try:
        events = list(env.events_in_range(0, MAX_TIME))
        saved = []
        for i, event in enumerate(events):
            coefficients = _coefficients(event)
            saved.append(
                (
                    event.time,
                    _raw_value(env, events, i),
                    False,
                    None if coefficients == STRAIGHT else coefficients,
                )
            )
        return saved
    except Exception:
        return None


def _undo_write(clip, param, had_old, saved):
    """Remove what the failed write left and restore `saved`; returns what to
    tell the caller about the envelope.

    The automation override is left alone: only a successful write ends it.
    """
    if not _cleared(clip, param):
        if had_old:
            return "the old automation was lost and the envelope may be partly written"
        return "the envelope may be partly written"
    if not had_old:
        return "nothing was written"
    if saved is None:
        return "the old automation was lost (it could not be read)"
    try:
        _write_events(clip.create_automation_envelope(param), saved)
    except Exception:
        if _cleared(clip, param):
            return "the old automation was lost"
        return "the old automation was lost and the envelope may be partly written"
    return "the old envelope was kept"


def _cleared(clip, param):
    try:
        clip.clear_envelope(param)
        return True
    except Exception:
        return False


def _write_events(env, points):
    """Create every event, the last time first.

    Live straightens a curve on an event with no later event yet, so a curve
    only sticks once the segment's end exists. An event added at a time that
    already has events goes after them, so each time's events stay in order.
    """
    from Live.Envelope import EnvelopeEvent, EnvelopeEventControlCoefficients

    for group in reversed(_events_by_time(points)):
        for t, v, coefficients in group:
            if coefficients is None:
                env.create_event(EnvelopeEvent(t, v))
            else:
                env.create_event(
                    EnvelopeEvent(t, v, EnvelopeEventControlCoefficients(*coefficients))
                )


def _events_by_time(points):
    """Points as events, grouped by time: a jump is two events at one time.

    An event that repeats the one before it (same time and value) is dropped,
    as Live would, but keeps its coefficients: they shape the segment after.
    """
    groups = []
    prev = None
    for t, v, jump, coefficients in points:
        events = [(t, v, coefficients)]
        if jump and prev is not None:
            events.insert(0, (t, prev, None))
        for event in events:
            last = groups[-1][-1] if groups else None
            if last is not None and last[:2] == event[:2]:
                if event[2] is not None:
                    groups[-1][-1] = event
            elif groups and groups[-1][0][0] == t:
                groups[-1].append(event)
            else:
                groups.append([event])
        prev = v
    return groups


def clear(bridge, params):
    """Remove one envelope, or every envelope when no parameter is given.

    Clearing all reports whether any automation we can see was removed
    (`cleared`) and whether envelopes are still on the clip (`remaining`):
    modulation, clip-level and MIDI CC envelopes survive it.
    """
    track = clip_track(bridge.song, params.get("track"))
    clip = clip_in_track(track, params)
    if "parameter" not in params and "device" not in params:
        removed = any(True for _ in _automated(track, clip))
        clip.clear_all_envelopes()
        return {"cleared": removed, "all": True, "remaining": bool(clip.has_envelopes)}
    param = _parameter(track, params)
    had = clip.automation_envelope(param) is not None
    if had:
        clip.clear_envelope(param)
    return {"cleared": had}


# --- resolving ---------------------------------------------------------


# A path's word for a rack's chains -> where the rack keeps them.
_CHAIN_LISTS = {"c": "chains", "rc": "return_chains"}


def _device(track, path):
    """Walk d0, d0/c1/d0, d0/rc0/d0... to a device or chain."""
    obj = track
    for part in str(path).split("/"):
        m = re.fullmatch(r"(d|c|rc)(\d+)", part)
        if not m:
            raise RouteError(400, "device must be d0, or d0/c0/d1 for rack chains")
        children = members(obj, "devices" if m[1] == "d" else _CHAIN_LISTS[m[1]])
        i = int(m[2])
        if i >= len(children):
            raise RouteError(404, "no %s in %s" % (part, path))
        obj = children[i]
    return obj


def _parameter(track, params):
    """A device parameter by name or index, or a mixer parameter by name: the
    track's own, or a rack chain's when `device` ends on the chain."""
    name = params.get("parameter", "volume")
    if not params.get("device"):
        return _mixer_parameter(track.mixer_device, name)
    device = _device(track, params["device"])
    if re.search(r"c\d+$", str(params["device"])):
        return _mixer_parameter(device.mixer_device, name)
    parameters = list(device.parameters)
    if isinstance(name, int) or str(name).isdigit():
        i = whole_number(name, "parameter")
        if i >= len(parameters):
            raise RouteError(404, "no parameter %s" % i)
        return parameters[i]
    hits = [p for p in parameters if p.name.casefold() == str(name).casefold()]
    if len(hits) != 1:
        raise RouteError(
            400,
            "parameter must match exactly one name",
            available=[p.name for p in parameters],
        )
    return hits[0]


def _mixer_parameter(mixer, name):
    """volume, pan or send0.. on a track's or a chain's mixer."""
    if name == "volume":
        return mixer.volume
    if name == "pan":
        return mixer.panning
    sends = members(mixer, "sends")
    m = re.fullmatch(r"send(\d+)", str(name))
    if m and int(m[1]) < len(sends):
        return sends[int(m[1])]
    raise RouteError(400, "mixer parameter must be volume, pan or send0..")


def _mixer_parameters(holder):
    """(name, parameter) for the volume, pan and sends of a track or chain."""
    mixer = holder.mixer_device
    for name, control in (("volume", "volume"), ("pan", "panning")):
        try:
            param = getattr(mixer, control)
        except RuntimeError:
            # A MIDI chain has no volume or pan, and Live raises on reading them.
            if holder.has_audio_output:
                raise
            continue
        yield name, param
    for i, send in enumerate(members(mixer, "sends")):
        yield "send%d" % i, send


def _automated(track, clip):
    """(target, parameter, envelope) for each automatable parameter that has one."""
    if not clip.has_envelopes:
        return
    for target, param in _automatable(track):
        env = clip.automation_envelope(param)
        if env is not None:
            yield target, param, env


def _automatable(track):
    """(target, parameter) for every mixer and device parameter on the track,
    a rack chain's own mixer included."""
    for name, param in _mixer_parameters(track):
        yield {"parameter_name": name}, param
    for path, found in _devices(track, ""):
        if hasattr(found, "parameters"):
            for i, param in enumerate(found.parameters):
                yield {"device": path, "parameter_index": i}, param
        else:
            for name, param in _mixer_parameters(found):
                yield {"device": path, "parameter_name": name}, param


def _devices(holder, prefix):
    """(path, object) for every device under `holder`, and every rack chain
    just ahead of the devices in it."""
    for i, device in enumerate(holder.devices):
        path = "%sd%d" % (prefix, i)
        yield path, device
        if not getattr(device, "can_have_chains", False):
            continue
        # Only a Drum Rack has return chains.
        for word, chains in _CHAIN_LISTS.items():
            for j, chain in enumerate(members(device, chains)):
                chain_path = "%s/%s%d" % (path, word, j)
                yield chain_path, chain
                for found in _devices(chain, chain_path + "/"):
                    yield found


# --- values -------------------------------------------------------------


def _describe(p):
    return {
        "name": p.name,
        "min": p.min,
        "max": p.max,
        "value": p.value,
        "display": p.str_for_value(p.value),
        "quantized": bool(p.is_quantized),
        "enabled": bool(p.is_enabled),
        "automation_state": int(p.automation_state),
    }


def _raw_value(env, events, i):
    """The raw value of events[i]. Two events can share a time (a step):
    value_at_time there gives the earlier one, so sample just after for the
    later."""
    time = events[i].time
    follows_same_time = i > 0 and events[i - 1].time == time
    return env.value_at_time(time + EPSILON if follows_same_time else time)


def _coefficients(event):
    """An event's curve as (x1, y1, x2, y2)."""
    c = event.control_coefficients
    return (c.x1, c.y1, c.x2, c.y2)


def _num(v):
    if isinstance(v, bool) or not isinstance(v, (int, float)) or not math.isfinite(v):
        raise RouteError(400, "expected a finite number, got %r" % (v,))
    return float(v)


def _query_num(v):
    """A number that may have come as a query-string value, so as text."""
    if isinstance(v, str):
        try:
            v = float(v)
        except ValueError:
            pass
    return _num(v)


def _curve(raw):
    """A point's optional curve: four numbers, each 0..1."""
    if raw is None:
        return None
    if not isinstance(raw, list) or len(raw) != 4:
        raise RouteError(400, "coefficients must be a list of 4 numbers")
    values = tuple(_num(v) for v in raw)
    if not all(0 <= v <= 1 for v in values):
        raise RouteError(400, "coefficients must each be from 0 to 1")
    return values


def _points(params, param):
    raw = params.get("points")
    if not isinstance(raw, list) or not 1 <= len(raw) <= MAX_EVENTS:
        raise RouteError(400, "give 1 to %d points" % MAX_EVENTS)
    if not all(isinstance(p, dict) for p in raw):
        raise RouteError(400, "each point must be an object with time and value")
    points = [
        (
            _num(p.get("time")),
            _num(p.get("value")),
            bool(p.get("jump", False)),
            _curve(p.get("coefficients")),
        )
        for p in raw
    ]
    if points[0][0] < 0 or any(b[0] < a[0] for a, b in zip(points, points[1:])):
        raise RouteError(400, "times must be >= 0 and non-decreasing")
    for _, v, _, _ in points:
        if not param.min <= v <= param.max:
            raise RouteError(
                400, "value %s is outside %s..%s" % (v, param.min, param.max)
            )
    return points


ROUTES = {
    "/envelope/list": list_envelopes,
    "/envelope/read": read,
    "/envelope/write": write,
    "/envelope/clear": clear,
}
