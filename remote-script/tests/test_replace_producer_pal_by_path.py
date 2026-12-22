# Producer Pal
# Copyright (C) 2026 Adam Murray
# AI assistance: Claude (Anthropic)
# SPDX-License-Identifier: MIT

"""/replace-producer-pal given the running device's own path and name.

Run: PYTHONDONTWRITEBYTECODE=1 python3 -m unittest discover -s remote-script/tests
"""

import unittest

from test_replace_producer_pal import (  # noqa: E402
    DEVICE_FILE,
    FakeChain,
    FakeDevice,
    FakeTrack,
    refused,
    replace,
)

RENAMED = "Producer_Pal 2.5.0"


def by_path(device_path, device_name=RENAMED):
    return {"path": DEVICE_FILE, "device_path": device_path, "device_name": device_name}


class ReplaceProducerPalByPathTest(unittest.TestCase):
    def test_swaps_a_renamed_device_at_its_path(self):
        old = FakeDevice(RENAMED)
        tracks = [FakeTrack("0-MIDI", []), FakeTrack("1-MIDI", [FakeDevice("Eq"), old])]

        result, browser = replace(tracks, params=by_path("live_set tracks 1 devices 1"))

        self.assertEqual(
            result,
            {"track": {"path": "t1", "name": "1-MIDI"}, "device": {"name": "Producer_Pal"}},
        )
        self.assertIsNot(tracks[1].devices[1], old)
        self.assertEqual(browser.events, ["load", "end_undo_step"])

    def test_takes_a_path_on_a_return_track_or_the_main_track(self):
        result, _ = replace(
            [FakeTrack("0-MIDI", [])],
            return_tracks=[FakeTrack("A", [FakeDevice(RENAMED)])],
            params=by_path("live_set return_tracks 0 devices 0"),
        )
        self.assertEqual(result["track"], {"path": "rt0", "name": "A"})

        result, _ = replace(
            master=FakeTrack("Main", [FakeDevice(RENAMED)]),
            params=by_path("live_set master_track devices 0"),
        )
        self.assertEqual(result["track"], {"path": "mt", "name": "Main"})

    def test_takes_a_device_still_named_producer_pal(self):
        result, _ = replace(
            [FakeTrack("0-MIDI", [FakeDevice("Producer_Pal")])],
            params=by_path('"live_set tracks 0 devices 0"', "Producer_Pal"),
        )

        self.assertEqual(result["track"]["path"], "t0")

    def test_refuses_a_path_that_now_holds_another_device(self):
        reverb = FakeDevice("Reverb", class_name="Reverb")
        tracks = [FakeTrack("0-MIDI", [reverb, FakeDevice(RENAMED)])]

        error = refused(tracks, params=by_path("live_set tracks 0 devices 0"))

        self.assertEqual(error.status, 409)
        self.assertIn("no longer at live_set tracks 0 devices 0", error.payload["error"])
        self.assertIn("'Reverb'", error.payload["error"])
        self.assertIs(tracks[0].devices[0], reverb)

    def test_refuses_another_max_device_or_another_name_there(self):
        for device in (
            FakeDevice(RENAMED, class_name="MxDeviceAudioEffect"),
            FakeDevice("LFO"),
        ):
            tracks = [FakeTrack("0-MIDI", [device])]

            error = refused(tracks, params=by_path("live_set tracks 0 devices 0"))

            self.assertEqual(error.status, 409)
            self.assertIs(tracks[0].devices[0], device)

    def test_refuses_a_path_past_the_end(self):
        tracks = [FakeTrack("0-MIDI", [FakeDevice(RENAMED)])]

        for path in ("live_set tracks 0 devices 1", "live_set tracks 3 devices 0"):
            error = refused(tracks, params=by_path(path))

            self.assertEqual(error.status, 409)
            self.assertIn("there's no device there", error.payload["error"])

    def test_refuses_a_path_inside_a_rack(self):
        rack = FakeDevice("Rack", chains=[FakeChain([FakeDevice(RENAMED)])])

        error = refused(
            [FakeTrack("0-MIDI", [rack])],
            params=by_path("live_set tracks 0 devices 0 chains 0 devices 0"),
        )

        self.assertEqual(error.status, 409)
        self.assertIn("in a rack", error.payload["error"])

    def test_refuses_a_second_producer_pal_found_by_name(self):
        renamed, named = FakeDevice(RENAMED), FakeDevice("Producer_Pal")
        tracks = [FakeTrack("0-MIDI", [named]), FakeTrack("1-MIDI", [renamed])]

        error = refused(tracks, params=by_path("live_set tracks 1 devices 0"))

        self.assertEqual(error.status, 409)
        self.assertIn("2 times (t0, t1)", error.payload["error"])
        self.assertIs(tracks[0].devices[0], named)
        self.assertIs(tracks[1].devices[0], renamed)

    def test_refuses_a_duplicated_renamed_copy(self):
        target, copy = FakeDevice(RENAMED), FakeDevice(RENAMED)
        tracks = [FakeTrack("0-MIDI", [target]), FakeTrack("1-MIDI", [copy])]

        error = refused(tracks, params=by_path("live_set tracks 0 devices 0"))

        self.assertEqual(error.status, 409)
        self.assertIn("2 times (t0, t1)", error.payload["error"])
        self.assertIs(tracks[0].devices[0], target)
        self.assertIs(tracks[1].devices[0], copy)

    def test_a_same_named_device_of_another_class_isnt_a_copy(self):
        reverb = FakeDevice(RENAMED, class_name="Reverb")
        tracks = [FakeTrack("0-MIDI", [FakeDevice(RENAMED)]), FakeTrack("1-MIDI", [reverb])]

        result, _ = replace(tracks, params=by_path("live_set tracks 0 devices 0"))

        self.assertEqual(result["track"]["path"], "t0")
        self.assertIs(tracks[1].devices[0], reverb)

    def test_a_path_that_isnt_a_device_on_a_track_is_a_400(self):
        tracks = [FakeTrack("0-MIDI", [FakeDevice(RENAMED)])]

        for path in (
            "live_set tracks 0",
            "live_set tracks x devices 0",
            "live_set scenes 0 devices 0",
            # isdigit() is True for these, but int() can't read them.
            "live_set tracks \u00b2 devices 0",
            "live_set master_track devices \u00b2",
        ):
            self.assertEqual(refused(tracks, params=by_path(path)).status, 400)

    def test_a_path_without_a_name_is_a_400(self):
        tracks = [FakeTrack("0-MIDI", [FakeDevice(RENAMED)])]

        error = refused(tracks, params=by_path("live_set tracks 0 devices 0", None))

        self.assertEqual(error.status, 400)


if __name__ == "__main__":
    unittest.main()
