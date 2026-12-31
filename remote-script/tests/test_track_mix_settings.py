# Copyright (C) Producer Pal contributors
# SPDX-License-Identifier: MIT

"""Carrying a removed track's mix settings, with fake Live objects.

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

from Producer_Pal.track_mix_settings import (  # noqa: E402
    carry_mix_settings,
    read_mix_settings,
)


class FakeParam:
    def __init__(self, value=0.0, automation_state=0, refuses=False):
        self._value = value
        self.automation_state = automation_state
        self.refuses = refuses
        self.writes = 0

    @property
    def value(self):
        return self._value

    @value.setter
    def value(self, value):
        self.writes += 1
        if self.refuses:
            raise RuntimeError("no")
        self._value = value


class FakeRouting:
    def __init__(self, display_name, leads_to=None):
        self.display_name = display_name
        self.attached_object = (
            None if leads_to is None else types.SimpleNamespace(_live_ptr=leads_to)
        )


def options(*names):
    return [FakeRouting(name) for name in names]


class FakeTrack:
    """A new track at Live's defaults. As in Live, its channels are still the old
    type's right after the type is set; `tick` brings the new ones."""

    def __init__(self, sends=2, outputs=None, inputs=None):
        self.mixer_device = types.SimpleNamespace(
            volume=FakeParam(0.85),
            panning=FakeParam(),
            left_split_stereo=FakeParam(-1.0),
            right_split_stereo=FakeParam(1.0),
            track_activator=FakeParam(1.0),
            sends=[FakeParam() for _ in range(sends)],
            panning_mode=0,
            crossfade_assign=1,
        )
        self.mute = False
        self.solo = False
        self.arm = False
        self.current_monitoring_state = 1
        self.has_audio_input = False
        self.has_audio_output = True
        self.playing_slot_index = -1
        self.available_input_routing_types = inputs or options("All Ins", "Keys")
        self.available_output_routing_types = outputs or options("Main", "Bus")
        self.input_routing_type = self.available_input_routing_types[0]
        self.output_routing_type = self.available_output_routing_types[0]
        self.tick()

    def tick(self):
        for prop in ("input_routing", "output_routing"):
            name = getattr(self, prop + "_type").display_name
            found = options(name + " 1", name + " 2")
            setattr(self, "available_%s_channels" % prop, found)
            setattr(self, prop + "_channel", found[0])


