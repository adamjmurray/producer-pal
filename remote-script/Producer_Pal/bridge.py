# Copyright (C) Producer Pal contributors
# SPDX-License-Identifier: MIT

"""The remote script itself: the main-thread pump and Live's callback surface."""

import math
import queue
import threading
import time
import traceback

import Live

from . import routes
from .errors import RouteError
from .http_server import BridgeHTTPServer

# Tried in order. 3350 is skipped: it's the MCP server's port, and Live loads
# this script first, so we'd take it from the device. Nine ports is more Live
# instances than anyone runs.
PORTS = (3349, *range(3351, 3359))

# How long a request waits for Live's main thread to run it, and then for it to
# finish. A request that sends `expires_in_ms` or `expires_at_ms` waits to start
# until then. Once started, its run gets until then too, or REQUEST_TIMEOUT if
# that is longer, so time queued behind other jobs isn't charged to it. One
# without either waits REQUEST_TIMEOUT from queueing, then REQUEST_TIMEOUT more
# if the job has started. Walking a big plugin folder for the first time is the
# slow case.
REQUEST_TIMEOUT = 30.0

# How far past its expiry a started job may still answer. Not less than the
# client's own wait past it (1s), or this gives up while the client still waits.
REPLY_GRACE = 1.0

# The longest `expires_in_ms` taken, or `expires_at_ms` from now. A larger one
# would only tie up a thread, and a huge one overflows the wait.
MAX_EXPIRES_IN_MS = 3_600_000

# The earliest `expires_at_ms` taken (2020-01-01 UTC, in epoch ms). An earlier
# one is a client mistake, such as seconds or a relative time, not a deadline.
MIN_EXPIRES_AT_MS = 1_577_836_800_000

# While the server has a request in flight, `update_display` keeps looping so
# the HTTP threads don't wait a whole tick per hop. Live holds the GIL between
# ticks, so those threads only run while we sleep. Never sleep when idle: it
# would cost Live's main thread on every tick.
#
# The longest one call spends looping. A running job is never cut short.
YIELD_BUDGET = 0.020
# Not-busy checks in a row, after being busy, before we stop. Between accept()
# and the request being counted, the server briefly looks idle.
YIELD_QUIET_CHECKS = 3
# One sleep, long enough to hand the GIL to the HTTP threads.
YIELD_SLEEP = 0.001

# Ends the error for a job Live skipped: it changed nothing, so a re-run is safe.
_RERUN = "; nothing changed, re-run it"


