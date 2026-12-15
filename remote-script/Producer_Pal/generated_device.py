# Producer Pal
# Copyright (C) 2026 Adam Murray
# AI assistance: Claude (Anthropic)
# SPDX-License-Identifier: MIT

"""Experimental: set many params of a generated plug-in device in one undo
step. Max's LiveAPI takes about 5-6 ms a param, which stalls Live on a big
preset load. Main thread only."""

import math
import time

from . import hotswap
from .errors import RouteError
from .params import parse_whole

_TOLERANCE = 1e-4


def set_params(bridge, params):
    """Set `values` ([[param index, value], ...]) on `device_path`.

    With `skip_automated`, leaves params that have automation alone: setting
    one would override it. The device is checked (`wrapper_device`) and any bad
    entry in `values` is a 400, both before anything is set.
    """
    device = wrapper_device(bridge.song, params)
    values = params.get("values")
    values = _parse_values([] if values is None else values, device)

    group = params.get("undo", True)
    skip_automated = params.get("skip_automated", False)
    skipped = 0
    song = bridge.song
    started = time.perf_counter()

    if group:
        song.begin_undo_step()
    try:
        parameters = device.parameters
        for index, value in values:
            parameter = parameters[index]
            if skip_automated and parameter.automation_state != 0:
                skipped += 1
                continue
            parameter.value = value
    finally:
        if group:
            song.end_undo_step()

    return {"set": len(values) - skipped, "skipped": skipped, "ms": round((time.perf_counter() - started) * 1000, 2)}


def wrapper_device(song, params):
    """The device at `device_path`, if it is the asking wrapper's.

    Another Live's script may be on the port the wrapper tried, with a device at
    the same path. `expect` (a non-empty [[param index, value], ...] of what the
    wrapper's params hold now) must match, or this is a 409 and the wrapper
    tries the next port, also for an index the device doesn't have. A malformed
    `expect` is a 400.
    """
    expect = _parse_pairs(_non_empty_list(params.get("expect"), "expect"), "expect", None)
    device = _device_at(song, params)
    _check_expected(device, expect)
    return device


def _non_empty_list(value, name):
    # Without `expect`, any device at the path would pass.
    if not isinstance(value, list) or not value:
        raise RouteError(400, "%s must be a non-empty list of [param index, value]" % name)
    return value


def _parse_pairs(entries, name, count):
    """[(index, value)] from [[index, value], ...]: a whole-number index and a
    finite number. With a `count`, the index must also be a param of the device."""
    if not isinstance(entries, list):
        raise RouteError(400, "%s must be a list of [param index, value]" % name)
    pairs = []
    for entry in entries:
        if not isinstance(entry, (list, tuple)) or len(entry) != 2:
            raise RouteError(400, "%s entries must be [param index, value], got %r" % (name, entry))
        index, value = entry
        if count is None:
            index = parse_whole(index, "%s param index" % name, -(2**63), 2**63)
        else:
            index = parse_whole(index, "%s param index" % name, 0, count - 1)
        pairs.append((index, _finite(value, name)))
    return pairs


def _finite(value, name):
    try:
        if not isinstance(value, bool) and isinstance(value, (int, float)):
            number = float(value)  # a huge int overflows
            if math.isfinite(number):
                return number
    except OverflowError:
        pass
    raise RouteError(400, "%s value must be a finite number, got %r" % (name, value))


def _parse_values(values, device):
    parameters = device.parameters
    seen = set()
    pairs = []
    for index, value in _parse_pairs(values, "values", len(parameters)):
        if index in seen:
            raise RouteError(400, "values has param %s more than once" % index)
        seen.add(index)
        low, high = parameters[index].min, parameters[index].max
        # Float noise past an end is clamped, not refused.
        if not low - _TOLERANCE <= value <= high + _TOLERANCE:
            raise RouteError(400, "values param %s must be %s to %s, got %s" % (index, low, high, value))
        pairs.append((index, min(max(value, low), high)))
    return pairs


def _device_at(song, params):
    try:
        return hotswap.device_at(song, params.get("device_path"))
    except Exception:  # no such device here
        raise RouteError(409, "not the wrapper's device")


def _check_expected(device, expect):
    try:
        parameters = device.parameters
        matches = all(
            0 <= index < len(parameters) and abs(parameters[index].value - value) < _TOLERANCE
            for index, value in expect
        )
    except Exception:  # not the wrapper's device
        matches = False
    if not matches:
        raise RouteError(409, "not the wrapper's device")


ROUTES = {"/generated-device/set-params": set_params}
POST_ONLY = tuple(ROUTES)
