// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

// Session-vs-Arrangement habits, playback, and general music-making advice —
// the "how to work in Live" fragment. Gated `"always"`: this is foundational
// judgment about the instrument, not instruction for any one tool, so no toolset
// makes it droppable — a worker handed a single clip to write still needs to know
// which view it lands in and what restarts when.
//
// This text used to leak bar|beat syntax (`n` durations and `1|1xN` repeats),
// which stark and midi-json users don't have. Nothing here may name a notation's
// syntax — the notation head owns that, and this fragment ships to all five.
//
// It may not name a tool or a parameter either, for the same reason: "always"
// means a create-clip-only worker pays for every word. Locators and
// routeToSource layering used to be here, and both are documented by the params
// themselves in update-live-set/playback/duplicate — already per-tool gated, and
// the only place a caller who can't use them never sees. Keep the BEHAVIOR (what
// restarts, what overrides what) and drop the mechanism.
export const workingWithLive = `## Working with Ableton Live

**Order of tool calls:** calls sent together can run in any order. When one depends on another (create then edit, change then play, play then read), send it only after the earlier one has answered.

**Views and Playback:**
- Session View: jam, try ideas, build scenes. Launching a scene restarts every clip in it — say so before doing it mid-session; to add a clip without restarting what's playing, start it in sync at the next loop start
- Arrangement View: structure songs on a timeline. Playing session clips overrides Arrangement playback on those tracks until they're stopped
- Recording into the Arrangement records only armed tracks, each take a new clip; an armed track can also record into an empty Session slot, optionally for a fixed length that then loops. To capture a track's sound (resample, bounce), route it into an armed audio track and record over the range. Playing Session clips stop, so copy one to the Arrangement first to capture it; in a take with no set end, ones launched later are recorded too

**Creating Music:**
- For drum tracks, look up the kit's actual pad notes instead of assuming General MIDI; give each drum an explicit duration and space repeated hits by that duration rather than by hand-listed grid beats — outside x/4 meters a grid beat is not a note value (see Time & Note Values)
- Use velocity dynamics (pp=40, p=60, mf=80, f=100, ff=120) for expression
- Keep harmonic rhythm in sync across tracks`;
