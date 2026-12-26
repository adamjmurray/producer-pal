# Copyright (C) Producer Pal contributors
# SPDX-License-Identifier: MIT

"""A request's `expires_in_ms` or `expires_at_ms`: Live skips a job it gets to too late.

Run: PYTHONDONTWRITEBYTECODE=1 python3 -m unittest discover -s remote-script/tests
"""

import os
import queue
import sys
import threading
import time
import types
import unittest

# Keep __pycache__ out of the checkout.
sys.dont_write_bytecode = True
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
# Only Live's own Python has this module; the package imports it on load.
sys.modules.setdefault("Live", types.ModuleType("Live"))

from Producer_Pal import bridge, routes  # noqa: E402


class Handler:
    """A route handler that records its calls."""

    def __init__(self):
        self.calls = 0

    def __call__(self, _bridge, _params):
        self.calls += 1
        return {"ok": True}


class BlockingHandler(Handler):
    """A route handler that says it started, then runs until released."""

    def __init__(self):
        super().__init__()
        self.started = threading.Event()
        self.release = threading.Event()

    def __call__(self, bridge_, params):
        self.started.set()
        self.release.wait(5)
        return super().__call__(bridge_, params)


class TimeoutRecorder:
    """Stands in for a job's started flag: records the wait, then times out."""

    def __init__(self):
        self.timeouts = []

    def wait(self, timeout=None):
        self.timeouts.append(timeout)
        return False

    def is_set(self):
        return False


class ReplyRecorder:
    """Stands in for a job's reply queue: records the wait, then times out."""

    def __init__(self):
        self.timeouts = []

    def get(self, timeout=None):
        self.timeouts.append(timeout)
        raise queue.Empty


def short_timeout(seconds):
    """Make REQUEST_TIMEOUT short for a test; returns what undoes it."""
    original = bridge.REQUEST_TIMEOUT
    bridge.REQUEST_TIMEOUT = seconds

    def restore():
        bridge.REQUEST_TIMEOUT = original

    return restore


def job(handler, expires_in):
    """A job that expires `expires_in` seconds from now, or never for None."""
    expires_at = None if expires_in is None else time.monotonic() + expires_in
    return bridge._Job(handler, None, {}, expires_at)


def dispatch(handler, params):
    """POST /load through the bridge, with Live running each job as it's queued."""
    surface = object.__new__(bridge.ProducerPalBridge)
    surface._jobs = types.SimpleNamespace(put=lambda queued: queued.run())
    original = routes.ROUTES["/load"]
    routes.ROUTES["/load"] = handler
    try:
        return surface._dispatch("POST", "/load", params)
    finally:
        routes.ROUTES["/load"] = original


