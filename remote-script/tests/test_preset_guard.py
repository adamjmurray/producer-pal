# Copyright (C) Producer Pal contributors
# SPDX-License-Identifier: MIT

"""/load and /hotswap taking the Producer Pal device out of a preset.

Run: PYTHONDONTWRITEBYTECODE=1 python3 -m unittest discover -s remote-script/tests
"""

import os
import sys
import types
import unittest
from unittest import mock

# Keep __pycache__ out of the checkout.
sys.dont_write_bytecode = True
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
# For the fakes shared between test files.
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
# Only Live's own Python has this module; the package imports it on load.
sys.modules.setdefault("Live", types.ModuleType("Live"))

from fake_view import FakeView  # noqa: E402
from Producer_Pal import routes  # noqa: E402
from Producer_Pal.producer_pal_device import holds_producer_pal  # noqa: E402

AUDIO_EFFECT = 2


class FakeDevice:
    def __init__(
        self,
        name,
        chains=(),
        return_chains=(),
        drum_pads=(),
    ):
        self.name = name
        self.type = AUDIO_EFFECT
        self.chains = list(chains)
        self.return_chains = list(return_chains)
        self.drum_pads = list(drum_pads)


class FakeHolder:
    """A track or chain, which can delete a device."""

    def __init__(self, devices=(), name="Track", refuses=False):
        self.devices = list(devices)
        self.name = name
        self.refuses = refuses
        self.deleted = []

    def delete_device(self, index):
        if self.refuses:
            raise RuntimeError("Live said no")
        self.deleted.append(self.devices.pop(index).name)


def rack_with(*inner, **kwargs):
    return FakeDevice("Rack", chains=[FakeHolder(inner)], **kwargs)


def pal():
    return FakeDevice("Producer_Pal.amxd")


class FakeBrowser:
    def __init__(self, on_load=None):
        self.hotswap_target = None
        self.loaded = []
        self.on_load = on_load

    def load_item(self, item):
        self.loaded.append(item)
        if self.on_load is not None:
            self.on_load(self.hotswap_target)


class FakeSong:
    def __init__(self, tracks):
        self.tracks = list(tracks)
        self.return_tracks = []
        self.master_track = FakeHolder([], "Main")
        self.view = FakeView()
        self.deleted_tracks = []

    def create_midi_track(self, index):
        track = FakeHolder([], "New")
        self.tracks.append(track)
        return track

    def delete_track(self, index):
        self.deleted_tracks.append(self.tracks.pop(index))


ITEM = types.SimpleNamespace(name="Cool Rack.adg", is_loadable=True)


def bridge_for(song, browser):
    return types.SimpleNamespace(song=song, app=types.SimpleNamespace(browser=browser))


def load(song, browser, item=ITEM, params=None):
    with mock.patch.object(routes, "_find_item", return_value=(item, "x", None)):
        return routes.load(bridge_for(song, browser), params or {"track_index": 0})


def hotswap(song, browser, device_path="live_set tracks 0 devices 0"):
    with mock.patch.object(routes, "_find_item", return_value=(ITEM, "x", None)):
        return routes.hotswap_device(
            bridge_for(song, browser), {"device_path": device_path}
        )


class HoldsProducerPalTest(unittest.TestCase):
    def test_finds_it_by_name_in_any_case_with_or_without_the_suffix(self):
        for name in ("Producer_Pal", "producer_pal.AMXD", " PRODUCER_PAL "):
            self.assertTrue(holds_producer_pal(FakeDevice(name)), name)

    def test_finds_it_in_chains_return_chains_and_drum_pads(self):
        pad = types.SimpleNamespace(chains=[FakeHolder([pal()])])

        self.assertTrue(holds_producer_pal(rack_with(pal())))
        self.assertTrue(
            holds_producer_pal(FakeDevice("R", return_chains=[FakeHolder([pal()])]))
        )
        self.assertTrue(holds_producer_pal(FakeDevice("Drums", drum_pads=[pad])))
        self.assertTrue(holds_producer_pal(rack_with(rack_with(pal()))))

    def test_walks_a_rack_that_raises_on_drum_pads(self):
        # Live raises rather than answering empty on a rack that isn't a
        # Drum Rack.
        class InstrumentRack(FakeDevice):
            @property
            def drum_pads(self):
                raise RuntimeError("Only drum racks can have pads!")

            @drum_pads.setter
            def drum_pads(self, value):
                pass

        self.assertTrue(
            holds_producer_pal(InstrumentRack("R", chains=[FakeHolder([pal()])]))
        )
        self.assertFalse(holds_producer_pal(InstrumentRack("R")))

    def test_is_false_for_other_devices(self):
        self.assertFalse(holds_producer_pal(FakeDevice("Reverb")))
        self.assertFalse(holds_producer_pal(rack_with(FakeDevice("Reverb"))))