class ProducerPalBridge:
    def __init__(self, c_instance):
        self._c_instance = c_instance
        self._jobs = queue.Queue()
        # Cleanups other modules register by name. They run when Live
        # disconnects the script and before a hot reload.
        self.cleanups = {}
        self._server = BridgeHTTPServer(PORTS, self._dispatch, self.log)
        self._server.start()

    @property
    def port(self):
        """The port the server bound, or None when it couldn't."""
        return self._server.port

    @property
    def song(self):
        return self._c_instance.song()

    @property
    def app(self):
        return Live.Application.get_application()

    def log(self, message):
        self._c_instance.log_message("[Producer Pal] " + str(message))

    # --- HTTP thread ---------------------------------------------------

    def _dispatch(self, method, path, params):
        """Called on an HTTP worker thread. Hands the work to the main thread and waits."""
        # Read through the module on every request, so a hot reload (see
        # hot_reload.py) takes effect.
        handler = routes.ROUTES.get(path)
        if handler is None:
            return 404, {
                "error": "unknown route: " + path,
                "routes": sorted(routes.ROUTES),
            }
        if path in routes.POST_ONLY and method != "POST":
            return 405, {"error": "%s needs POST" % path}
        try:
            expires_at = _expires_at(
                params.get("expires_in_ms"), params.get("expires_at_ms")
            )
        except ValueError as err:
            return 400, {"error": str(err)}
        yield_after = path in getattr(routes, "YIELD_AFTER", ())
        job = _Job(handler, self, params, expires_at, yield_after=yield_after)
        self._jobs.put(job)
        return job.wait()

    # --- Live's main thread --------------------------------------------

    def update_display(self):
        """Live calls this ~10x/sec. It is the only place we touch the Live API.

        Runs queued jobs. While the server is busy it sleeps briefly between
        rounds, so the HTTP threads can queue the next job without waiting a tick.
        """
        start = time.monotonic()
        was_busy = False
        quiet = 0
        while True:
            if self._run_queued_jobs():
                return
            if self._server.busy():
                was_busy = True
                quiet = 0
            else:
                quiet += 1
                if not was_busy or quiet >= YIELD_QUIET_CHECKS:
                    return
            if time.monotonic() - start >= YIELD_BUDGET:
                return
            time.sleep(YIELD_SLEEP)

    def _run_queued_jobs(self):
        """Run queued jobs; return True when a job asks to yield the tick."""
        while True:
            try:
                job = self._jobs.get_nowait()
            except queue.Empty:
                return False
            job.run()
            if getattr(job, "yield_after", False):
                return True

    def run_cleanups(self):
        """Run and forget every registered cleanup. Main thread only.

        So nothing a module holds in Live (listeners, say) outlives the code
        that handles it. A cleanup that fails is logged, not raised.
        """
        # getattr: a test (or a bridge from before this existed) may never
        # have set it.
        cleanups = getattr(self, "cleanups", None) or {}
        self.cleanups = {}
        for name, cleanup in cleanups.items():
            try:
                cleanup()
            except Exception:
                self.log("cleanup %s failed:\n%s" % (name, traceback.format_exc()))

    def disconnect(self):
        self.run_cleanups()
        self._server.stop()

    # --- the rest of what Live expects a control surface to have ---------

    def connect_script_instances(self, instances):
        pass

    def can_lock_to_devices(self):
        return False

    def lock_to_device(self, device):
        pass

    def unlock_from_device(self, device):
        pass

    def toggle_lock(self):
        pass

    def set_appointed_device(self, device):
        pass

    def suggest_input_port(self):
        return ""

    def suggest_output_port(self):
        return ""

    def suggest_map_mode(self, cc_no, channel):
        return Live.MidiMap.MapMode.absolute

    def supports_pad_translation(self):
        return False

    def show_message(self, message):
        self._c_instance.show_message(message)

    def request_rebuild_midi_map(self):
        self._c_instance.request_rebuild_midi_map()

    def build_midi_map(self, midi_map_handle):
        pass

    def receive_midi(self, midi_bytes):
        pass

    def handle_sysex(self, midi_bytes):
        pass

    def refresh_state(self):
        pass

    def is_extension(self):
        return False