class ExpiryTest(unittest.TestCase):
    def test_skips_a_job_that_expired_before_live_ran_it(self):
        handler = Handler()
        expired = job(handler, -1)

        expired.run()

        self.assertEqual(handler.calls, 0)
        self.assertEqual(
            expired.wait(),
            (
                504,
                {
                    "error": "the request expired before Live ran it"
                    "; nothing changed, re-run it"
                },
            ),
        )

    def test_runs_a_job_before_it_expires(self):
        handler = Handler()
        pending = job(handler, 60)

        pending.run()

        self.assertEqual(handler.calls, 1)
        self.assertEqual(pending.wait(), (200, {"ok": True}))

    def test_waits_30s_with_no_expiry(self):
        pending = job(Handler(), None)
        pending._reply = ReplyRecorder()

        status, payload = pending.wait()

        self.assertEqual(pending._reply.timeouts, [30.0])
        self.assertEqual(status, 504)
        self.assertEqual(
            payload["error"],
            "Live did not run the request within 30.0s; nothing changed, re-run it",
        )

    def test_waits_until_an_expiry_sooner_than_30s(self):
        pending = job(Handler(), 5)
        pending._started = TimeoutRecorder()

        pending.wait()

        self.assertAlmostEqual(pending._started.timeouts[0], 5, delta=0.5)

    def test_waits_until_an_expiry_later_than_30s(self):
        # The client set the limit, so the 30s default doesn't cut it short.
        pending = job(Handler(), 100)
        pending._started = TimeoutRecorder()

        status, payload = pending.wait()

        self.assertAlmostEqual(pending._started.timeouts[0], 100, delta=0.5)
        self.assertEqual(status, 504)
        self.assertIn("expired before Live ran it", payload["error"])
        self.assertNotIn("started", payload)

    def test_skips_a_job_the_http_side_gave_up_on(self):
        handler = Handler()
        pending = job(handler, 0)

        self.assertEqual(pending.wait()[0], 504)
        pending.run()

        self.assertEqual(handler.calls, 0)

    def test_replies_for_a_job_that_started_before_it_expired(self):
        # It's still running at its expiry, so the HTTP side waits it out.
        handler = BlockingHandler()
        pending = job(handler, 60)
        runner = threading.Thread(target=pending.run)
        runner.start()
        handler.started.wait(5)
        pending._expires_at = time.monotonic() - 1
        threading.Timer(0.05, handler.release.set).start()

        self.assertEqual(pending.wait(), (200, {"ok": True}))
        runner.join()

    def test_stops_waiting_on_a_started_job_that_never_finishes(self):
        handler = BlockingHandler()
        pending = job(handler, None)
        runner = threading.Thread(target=pending.run)
        runner.start()
        handler.started.wait(5)
        original = bridge.REQUEST_TIMEOUT
        bridge.REQUEST_TIMEOUT = 0.05
        try:
            status, payload = pending.wait()
        finally:
            bridge.REQUEST_TIMEOUT = original
            handler.release.set()
        runner.join()

        self.assertEqual(status, 504)
        self.assertIn("didn't finish", payload["error"])
        # Live may have made the change, so the client must not call it a no-op.
        self.assertIs(payload["started"], True)

    def test_a_started_job_gets_until_its_expiry_when_that_is_past_30s(self):
        # And a moment more, since the client waits up to 1s past its expiry.
        pending = job(Handler(), 100)
        pending._started.set()
        pending._reply = ReplyRecorder()

        status, payload = pending.wait()

        self.assertAlmostEqual(pending._reply.timeouts[0], 101, delta=0.5)
        self.assertEqual(status, 504)
        self.assertIn("didn't finish it within 101.0s", payload["error"])

    def test_a_started_job_gets_30s_when_its_expiry_is_sooner(self):
        pending = job(Handler(), 5)
        pending._started.set()
        pending._reply = ReplyRecorder()

        pending.wait()

        self.assertEqual(pending._reply.timeouts, [30.0])

    def test_a_started_job_with_an_expiry_that_never_finishes_gets_a_504(self):
        handler = BlockingHandler()
        pending = job(handler, 60)
        runner = threading.Thread(target=pending.run)
        runner.start()
        handler.started.wait(5)
        pending._expires_at = time.monotonic()
        restore = short_timeout(0.2)
        try:
            status, payload = pending.wait()
        finally:
            restore()
            handler.release.set()
        runner.join()

        self.assertEqual(status, 504)
        self.assertIn("didn't finish", payload["error"])
        self.assertIs(payload["started"], True)

    def test_a_queued_job_is_not_charged_for_its_wait(self):
        # Queued for 1s, twice REQUEST_TIMEOUT: the old timer, counted from
        # queueing, gave up on it at 0.5s.
        restore = short_timeout(0.5)
        handler = Handler()
        pending = job(handler, 60)
        threading.Timer(1.0, pending.run).start()
        try:
            self.assertEqual(pending.wait(), (200, {"ok": True}))
        finally:
            restore()

        self.assertEqual(handler.calls, 1)

    def test_the_run_timer_starts_when_the_job_does(self):
        # Starts at 1.5s, past REQUEST_TIMEOUT, and runs 0.4s of its 0.8s. A
        # timer counted from queueing would have given up before it started.
        restore = short_timeout(0.8)
        handler = BlockingHandler()
        pending = job(handler, 60)
        threading.Timer(1.5, pending.run).start()
        threading.Timer(1.9, handler.release.set).start()
        try:
            self.assertEqual(pending.wait(), (200, {"ok": True}))
        finally:
            restore()
            handler.release.set()

    def test_a_job_with_no_expiry_gets_the_old_two_waits(self):
        # Started at 0.1s and done at 0.8s: past REQUEST_TIMEOUT (0.5s) from
        # queueing, within the second wait that follows it.
        restore = short_timeout(0.5)
        handler = BlockingHandler()
        pending = job(handler, None)
        threading.Timer(0.1, pending.run).start()
        threading.Timer(0.8, handler.release.set).start()
        try:
            self.assertEqual(pending.wait(), (200, {"ok": True}))
        finally:
            restore()
            handler.release.set()

    def test_a_job_with_no_expiry_still_gives_up_waiting_to_start(self):
        restore = short_timeout(0.05)
        handler = Handler()
        pending = job(handler, None)
        try:
            status, payload = pending.wait()
        finally:
            restore()
        pending.run()

        self.assertEqual(status, 504)
        self.assertIn("did not run the request", payload["error"])
        self.assertNotIn("started", payload)
        self.assertEqual(handler.calls, 0)


