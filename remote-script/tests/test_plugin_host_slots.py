# Producer Pal
# Copyright (C) 2026 Adam Murray
# AI assistance: Claude (Anthropic)
# SPDX-License-Identifier: MIT

"""/plugin-host/slot-automation with fake Live objects.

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

from Producer_Pal import routes  # noqa: E402
from Producer_Pal.errors import RouteError  # noqa: E402

ROUTE = "/plugin-host/slot-automation"
PATH = "live_set tracks 0 devices 0"
NESTED = "live_set tracks 0 devices 1 chains 0 devices 0"


class FakeClip:
    def __init__(self, automated=()):
        self.automated = list(automated)
        self.has_envelopes = bool(self.automated)

    def automation_envelope(self, param):
        return object() if any(p is param for p in self.automated) else None


def clip_slot(clip=None):
    return types.SimpleNamespace(has_clip=clip is not None, clip=clip)


class FakeSet:
    """One track: a wrapper at d0, and a rack at d1 with a wrapper in chain 0."""

    def __init__(self, clips_for):
        self.params = [types.SimpleNamespace(value=0.25), types.SimpleNamespace(value=0.5)]
        self.track = types.SimpleNamespace(canonical_parent=None)
        self.wrapper = types.SimpleNamespace(parameters=self.params, canonical_parent=self.track)
        rack = types.SimpleNamespace(canonical_parent=self.track)
        chain = types.SimpleNamespace(canonical_parent=rack)
        self.nested = types.SimpleNamespace(parameters=self.params, canonical_parent=chain)
        chain.devices = [self.nested]
        rack.chains = [chain]
        rack.can_have_chains = True
        self.track.devices = [self.wrapper, rack]
        self.track.clip_slots = [clip_slot(c) for c in clips_for(self.params)]
        self.song = types.SimpleNamespace(tracks=[self.track])


def ask(live, path=PATH, **params):
    bridge = types.SimpleNamespace(song=live.song)
    body = {"device_path": path, "parameter_index": 1, "expect": [[0, 0.25]], **params}
    return routes.ROUTES[ROUTE](bridge, body)


class SlotAutomationTest(unittest.TestCase):
    def test_is_a_read_route(self):
        self.assertIn(ROUTE, routes.ROUTES)
        self.assertNotIn(ROUTE, routes.POST_ONLY)

    def test_counts_session_clips_with_an_envelope_for_the_param(self):
        live = FakeSet(lambda p: [FakeClip([p[1]]), None, FakeClip([p[0]]), FakeClip([p[0], p[1]])])

        self.assertEqual(ask(live), {"session_clips": 2})

    def test_counts_none_when_no_clip_automates_it(self):
        live = FakeSet(lambda p: [FakeClip(), FakeClip([p[0]])])

        self.assertEqual(ask(live), {"session_clips": 0})

    def test_finds_the_track_of_a_wrapper_inside_a_rack(self):
        live = FakeSet(lambda p: [FakeClip([p[1]])])

        self.assertEqual(ask(live, path=NESTED), {"session_clips": 1})

    def test_refuses_another_lives_device(self):
        live = FakeSet(lambda p: [FakeClip([p[1]])])

        with self.assertRaises(RouteError) as caught:
            ask(live, expect=[[0, 0.9]])
        self.assertEqual(caught.exception.status, 409)

    def test_refuses_a_param_the_device_does_not_have(self):
        live = FakeSet(lambda p: [])

        with self.assertRaises(RouteError) as caught:
            ask(live, parameter_index=2)
        self.assertEqual(caught.exception.status, 400)

    def test_counts_none_for_a_device_with_no_track(self):
        live = FakeSet(lambda p: [FakeClip([p[1]])])
        live.wrapper.canonical_parent = None

        self.assertEqual(ask(live), {"session_clips": 0})


if __name__ == "__main__":
    unittest.main()
