# Producer Pal
# Copyright (C) 2026 Adam Murray
# AI assistance: Claude (Anthropic)
# SPDX-License-Identifier: MIT

"""What a plug-in wrapper asks about its automation slots. Max for Live can't
see clip envelopes, so the wrapper asks here before it warns that an unmapped
slot's automation now drives nothing. Main thread only."""

from .generated_device import wrapper_device
from .params import parse_whole

# Device -> chain -> rack device -> ... -> track. Deeper than any real nesting.
_MAX_DEPTH = 64


def slot_automation(bridge, params):
    """How many Session clips on the wrapper's track hold an envelope for its
    param `parameter_index`. The device is checked as `wrapper_device` does."""
    device = wrapper_device(bridge.song, params)
    parameters = device.parameters
    index = parse_whole(params.get("parameter_index"), "parameter_index", 0, len(parameters) - 1)
    param = parameters[index]
    count = 0
    for slot in getattr(_track_of(device), "clip_slots", None) or ():
        clip = slot.clip if slot.has_clip else None
        if clip is not None and clip.has_envelopes and clip.automation_envelope(param) is not None:
            count += 1
    return {"session_clips": count}


def _track_of(device):
    """The track holding `device`, through any racks; None if not found."""
    obj = device
    for _ in range(_MAX_DEPTH):
        obj = getattr(obj, "canonical_parent", None)
        if obj is None or hasattr(obj, "clip_slots"):
            return obj
    return None


ROUTES = {"/plugin-host/slot-automation": slot_automation}