class DispatchTest(unittest.TestCase):
    def test_runs_a_request_with_time_left(self):
        handler = Handler()

        self.assertEqual(
            dispatch(handler, {"expires_in_ms": 60000}), (200, {"ok": True})
        )
        self.assertEqual(handler.calls, 1)

    def test_takes_expires_in_ms_from_a_query_string(self):
        self.assertEqual(dispatch(Handler(), {"expires_in_ms": "60000"})[0], 200)

    def test_skips_a_request_that_has_expired(self):
        handler = Handler()

        status, payload = dispatch(handler, {"expires_in_ms": 0})

        self.assertEqual(status, 504)
        self.assertIn("expired", payload["error"])
        self.assertEqual(handler.calls, 0)

    def test_refuses_a_bad_expires_in_ms(self):
        for value in (-1, "soon", True, float("nan"), [5], float("inf")):
            with self.subTest(value=value):
                handler = Handler()

                status, payload = dispatch(handler, {"expires_in_ms": value})

                self.assertEqual(status, 400)
                self.assertIn("expires_in_ms must be a number", payload["error"])
                self.assertEqual(handler.calls, 0)

    def test_refuses_an_expires_in_ms_too_big_to_wait_for(self):
        # 1e13 ms overflows the wait after the job is queued, so the change
        # would run with nobody waiting.
        for value in (1e13, bridge.MAX_EXPIRES_IN_MS + 1, "1e13"):
            with self.subTest(value=value):
                handler = Handler()

                status, payload = dispatch(handler, {"expires_in_ms": value})

                self.assertEqual(status, 400)
                self.assertIn("expires_in_ms must be at most", payload["error"])
                self.assertEqual(handler.calls, 0)

    def test_takes_the_biggest_expires_in_ms(self):
        handler = Handler()

        status, _payload = dispatch(
            handler, {"expires_in_ms": bridge.MAX_EXPIRES_IN_MS}
        )

        self.assertEqual(status, 200)
        self.assertEqual(handler.calls, 1)


def epoch_ms(offset_ms):
    """A wall-clock time `offset_ms` from now, in epoch ms."""
    return time.time() * 1000.0 + offset_ms


class AbsoluteDeadlineTest(unittest.TestCase):
    def test_skips_a_job_whose_deadline_passed_before_it_was_taken(self):
        # The request sat in the socket while Live's main thread held the GIL,
        # so it is taken with all of its relative budget still unspent.
        handler = Handler()

        status, payload = dispatch(
            handler, {"expires_in_ms": 900, "expires_at_ms": epoch_ms(-1000)}
        )

        self.assertEqual(status, 504)
        self.assertIn("expired before Live ran it", payload["error"])
        self.assertEqual(handler.calls, 0)

    def test_the_deadline_wins_over_the_relative_budget(self):
        late = Handler()
        in_time = Handler()

        self.assertEqual(
            dispatch(late, {"expires_in_ms": 60000, "expires_at_ms": epoch_ms(-5)})[0],
            504,
        )
        self.assertEqual(
            dispatch(in_time, {"expires_in_ms": 0, "expires_at_ms": epoch_ms(60000)}),
            (200, {"ok": True}),
        )
        self.assertEqual((late.calls, in_time.calls), (0, 1))

    def test_takes_the_deadline_from_a_query_string(self):
        handler = Handler()

        status, _payload = dispatch(handler, {"expires_at_ms": str(epoch_ms(60000))})

        self.assertEqual(status, 200)
        self.assertEqual(handler.calls, 1)

    def test_a_job_that_waits_past_its_deadline_is_skipped(self):
        # Taken in time, but Live gets to it after the deadline.
        handler = Handler()
        pending = bridge._Job(
            handler, None, {}, bridge._expires_at(None, epoch_ms(-1))
        )

        pending.run()

        self.assertEqual(handler.calls, 0)

    def test_relative_alone_still_works(self):
        handler = Handler()

        self.assertEqual(dispatch(handler, {"expires_in_ms": 60000})[0], 200)
        self.assertEqual(dispatch(handler, {"expires_in_ms": 0})[0], 504)
        self.assertEqual(handler.calls, 1)

    def test_refuses_a_bad_deadline(self):
        for value in ("soon", True, float("nan"), [5], float("inf")):
            with self.subTest(value=value):
                handler = Handler()

                status, payload = dispatch(handler, {"expires_at_ms": value})

                self.assertEqual(status, 400)
                self.assertIn("expires_at_ms must be a number", payload["error"])
                self.assertEqual(handler.calls, 0)

    def test_refuses_a_deadline_that_is_not_epoch_ms(self):
        # Negative, a relative time, or epoch seconds instead of ms.
        for value in (-1, 0, 5000, time.time(), "1577836799999"):
            with self.subTest(value=value):
                handler = Handler()

                status, payload = dispatch(handler, {"expires_at_ms": value})

                self.assertEqual(status, 400)
                self.assertIn("epoch milliseconds", payload["error"])
                self.assertEqual(handler.calls, 0)

    def test_still_checks_the_relative_budget_when_both_are_sent(self):
        handler = Handler()

        status, payload = dispatch(
            handler, {"expires_in_ms": -1, "expires_at_ms": epoch_ms(60000)}
        )

        self.assertEqual(status, 400)
        self.assertIn("expires_in_ms must be a number", payload["error"])
        self.assertEqual(handler.calls, 0)

    def test_refuses_a_deadline_too_far_off_to_wait_for(self):
        handler = Handler()

        status, payload = dispatch(
            handler, {"expires_at_ms": epoch_ms(bridge.MAX_EXPIRES_IN_MS + 60000)}
        )

        self.assertEqual(status, 400)
        self.assertIn("expires_at_ms must be at most", payload["error"])
        self.assertEqual(handler.calls, 0)


if __name__ == "__main__":
    unittest.main()
