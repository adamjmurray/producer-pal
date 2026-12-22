# Producer Pal
# Copyright (C) 2026 Adam Murray
# AI assistance: Claude (Anthropic)
# SPDX-License-Identifier: MIT

"""Taking the Producer Pal device out of a preset, after Live loads it.

A rack preset (.adg) or one saved from a Set can hold Producer Pal inside, and
a second copy fights the first for its ports. The browser item's name can't say
so, so look at what Live loaded and delete the Producer Pal devices inside it.
The rest of the preset stays. A preset that is Producer Pal itself, or one it
can't be deleted from, is deleted whole and answered 409. Main thread only.
"""

from . import hotswap
from .errors import RouteError
from .producer_pal_device import (
    holds_producer_pal,
    is_producer_pal,
    nested_producer_pals,
)

_CONTAINS = (
    "the preset contains the Producer Pal device, which a Set can only have once"
)


def remove_loaded_producer_pal(song, track, before, created):
    """Delete Producer Pal from inside what /load added. True when it did.

    `before` is the track's devices before the load. An added device that still
    holds it afterwards is deleted whole, and the answer is 409. When the
    request made the track, the whole track goes.
    """
    added = [device for device in track.devices if device not in before]
    removed = [_remove_nested(device) for device in added]
    holding = [device for device in added if holds_producer_pal(device)]
    if not holding:
        return any(removed)

    try:
        if created:
            song.delete_track(list(song.tracks).index(track))
        else:
            for device in reversed(holding):
                track.delete_device(list(track.devices).index(device))
    except Exception as err:
        raise RouteError(
            409,
            "%s, and the new device couldn't be removed (%s); remove it by hand"
            % (_CONTAINS, err),
        )
    raise RouteError(409, "%s; nothing was loaded" % _CONTAINS)


def remove_hotswapped_producer_pal(song, device_path):
    """Delete Producer Pal from inside the device at `device_path`. True when
    it did.

    A device that still holds it afterwards is deleted whole, and the answer is
    409. Live has already replaced or changed the target by now, so the slot is
    left empty. The error says so, and sets `changed` so the caller knows the
    old device is gone.

    Don't undo the swap to get the old device back: undoing only the swap needs
    an undo step closed before it, which splits a call that loads presets on
    several targets into one undo step per target.
    """
    holder, index, device = hotswap.locate_device(song, device_path)
    removed = _remove_nested(device)
    if not holds_producer_pal(device):
        return removed

    try:
        holder.delete_device(index)
    except Exception as err:
        raise RouteError(
            409,
            "%s. Live had already loaded it, and removing it failed (%s); "
            "delete the device at %s" % (_CONTAINS, err, device_path),
            changed=True,
        )
    # The swap and the delete share an undo step, so undoing it is safe.
    raise RouteError(
        409,
        "%s; Live had already swapped it in, so it was deleted and the slot is "
        "now empty; undoing this call brings the old device back, and reverts "
        "the rest of the call too" % _CONTAINS,
        changed=True,
    )


def _remove_nested(device):
    """Delete each Producer Pal inside `device`. True when all of them went, and
    there was at least one. A chain that held nothing else is left empty."""
    if is_producer_pal(device.name):
        return False
    found = nested_producer_pals(device)
    try:
        for chain, inner in found:
            devices = list(chain.devices)
            # A Drum Rack lists a pad's chain twice: in chains and on the pad.
            if inner in devices:
                chain.delete_device(devices.index(inner))
    except Exception:
        # The caller sees it still holds one, and deletes the whole device.
        return False
    return bool(found)
