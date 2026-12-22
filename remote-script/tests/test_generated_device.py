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
        self.min = 0.0
        self.max = 1.0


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
            FakeSong(params),
            values=[[0, 0.5], [1, 0.5]],
            expect=[[1, 0.1]],
            skip_automated=True,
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
                bridge,
                {
                    "device_path": "live_set tracks 3 devices 0",
                    "values": [],
                    "expect": [[0, 0.0]],
                },
            )

        self.assertEqual(raised.exception.status, 409)

    def refused(self, status=400, **params):
        song = FakeSong([FakeParam(0.0), FakeParam(0.1)])
        with self.assertRaises(RouteError) as raised:
            ask(song, **params)

        self.assertEqual(raised.exception.status, status)
        self.assertEqual([p.value for p in song.tracks[0].devices[0].parameters], [0.0, 0.1])
        self.assertEqual(song.steps, [])

    def test_refuses_a_missing_or_empty_expect(self):
        for expect in ({}, {"expect": None}, {"expect": []}, {"expect": "x"}):
            with self.subTest(expect=expect):
                self.refused(values=[[0, 0.5]], **expect)

    def test_refuses_a_malformed_expect_entry(self):
        for entry in ([0], [0, 1, 2], "ab", ["x", 0.1], [1.5, 0.1], [0, None], [0, "x"], [0, 10**400]):
            with self.subTest(entry=entry):
                self.refused(values=[[0, 0.5]], expect=[entry])

    def test_an_expect_index_the_device_lacks_is_a_409(self):
        # Another Live's device at this path, with fewer params.
        for index in (-1, 2):
            with self.subTest(index=index):
                self.refused(status=409, values=[[0, 0.5]], expect=[[index, 0.1]])

    def test_a_mismatch_stays_a_409_when_values_are_bad(self):
        self.refused(status=409, values=[[5, 0.5]], expect=[[1, 0.9]])
        self.refused(status=409, values=[[0, 5.0]], expect=[[2, 0.1]])

    def test_refuses_a_param_index_that_is_negative_or_out_of_range(self):
        for index in (-1, 2, 1.5, "x", None, True):
            with self.subTest(index=index):
                self.refused(values=[[index, 0.5]], expect=[[0, 0.0]])

    def test_refuses_a_value_that_is_not_a_finite_number(self):
        for value in (float("nan"), float("inf"), 10**400, None, "0.5", True, [1]):
            with self.subTest(value=value):
                self.refused(values=[[0, value]], expect=[[0, 0.0]])

    def test_refuses_values_that_are_not_a_list_of_pairs(self):
        for values in ("x", {"0": 1}, [0.5], [[0]], [[0, 0.5, 1]], [None]):
            with self.subTest(values=values):
                self.refused(values=values, expect=[[0, 0.0]])

    def test_sets_nothing_when_a_later_entry_is_bad(self):
        self.refused(values=[[0, 0.5], [1, float("nan")]], expect=[[0, 0.0]])
        self.refused(values=[[0, 0.5], [5, 0.5]], expect=[[0, 0.0]])

    def test_sets_nothing_when_a_later_value_is_out_of_range(self):
        for value in (1.5, -0.1):
            with self.subTest(value=value):
                self.refused(values=[[0, 0.5], [1, value]], expect=[[0, 0.0]])

    def test_clamps_float_noise_past_an_end(self):
        params = [FakeParam(0.0)]
        ask(FakeSong(params), values=[[0, 1.00001]], expect=[[0, 0.0]])
        self.assertEqual(params[0].value, 1.0)

    def test_refuses_a_param_given_twice(self):
        self.refused(values=[[0, 0.5], [0, 0.6]], expect=[[0, 0.0]])

    def test_a_mismatch_is_a_409_even_with_good_values(self):
        self.refused(status=409, values=[[0, 0.5]], expect=[[1, 0.9]])

    def test_no_values_sets_nothing(self):
        params = [FakeParam(0.0)]
        result = ask(FakeSong(params), expect=[[0, 0.0]])

        self.assertEqual((result["set"], result["skipped"]), (0, 0))


if __name__ == "__main__":
    unittest.main()