class _Job:
    """One HTTP request, waiting to be run on Live's main thread."""

    def __init__(self, handler, bridge, params, expires_at=None, yield_after=False):
        self._handler = handler
        self._bridge = bridge
        self._params = params
        # Monotonic time Live must start it by, or None for no limit.
        self._expires_at = expires_at
        self.yield_after = yield_after
        self._reply = queue.Queue(1)
        # A job either starts or is given up on, never both.
        self._lock = threading.Lock()
        self._started = threading.Event()
        self._abandoned = False

    def run(self):
        with self._lock:
            # The client gave up, or has by its expiry: it may have torn down
            # the track it named, so running now would land on whatever took
            # its place.
            if self._abandoned or self._expired():
                self._abandoned = True
                return
            self._started.set()
        try:
            self._reply.put((200, self._handler(self._bridge, self._params)))
        except RouteError as err:
            self._reply.put((err.status, err.payload))
        except Exception as err:
            self._bridge.log("request failed:\n" + traceback.format_exc())
            self._reply.put(
                (
                    500,
                    {
                        "error": "%s: %s" % (type(err).__name__, err),
                        "traceback": traceback.format_exc(),
                    },
                )
            )

    def wait(self):
        """The reply, or a 504 when Live didn't start the job or finish it in time."""
        if self._expires_at is None:
            return self._wait_from_queueing()
        return self._wait_from_start()

    def _wait_from_queueing(self):
        # No expiry: REQUEST_TIMEOUT for the job to start, from when it queued.
        try:
            return self._reply.get(timeout=REQUEST_TIMEOUT)
        except queue.Empty:
            pass
        with self._lock:
            if not self._started.is_set():
                self._abandoned = True
                return 504, {
                    "error": "Live did not run the request within %ss%s"
                    % (REQUEST_TIMEOUT, _RERUN)
                }
        return self._wait_for_reply()

    def _wait_from_start(self):
        # An expiry: wait for the job to start until then.
        if not self._started.wait(self._queue_limit()):
            with self._lock:
                if not self._started.is_set():
                    self._abandoned = True
                    return 504, {
                        "error": "the request expired before Live ran it" + _RERUN
                    }
        return self._wait_for_reply()

    def _wait_for_reply(self):
        # The job started. If it finishes after the client stopped waiting, the
        # client reports a change that did happen.
        limit = self._run_limit()
        try:
            return self._reply.get(timeout=limit)
        except queue.Empty:
            # `started` tells the client Live may have made the change anyway.
            return 504, {
                "error": "Live started the request but didn't finish it within %ss"
                % round(limit, 1),
                "started": True,
            }

    def _run_limit(self):
        """How long to wait for a started job: at least REQUEST_TIMEOUT."""
        if self._expires_at is None:
            return REQUEST_TIMEOUT
        return max(REQUEST_TIMEOUT, self._queue_limit() + REPLY_GRACE)

    def _queue_limit(self):
        """How long to wait for Live to start a job that has an expiry."""
        return max(0.0, self._expires_at - time.monotonic())

    def _expired(self):
        return self._expires_at is not None and time.monotonic() >= self._expires_at


def _expires_at(expires_in_ms, expires_at_ms=None):
    """When a job must start by, on the monotonic clock, or None when not sent.

    `expires_at_ms` is a deadline in epoch ms. It wins over `expires_in_ms`: the
    request may sit in the socket while Live's main thread holds the GIL, and
    only a deadline counts that wait. Taken here, it is converted by what is
    left on the wall clock now, so a late-taken request starts already expired.
    `expires_in_ms` is what an older client sends, counted from now. Clients
    send a bit less than how long they'll wait, so a job Live starts in time can
    still reply before they give up. Both are checked when both are sent.
    """
    relative = _relative_ms(expires_in_ms)
    if expires_at_ms is None or expires_at_ms == "":
        if relative is None:
            return None
        return time.monotonic() + relative / 1000.0
    deadline = _milliseconds("expires_at_ms", expires_at_ms)
    if deadline < MIN_EXPIRES_AT_MS:
        raise ValueError(
            "expires_at_ms must be epoch milliseconds, got %r"
            % (expires_at_ms,)
        )
    # Monotonic first: a pause between the two reads can only move the deadline
    # earlier.
    now = time.monotonic()
    left = deadline - time.time() * 1000.0
    _within_cap("expires_at_ms", expires_at_ms, left)
    # Already past is fine: the job is skipped.
    return now + left / 1000.0


def _relative_ms(expires_in_ms):
    """`expires_in_ms` as a number checked to be 0 or more and not too big,
    or None when not sent."""
    if expires_in_ms is None or expires_in_ms == "":
        return None
    ms = _milliseconds("expires_in_ms", expires_in_ms)
    if ms < 0:
        raise _not_a_number("expires_in_ms", expires_in_ms)
    return _within_cap("expires_in_ms", expires_in_ms, ms)


def _not_a_number(name, value):
    return ValueError("%s must be a number, 0 or more, got %r" % (name, value))


def _milliseconds(name, value):
    if isinstance(value, bool):
        raise _not_a_number(name, value)
    try:
        ms = float(str(value).strip())
    except ValueError:
        raise _not_a_number(name, value)
    if not math.isfinite(ms):
        raise _not_a_number(name, value)
    return ms


def _within_cap(name, value, ms):
    if ms > MAX_EXPIRES_IN_MS:
        raise ValueError(
            "%s must be at most %d from now, got %r"
            % (name, MAX_EXPIRES_IN_MS, value)
        )
    return ms
