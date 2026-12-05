# Producer Pal
# Copyright (C) 2026 Adam Murray
# AI assistance: Claude (Anthropic)
# SPDX-License-Identifier: MIT

"""/generated-device/set-params with fake Live objects.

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

ROUTE = "/generated-device/set-params"
PATH = "live_set tracks 0 devices 0"


class FakeParam:
    def __init__(self, value, automation_state=0):
        self.value = value
        self.automation_state = automation_state


class FakeSong:
    def __init__(self, params):
        device = types.SimpleNamespace(parameters=params)
        self.tracks = [types.SimpleNamespace(devices=[device])]
        self.steps = []

    def begin_undo_step(self):
        self.steps.append("begin")

    def end_undo_step(self):
        self.steps.append("end")


def ask(song, **params):
    bridge = types.SimpleNamespace(song=song)
    return routes.ROUTES[ROUTE](bridge, {"device_path": PATH, **params})


class GeneratedDeviceTest(unittest.TestCase):
    def test_is_registered_as_a_write_route(self):
        self.assertIn(ROUTE, routes.ROUTES)
        self.assertIn(ROUTE, routes.POST_ONLY)

    def test_sets_the_params_in_one_undo_step(self):
        params = [FakeParam(0.0), FakeParam(0.1), FakeParam(0.2)]
        song = FakeSong(params)
        result = ask(song, values=[[1, 0.5], [2, 0.75]], expect=[[1, 0.1]])

        self.assertEqual([p.value for p in params], [0.0, 0.5, 0.75])
        self.assertEqual(song.steps, ["begin", "end"])
        self.assertEqual((result["set"], result["skipped"]), (2, 0))

    def test_leaves_an_automated_param_alone_when_asked(self):
        params = [FakeParam(0.0, automation_state=1), FakeParam(0.1)]
        result = ask(
            FakeSong(params), values=[[0, 0.5], [1, 0.5]], skip_automated=True
        )

        self.assertEqual([p.value for p in params], [0.0, 0.5])
        self.assertEqual((result["set"], result["skipped"]), (1, 1))

    def test_refuses_a_device_whose_params_dont_match(self):
        params = [FakeParam(0.0)]

        with self.assertRaises(RouteError) as raised:
            ask(FakeSong(params), values=[[0, 0.5]], expect=[[0, 0.9]])

        self.assertEqual(raised.exception.status, 409)
        self.assertEqual(params[0].value, 0.0)

    def test_refuses_a_path_with_no_device(self):
        song = FakeSong([FakeParam(0.0)])
        bridge = types.SimpleNamespace(song=song)

        with self.assertRaises(RouteError) as raised:
            routes.ROUTES[ROUTE](
                bridge, {"device_path": "live_set tracks 3 devices 0", "values": []}
            )

        self.assertEqual(raised.exception.status, 409)


if __name__ == "__main__":
    unittest.main()
