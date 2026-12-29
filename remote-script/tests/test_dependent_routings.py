# Copyright (C) Producer Pal contributors
# SPDX-License-Identifier: MIT

"""Finding the tracks routed to a replaced track, with fake Live objects.

Run: PYTHONDONTWRITEBYTECODE=1 python3 -m unittest discover -s remote-script/tests
"""

import os
import sys
import types
import unittest

# Keep __pycache__ out of the checkout.
sys.dont_write_bytecode = True
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
# Only Live's own Python has this module; the package imports it on load.
sys.modules.setdefault("Live", types.ModuleType("Live"))

from Producer_Pal.dependent_routings import (  # noqa: E402
    find_dependent_routings,
    locate_routings,
)


class FakeOption:
    """A routing type or channel: a track's when it leads to one."""

    def __init__(self, display_name, leads_to=None):
        self.display_name = display_name
        self.attached_object = leads_to


class FakeRouted:
    """Something with routings."""

    def route(self, prop, option, channel="Post FX"):
        setattr(self, prop + "_type", option)
        channels = [] if channel is None else [FakeOption(channel)]
        setattr(self, "available_%s_channels" % prop, channels)
        setattr(self, prop + "_channel", FakeOption(channel))


class FakeTrack(FakeRouted):
    pointers = 0

    def __init__(self, name, devices=()):
        FakeTrack.pointers += 1
        self._live_ptr = FakeTrack.pointers
        self.name = name
        self.devices = list(devices)


class FakeCompressor(FakeRouted):
    pass


class FakeDevice:
    """Any other device: Live has no routing for it."""

    def __init__(self, **chains):
        for kind, devices in chains.items():
            setattr(self, kind, [types.SimpleNamespace(devices=d) for d in devices])


class DependentRoutingsTest(unittest.TestCase):
    def start(self, *others, returns=(), master=None):
        """A Set of the source "Kit" and the others."""
        self.source = FakeTrack("Kit")
        self.song = types.SimpleNamespace(
            tracks=[self.source] + list(others),
            return_tracks=list(returns),
            master_track=master or FakeTrack("Main"),
        )

    def replace(self):
        """Find the routings, replace the source as Live does, and locate them."""
        found = find_dependent_routings(self.song, self.source)
        self.song.tracks[0] = FakeTrack("Kit")
        return locate_routings(found, self.song)

    def test_finds_an_input_and_an_output(self):
        listener = FakeTrack("Audio")
        feeder = FakeTrack("Feeder")
        self.start(listener, feeder)
        listener.route("input_routing", FakeOption("Kit", self.source), "Pre FX")
        feeder.route("output_routing", FakeOption("Kit", self.source), "Track In")

        self.assertEqual(
            self.replace(),
            [
                {"path": "live_set tracks 1", "routing": "input_routing", "channel": "Pre FX"},
                {"path": "live_set tracks 2", "routing": "output_routing", "channel": "Track In"},
            ],
        )

    def test_finds_a_return_tracks_output(self):
        reverb = FakeTrack("Reverb")
        self.start(returns=[FakeTrack("Delay"), reverb])
        reverb.route("output_routing", FakeOption("Kit", self.source))

        self.assertEqual(
            [entry["path"] for entry in self.replace()], ["live_set return_tracks 1"]
        )

    def test_finds_a_compressors_sidechain_at_any_depth_on_any_track(self):
        top, inner, sent, main = (FakeCompressor() for _ in range(4))
        rack = FakeDevice(chains=[[], [FakeDevice(), inner]], return_chains=[[sent]])
        self.start(
            FakeTrack("Bass", [FakeDevice(), top, rack]),
            master=FakeTrack("Main", [main]),
        )
        for compressor in (top, inner, sent, main):
            compressor.route("input_routing", FakeOption("Kit", self.source))

        self.assertEqual(
            [entry["path"] for entry in self.replace()],
            [
                "live_set tracks 1 devices 1",
                "live_set tracks 1 devices 2 chains 1 devices 1",
                "live_set tracks 1 devices 2 return_chains 0 devices 0",
                "live_set master_track devices 0",
            ],
        )

    def test_answers_no_channel_when_the_routing_has_none(self):
        listener = FakeTrack("Audio")
        self.start(listener)
        listener.route("input_routing", FakeOption("Kit", self.source), None)

        self.assertIsNone(self.replace()[0]["channel"])

    def test_finds_nothing_that_only_shares_the_name(self):
        twin = FakeTrack("Kit")
        one = FakeTrack("One")
        two = FakeTrack("Two")
        self.start(twin, one, two)
        one.route("input_routing", FakeOption("Kit", twin))
        # A hardware port.
        two.route("input_routing", FakeOption("Kit"))

        self.assertEqual(self.replace(), [])

    def test_leaves_out_the_sources_own_routings(self):
        self.start()
        self.source.devices = [FakeCompressor()]
        self.source.devices[0].route("input_routing", FakeOption("Kit", self.source))

        self.assertEqual(self.replace(), [])

    def test_answers_where_the_track_is_after_the_conversion(self):
        # The new track lands elsewhere when the source couldn't be selected.
        listener = FakeTrack("Audio")
        self.start(listener)
        listener.route("input_routing", FakeOption("Kit", self.source))
        found = find_dependent_routings(self.song, self.source)
        self.song.tracks = [listener, FakeTrack("Kit")]

        self.assertEqual(
            [entry["path"] for entry in locate_routings(found, self.song)],
            ["live_set tracks 0"],
        )

    def test_skips_a_routing_whose_track_is_gone(self):
        listener = FakeTrack("Audio")
        self.start(listener)
        listener.route("input_routing", FakeOption("Kit", self.source))
        found = find_dependent_routings(self.song, self.source)
        self.song.tracks.remove(listener)

        self.assertEqual(locate_routings(found, self.song), [])

    def test_does_not_raise_on_a_device_it_cannot_look_inside(self):
        class Broken:
            @property
            def chains(self):
                raise ValueError("no")

        before, after = FakeCompressor(), FakeCompressor()
        self.start(FakeTrack("Bass", [before, Broken(), after]))
        for compressor in (before, after):
            compressor.route("input_routing", FakeOption("Kit", self.source))

        self.assertEqual(
            [entry["path"] for entry in self.replace()],
            ["live_set tracks 1 devices 0", "live_set tracks 1 devices 2"],
        )

    def test_does_not_raise_on_a_track_whose_devices_it_cannot_read(self):
        broken = FakeTrack("Broken")
        del broken.devices
        listener = FakeTrack("Audio")
        self.start(broken, listener)
        listener.route("input_routing", FakeOption("Kit", self.source))

        self.assertEqual(len(self.replace()), 1)

    def test_does_not_raise_when_the_tracks_cannot_be_read_afterwards(self):
        listener = FakeTrack("Audio")
        self.start(listener)
        listener.route("input_routing", FakeOption("Kit", self.source))
        found = find_dependent_routings(self.song, self.source)
        del self.song.tracks

        self.assertEqual(locate_routings(found, self.song), [])

    def test_does_nothing_when_nothing_is_routed_to_the_track(self):
        self.start(FakeTrack("Audio", [FakeDevice(), FakeCompressor()]))

        self.assertEqual(self.replace(), [])


if __name__ == "__main__":
    unittest.main()
