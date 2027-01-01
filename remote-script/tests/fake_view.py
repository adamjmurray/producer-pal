# Copyright (C) Producer Pal contributors
# SPDX-License-Identifier: MIT

"""A fake `song.view`, shared by the tests that load or hotswap devices."""


class FakeView:
    """Adds each selection to `events`, in order."""

    def __init__(self, events=None):
        self.events = [] if events is None else events
        self._selected_track = None

    @property
    def selected_track(self):
        return self._selected_track

    @selected_track.setter
    def selected_track(self, track):
        self._selected_track = track
        self.events.append(("select_track", track))

    def select_device(self, device):
        self.events.append(("select_device", device))