class LoadTest(unittest.TestCase):
    def assert_loaded_without_producer_pal(self, added, chain):
        existing = FakeDevice("EQ")
        track = FakeHolder([existing])
        browser = FakeBrowser(lambda _: track.devices.append(added))

        result = load(FakeSong([track]), browser)

        self.assertTrue(result["removed_producer_pal"])
        self.assertEqual(track.devices, [existing, added])
        self.assertEqual(track.deleted, [])
        self.assertEqual(chain.deleted, ["Producer_Pal.amxd"])
        self.assertFalse(holds_producer_pal(added))

    def assert_refused_and_removed(self, track, added):
        browser = FakeBrowser(lambda _: track.devices.append(added))

        with self.assertRaises(routes.RouteError) as caught:
            load(FakeSong([track]), browser)

        self.assertEqual(caught.exception.status, 409)
        message = caught.exception.payload["error"]
        self.assertIn("contains the Producer Pal device", message)
        self.assertIn("a Set can only have once", message)
        self.assertTrue(message.endswith("nothing was loaded"))
        self.assertEqual(track.deleted, [added.name])

    def test_removes_producer_pal_from_a_chain_and_keeps_the_rest(self):
        eq = FakeDevice("EQ")
        chain = FakeHolder([eq, pal()])
        rack = FakeDevice("Rack", chains=[chain])
        self.assert_loaded_without_producer_pal(rack, chain)
        self.assertEqual(chain.devices, [eq])

    def test_removes_producer_pal_from_a_return_chain(self):
        chain = FakeHolder([pal()])
        self.assert_loaded_without_producer_pal(
            FakeDevice("Rack", return_chains=[chain]), chain
        )

    def test_removes_producer_pal_from_a_drum_pad(self):
        chain = FakeHolder([pal()])
        pad = types.SimpleNamespace(chains=[chain])
        self.assert_loaded_without_producer_pal(
            FakeDevice("Drums", drum_pads=[pad]), chain
        )

    def test_removes_producer_pal_from_a_chain_a_drum_rack_lists_twice(self):
        chain = FakeHolder([pal()])
        pad = types.SimpleNamespace(chains=[chain])
        self.assert_loaded_without_producer_pal(
            FakeDevice("Drums", chains=[chain], drum_pads=[pad]), chain
        )

    def test_removes_producer_pal_from_a_nested_rack(self):
        chain = FakeHolder([pal()])
        inner = FakeDevice("Inner", chains=[chain])
        self.assert_loaded_without_producer_pal(rack_with(inner), chain)

    def test_removes_every_producer_pal_in_the_preset(self):
        first = FakeHolder([pal(), FakeDevice("EQ"), pal()])
        second = FakeHolder([pal()])
        rack = FakeDevice("Rack", chains=[first, second])
        track = FakeHolder([])
        browser = FakeBrowser(lambda _: track.devices.append(rack))

        result = load(FakeSong([track]), browser)

        self.assertTrue(result["removed_producer_pal"])
        self.assertEqual([d.name for d in first.devices], ["EQ"])
        self.assertEqual(second.devices, [])

    def test_refuses_a_preset_that_is_producer_pal_and_deletes_it(self):
        existing = FakeDevice("EQ")
        track = FakeHolder([existing])
        self.assert_refused_and_removed(track, pal())
        self.assertEqual(track.devices, [existing])

    def test_deletes_the_whole_device_when_producer_pal_cannot_be_removed(self):
        track = FakeHolder([])
        chain = FakeHolder([pal()], refuses=True)
        self.assert_refused_and_removed(track, FakeDevice("Rack", chains=[chain]))
        self.assertEqual(track.devices, [])

    def test_leaves_the_users_own_producer_pal_alone(self):
        users = pal()
        track = FakeHolder([users])
        clean = rack_with(FakeDevice("EQ"))
        result = load(
            FakeSong([track]),
            FakeBrowser(lambda _: track.devices.append(clean)),
        )

        self.assertEqual(result["devices"], ["Producer_Pal.amxd", "Rack"])
        self.assertNotIn("removed_producer_pal", result)
        self.assertEqual(track.deleted, [])

    def test_keeps_the_users_producer_pal_next_to_a_preset_holding_one(self):
        users = pal()
        track = FakeHolder([users])
        added = rack_with(pal())

        result = load(
            FakeSong([track]), FakeBrowser(lambda _: track.devices.append(added))
        )

        self.assertTrue(result["removed_producer_pal"])
        self.assertEqual(track.devices, [users, added])
        self.assertEqual(added.chains[0].devices, [])

    def test_keeps_the_track_it_made(self):
        song = FakeSong([FakeHolder([FakeDevice("Mine")])])
        browser = FakeBrowser(
            lambda _: song.tracks[-1].devices.append(rack_with(pal()))
        )

        result = load(song, browser, params={"track_type": "midi"})

        self.assertTrue(result["removed_producer_pal"])
        self.assertEqual([t.name for t in song.tracks], ["Track", "New"])
        self.assertEqual(song.deleted_tracks, [])

    def test_deletes_the_track_it_made_when_producer_pal_cannot_be_removed(self):
        song = FakeSong([FakeHolder([FakeDevice("Mine")])])
        stuck = FakeDevice("Rack", chains=[FakeHolder([pal()], refuses=True)])
        browser = FakeBrowser(lambda _: song.tracks[-1].devices.append(stuck))

        with self.assertRaises(routes.RouteError) as caught:
            load(song, browser, params={"track_type": "midi"})

        self.assertTrue(
            caught.exception.payload["error"].endswith("nothing was loaded")
        )
        self.assertEqual([t.name for t in song.tracks], ["Track"])
        self.assertEqual([t.name for t in song.deleted_tracks], ["New"])
        self.assertEqual(song.tracks[0].devices[0].name, "Mine")

    def test_says_so_when_the_loaded_device_cannot_be_removed(self):
        track = FakeHolder([], name="Drums", refuses=True)
        browser = FakeBrowser(lambda _: track.devices.append(pal()))

        with self.assertRaises(routes.RouteError) as caught:
            load(FakeSong([track]), browser)

        message = caught.exception.payload["error"]
        self.assertEqual(caught.exception.status, 409)
        self.assertIn("the new device couldn't be removed (Live said no)", message)
        self.assertIn("remove it by hand", message)
        self.assertNotIn("nothing was loaded", message)

    def test_says_so_when_the_track_it_made_cannot_be_deleted(self):
        song = FakeSong([])
        browser = FakeBrowser(lambda _: song.tracks[-1].devices.append(pal()))
        song.delete_track = mock.Mock(side_effect=RuntimeError("no"))

        with self.assertRaises(routes.RouteError) as caught:
            load(song, browser, params={"track_type": "midi"})

        self.assertIn(
            "the new device couldn't be removed", caught.exception.payload["error"]
        )

    def test_loads_a_preset_without_producer_pal(self):
        track = FakeHolder([])
        browser = FakeBrowser(
            lambda _: track.devices.append(rack_with(FakeDevice("EQ")))
        )
        result = load(FakeSong([track]), browser)

        self.assertEqual(result["devices"], ["Rack"])
        self.assertNotIn("removed_producer_pal", result)
        self.assertEqual(track.deleted, [])

    def test_loads_producer_pal_itself_into_a_set_without_it(self):
        track = FakeHolder([])
        browser = FakeBrowser(lambda _: track.devices.append(pal()))
        item = types.SimpleNamespace(name="Producer_Pal.amxd", is_loadable=True)
        result = load(FakeSong([track]), browser, item=item)

        self.assertEqual(result["devices"], ["Producer_Pal.amxd"])
        self.assertEqual(track.deleted, [])

    def test_loads_when_no_new_device_has_shown_up_yet(self):
        track = FakeHolder([FakeDevice("EQ")])
        result = load(FakeSong([track]), FakeBrowser())

        self.assertEqual(result["devices"], ["EQ"])


