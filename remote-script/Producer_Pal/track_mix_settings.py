# Copyright (C) Producer Pal contributors
# SPDX-License-Identifier: MIT

"""Carrying a track's mixer, routing and monitoring over to another track, for
a conversion that makes Live delete the track. Arm isn't carried: Live arms the
new track itself.

Live only offers a new routing type's channels on a later tick. A write that
late would be an undo step of its own, so a channel is written only where the
type was already right. The caller checks where the others ended up.

Settings go by their Live API names. Main thread only."""


def _track(track):
    return track


def _mixer(track):
    return track.mixer_device


def _param(name):
    return lambda track: getattr(track.mixer_device, name)


def _send(index):
    return lambda track: track.mixer_device.sends[index]


# (setting, what holds it, attribute), in the order they are written.
_MIX = (
    ("panning_mode", _mixer, "panning_mode"),
    ("volume", _param("volume"), "value"),
    ("panning", _param("panning"), "value"),
    ("left_split_stereo", _param("left_split_stereo"), "value"),
    ("right_split_stereo", _param("right_split_stereo"), "value"),
    ("crossfade_assign", _mixer, "crossfade_assign"),
    ("mute", _track, "mute"),
    ("solo", _track, "solo"),
)
_MONITORING = ("current_monitoring_state", _track, "current_monitoring_state")

_AUTOMATED = ("volume", "panning", "left_split_stereo", "right_split_stereo", "track_activator")


def read_mix_settings(track):
    """Copy a track's settings, as plain values that outlive the track.

    A setting the track doesn't have is left out."""
    sends = [("sends", _send(i), "value") for i in range(_send_count(track))]
    values = []
    for name, holder, attr in _MIX + tuple(sends) + (_MONITORING,):
        try:
            values.append((name, holder, attr, getattr(holder(track), attr)))
        except Exception:
            continue
    return {
        "values": values,
        "routings": {
            prop: (_read_routing(track, prop + "_type"), _read_channel(track, prop))
            for prop in _routings(track)
        },
        "automated": _has_automation(track, len(sends)),
    }


def carry_mix_settings(settings, track):
    """Write copied settings to `track`. Never raises.

    Answers `not_carried`, the settings the track didn't take, each named once;
    `lost_routing_types`, the names of the routing types among them; and
    `routing_channels`, the names of the channels to check on a later tick. A
    channel whose type wasn't carried is left out: it means nothing without the
    type."""
    lost = []
    types = {}
    channels = {}
    # Before the values: monitoring depends on the input.
    for prop, (kind, channel) in settings["routings"].items():
        if kind is None:
            continue
        # With the type already right, the channels aren't about to change.
        in_place = _read_routing(track, prop + "_type") == kind
        if not in_place and not _carry_routing(track, prop + "_type", kind):
            lost.append(prop + "_type")
            types[prop + "_type"] = kind[0]
        elif channel is not None and not (in_place and _read_channel(track, prop) == channel):
            if in_place:
                _carry_routing(track, prop + "_channel", (channel, None))
            channels[prop + "_channel"] = channel
    for name, holder, attr, value in settings["values"]:
        try:
            target = holder(track)
            if getattr(target, attr) != value:
                setattr(target, attr, value)
        except Exception:
            if name not in lost:
                lost.append(name)
    return {"not_carried": lost, "lost_routing_types": types, "routing_channels": channels}


def _routings(track):
    # The new track takes MIDI in and puts audio out, so an audio input or a
    # MIDI output (a track with only MIDI effects) has no match there.
    routings = []
    if not getattr(track, "has_audio_input", False):
        routings.append("input_routing")
    if getattr(track, "has_audio_output", True):
        routings.append("output_routing")
    return routings


def _read_channel(track, prop):
    """The channel's name, or None when the routing type has no channels."""
    try:
        if len(getattr(track, "available_%s_channels" % prop)) == 0:
            return None
        return getattr(track, prop + "_channel").display_name or None
    except Exception:
        return None


def _read_routing(track, prop):
    try:
        return _routing_key(getattr(track, prop))
    except Exception:
        return None


def _carry_routing(track, prop, wanted):
    try:
        named = [
            option
            for option in getattr(track, "available_%ss" % prop)
            if option.display_name == wanted[0]
        ]
        if not named:
            return False
        # Two tracks can share a name: prefer the one it was routed to.
        exact = [option for option in named if _routing_key(option) == wanted]
        setattr(track, prop, (exact or named)[0])
        return True
    except Exception:
        return False


def _routing_key(option):
    """A routing's name, and the track or device it leads to, if any."""
    try:
        pointer = getattr(option.attached_object, "_live_ptr", None)
    except Exception:
        pointer = None
    return (option.display_name, pointer)


def _send_count(track):
    try:
        return len(track.mixer_device.sends)
    except Exception:
        return 0


def _has_automation(track, sends):
    """Whether the mixer has arrangement automation, or None when Live can't say:
    `automation_state` reads 0 whatever a lane holds unless the track follows the
    arrangement (`playing_slot_index` -1)."""
    holders = [_param(name) for name in _AUTOMATED] + [_send(i) for i in range(sends)]
    for holder in holders:
        try:
            if int(holder(track).automation_state) != 0:
                return True
        except Exception:
            continue
    try:
        return False if track.playing_slot_index == -1 else None
    except Exception:
        return None