class TrackMixSettingsTest(unittest.TestCase):
    def carry(self, source, made):
        return carry_mix_settings(read_mix_settings(source), made)["not_carried"]

    def test_carries_every_setting_but_arm(self):
        source = FakeTrack()
        mixer = source.mixer_device
        mixer.volume.value = 0.55
        mixer.panning.value = -0.5
        mixer.panning_mode = 1
        mixer.left_split_stereo.value = -0.25
        mixer.right_split_stereo.value = 0.25
        mixer.sends[0].value = 0.7
        mixer.sends[1].value = 0.3
        mixer.crossfade_assign = 2
        source.mute = source.solo = source.arm = True
        source.current_monitoring_state = 0
        source.input_routing_type = source.available_input_routing_types[1]
        source.output_routing_type = source.available_output_routing_types[1]
        made = FakeTrack()

        self.assertEqual(self.carry(source, made), [])

        now = made.mixer_device
        self.assertEqual(now.volume.value, 0.55)
        self.assertEqual(now.panning.value, -0.5)
        self.assertEqual(now.panning_mode, 1)
        self.assertEqual(now.left_split_stereo.value, -0.25)
        self.assertEqual(now.right_split_stereo.value, 0.25)
        self.assertEqual([send.value for send in now.sends], [0.7, 0.3])
        self.assertEqual(now.crossfade_assign, 2)
        self.assertTrue(made.mute)
        self.assertTrue(made.solo)
        self.assertEqual(made.current_monitoring_state, 0)
        # The new track's own options, not the removed track's.
        self.assertIs(made.input_routing_type, made.available_input_routing_types[1])
        self.assertIs(made.output_routing_type, made.available_output_routing_types[1])
        self.assertFalse(made.arm)

    def test_the_copy_outlives_the_track(self):
        source = FakeTrack()
        source.mixer_device.volume.value = 0.55
        source.output_routing_type = source.available_output_routing_types[1]
        settings = read_mix_settings(source)
        # Live deletes the track.
        source.mixer_device = None
        source.output_routing_type.display_name = "gone"
        made = FakeTrack()

        self.assertEqual(carry_mix_settings(settings, made)["not_carried"], [])
        self.assertEqual(made.mixer_device.volume.value, 0.55)
        self.assertEqual(made.output_routing_type.display_name, "Bus")

    def test_names_a_new_types_channel_for_the_caller_to_check(self):
        # Right after the type is set, Live still offers the old type's channels.
        source = FakeTrack()
        source.input_routing_type = source.available_input_routing_types[1]
        source.tick()
        source.input_routing_channel = source.available_input_routing_channels[1]
        made = FakeTrack()

        self.assertEqual(
            carry_mix_settings(read_mix_settings(source), made),
            # The output is already on the source's type and channel.
            {"not_carried": [], "lost_routing_types": {}, "routing_channels": {"input_routing_channel": "Keys 2"}},
        )
        self.assertEqual(made.input_routing_channel.display_name, "All Ins 1")

    def test_writes_a_channel_that_differs_on_the_same_type(self):
        # The channels are already the type's own, so there is no tick to wait.
        source = FakeTrack()
        source.output_routing_channel = source.available_output_routing_channels[1]
        made = FakeTrack()

        self.assertEqual(
            carry_mix_settings(read_mix_settings(source), made),
            {"not_carried": [], "lost_routing_types": {}, "routing_channels": {"output_routing_channel": "Main 2"}},
        )
        self.assertIs(
            made.output_routing_channel, made.available_output_routing_channels[1]
        )

    def test_names_a_new_types_channel_even_when_the_old_one_has_its_name(self):
        # The old type's channel reads as right until Live refreshes.
        source = FakeTrack()
        source.input_routing_type = source.available_input_routing_types[1]
        source.input_routing_channel = FakeRouting("Ch. 3")
        made = FakeTrack()
        made.input_routing_channel = FakeRouting("Ch. 3")

        self.assertEqual(
            carry_mix_settings(read_mix_settings(source), made)["routing_channels"],
            {"input_routing_channel": "Ch. 3"},
        )

    def test_names_no_channel_when_the_type_has_none(self):
        for name, channels in (("", options("")), ("Main 1", [])):
            with self.subTest(name=name, channels=len(channels)):
                source = FakeTrack()
                source.output_routing_type = source.available_output_routing_types[1]
                source.available_output_routing_channels = channels
                source.output_routing_channel = FakeRouting(name)

                self.assertEqual(
                    carry_mix_settings(read_mix_settings(source), FakeTrack()),
                    {"not_carried": [], "lost_routing_types": {}, "routing_channels": {}},
                )

    def test_leaves_an_audio_tracks_input_out(self):
        source = FakeTrack(inputs=options("Ext. In"))
        source.has_audio_input = True
        source.output_routing_type = source.available_output_routing_types[1]
        source.tick()
        made = FakeTrack()

        self.assertEqual(
            carry_mix_settings(read_mix_settings(source), made),
            {"not_carried": [], "lost_routing_types": {}, "routing_channels": {"output_routing_channel": "Bus 1"}},
        )
        self.assertEqual(made.input_routing_type.display_name, "All Ins")

    def test_leaves_a_midi_only_tracks_output_out(self):
        # Only MIDI effects: "No Output", or a MIDI output the new track lacks.
        source = FakeTrack(outputs=options("No Output"))
        source.has_audio_output = False
        source.input_routing_type = source.available_input_routing_types[1]
        source.tick()
        made = FakeTrack()

        self.assertEqual(
            carry_mix_settings(read_mix_settings(source), made),
            {
                "not_carried": [],
                "lost_routing_types": {},
                "routing_channels": {"input_routing_channel": "Keys 1"},
            },
        )
        self.assertEqual(made.output_routing_type.display_name, "Main")

    def test_reports_a_routing_type_with_no_match_and_names_no_channel(self):
        source = FakeTrack(inputs=options("Gone"))
        source.output_routing_type = source.available_output_routing_types[1]
        source.tick()
        made = FakeTrack()

        self.assertEqual(
            carry_mix_settings(read_mix_settings(source), made),
            {
                "not_carried": ["input_routing_type"],
                "lost_routing_types": {"input_routing_type": "Gone"},
                "routing_channels": {"output_routing_channel": "Bus 1"},
            },
        )
        self.assertEqual(made.input_routing_type.display_name, "All Ins")
        self.assertEqual(made.output_routing_type.display_name, "Bus")

    def test_picks_the_track_it_was_routed_to_among_two_of_the_same_name(self):
        def outputs():
            return [FakeRouting("Main"), FakeRouting("Bus", 7), FakeRouting("Bus", 8)]

        source = FakeTrack(outputs=outputs())
        source.output_routing_type = source.available_output_routing_types[2]
        made = FakeTrack(outputs=outputs())

        self.assertEqual(self.carry(source, made), [])
        self.assertIs(made.output_routing_type, made.available_output_routing_types[2])

    def test_reports_a_value_that_raises_and_still_carries_the_rest(self):
        source = FakeTrack()
        source.mixer_device.volume.value = 0.55
        source.mixer_device.panning.value = -0.5
        source.mute = True
        made = FakeTrack()
        made.mixer_device.volume.refuses = True

        self.assertEqual(self.carry(source, made), ["volume"])
        self.assertEqual(made.mixer_device.panning.value, -0.5)
        self.assertTrue(made.mute)

    def test_names_sends_once_however_many_fail(self):
        source = FakeTrack(sends=3)
        for send in source.mixer_device.sends:
            send.value = 0.5
        made = FakeTrack(sends=1)

        self.assertEqual(self.carry(source, made), ["sends"])
        self.assertEqual(made.mixer_device.sends[0].value, 0.5)

    def test_writes_nothing_the_new_track_already_has(self):
        made = FakeTrack()
        made.mixer_device.volume.refuses = True

        self.assertEqual(self.carry(FakeTrack(), made), [])
        self.assertEqual(made.mixer_device.volume.writes, 0)

    def test_leaves_out_a_setting_the_source_does_not_have(self):
        source = FakeTrack()
        del source.mixer_device.crossfade_assign
        del source.mixer_device.panning
        made = FakeTrack()

        self.assertEqual(self.carry(source, made), [])
        self.assertEqual(made.mixer_device.crossfade_assign, 1)

    def test_says_whether_the_mixer_had_automation(self):
        self.assertIs(read_mix_settings(FakeTrack())["automated"], False)

        for holder in ("volume", "panning", "track_activator"):
            with self.subTest(holder=holder):
                source = FakeTrack()
                getattr(source.mixer_device, holder).automation_state = 1
                self.assertTrue(read_mix_settings(source)["automated"])

        source = FakeTrack()
        source.mixer_device.sends[1].automation_state = 2
        self.assertTrue(read_mix_settings(source)["automated"])

    def test_does_not_know_about_automation_when_the_track_left_the_arrangement(self):
        # Live reads automation_state as 0 then, whatever the lane holds.
        for slot in (-2, 0):
            with self.subTest(slot=slot):
                source = FakeTrack()
                source.playing_slot_index = slot
                self.assertIsNone(read_mix_settings(source)["automated"])

        source = FakeTrack()
        del source.playing_slot_index
        self.assertIsNone(read_mix_settings(source)["automated"])


if __name__ == "__main__":
    unittest.main()