class HotswapTest(unittest.TestCase):
    def swap_in(self, track, new_device):
        def on_load(target):
            track.devices[track.devices.index(target)] = new_device

        return FakeBrowser(on_load)

    def test_removes_producer_pal_from_the_replacement_and_keeps_it(self):
        track = FakeHolder([FakeDevice("Reverb")])
        eq = FakeDevice("EQ")
        new = rack_with(eq, pal())
        result = hotswap(FakeSong([track]), self.swap_in(track, new))

        self.assertTrue(result["removed_producer_pal"])
        self.assertEqual(result["device"], {"name": "Rack", "replaced": True})
        self.assertEqual(track.devices, [new])
        self.assertEqual(new.chains[0].devices, [eq])

    def test_removes_producer_pal_from_a_rack_kept_in_place(self):
        reverb = FakeDevice("Reverb")
        rack = rack_with(reverb)
        track = FakeHolder([rack])

        # Live renames a kept device after the preset.
        def on_load(target):
            target.name = "Cool Rack"
            target.chains[0].devices.append(pal())

        result = hotswap(FakeSong([track]), FakeBrowser(on_load))

        self.assertTrue(result["removed_producer_pal"])
        self.assertEqual(track.devices, [rack])
        self.assertEqual(rack.chains[0].devices, [reverb])

    def test_removes_producer_pal_from_a_replacement_inside_a_chain(self):
        chain = FakeHolder([FakeDevice("Reverb")], name="Chain")
        track = FakeHolder([FakeDevice("Rack", chains=[chain])])
        new = rack_with(pal())
        browser = FakeBrowser(lambda target: chain.devices.__setitem__(0, new))

        result = hotswap(
            FakeSong([track]),
            browser,
            "live_set tracks 0 devices 0 chains 0 devices 0",
        )

        self.assertTrue(result["removed_producer_pal"])
        self.assertEqual(chain.devices, [new])
        self.assertEqual(new.chains[0].devices, [])

    def test_deletes_a_replacement_that_is_producer_pal_and_says_the_slot_is_empty(
        self,
    ):
        track = FakeHolder([FakeDevice("Reverb")])
        browser = self.swap_in(track, pal())

        with self.assertRaises(routes.RouteError) as caught:
            hotswap(FakeSong([track]), browser)

        self.assertEqual(caught.exception.status, 409)
        self.assertTrue(caught.exception.payload["changed"])
        message = caught.exception.payload["error"]
        self.assertIn("contains the Producer Pal device", message)
        self.assertIn("the slot is now empty", message)
        self.assertIn("undoing this call brings the old device back", message)
        self.assertEqual(track.devices, [])

    def test_deletes_the_replacement_when_producer_pal_cannot_be_removed(self):
        track = FakeHolder([FakeDevice("Reverb")])
        stuck = FakeDevice("Rack", chains=[FakeHolder([pal()], refuses=True)])

        with self.assertRaises(routes.RouteError) as caught:
            hotswap(FakeSong([track]), self.swap_in(track, stuck))

        self.assertTrue(caught.exception.payload["changed"])
        self.assertIn("the slot is now empty", caught.exception.payload["error"])
        self.assertEqual(track.devices, [])

    def test_says_so_when_the_device_cannot_be_deleted(self):
        track = FakeHolder([FakeDevice("Reverb")], refuses=True)
        browser = self.swap_in(track, pal())

        with self.assertRaises(routes.RouteError) as caught:
            hotswap(FakeSong([track]), browser)

        self.assertTrue(caught.exception.payload["changed"])
        message = caught.exception.payload["error"]
        self.assertIn("removing it failed (Live said no)", message)
        self.assertIn("delete the device at live_set tracks 0 devices 0", message)
        self.assertNotIn("slot is now empty", message)
        self.assertNotIn("undo", message)

    def test_refuses_a_target_that_holds_producer_pal_before_loading(self):
        for target in (pal(), rack_with(pal())):
            track = FakeHolder([target])
            browser = FakeBrowser()

            with self.assertRaises(routes.RouteError) as caught:
                hotswap(FakeSong([track]), browser)

            self.assertEqual(caught.exception.status, 409)
            self.assertNotIn("changed", caught.exception.payload)
            self.assertEqual(browser.loaded, [])
            self.assertEqual(track.devices, [target])

    def test_hotswaps_a_preset_without_producer_pal(self):
        track = FakeHolder([FakeDevice("Reverb")])
        browser = self.swap_in(track, rack_with(FakeDevice("EQ")))
        result = hotswap(FakeSong([track]), browser)

        self.assertEqual(result["device"], {"name": "Rack", "replaced": True})
        self.assertNotIn("removed_producer_pal", result)
        self.assertEqual(track.deleted, [])


if __name__ == "__main__":
    unittest.main()
