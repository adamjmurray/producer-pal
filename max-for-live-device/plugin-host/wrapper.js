// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

// Embedded in the plug-in host device's v8.codebox. Answers Producer Pal's
// requests about the plug-in hosted by this device's vst~.
//
// In:  request <id> <json>   on the shared "ppal-plugin-host-req" channel
//      pgmname <names...>   vst~ program names (pgmnames)
//      pname <names...>      vst~ parameter names (params)
//      pval <index> <value> <display>   vst~ get/changed output (valuemode 2)
//      openeditor bang       the Open button: opens the plug-in's window
//      knob <n> <value>      a panel knob was turned
//      knobpage <page>       the panel's tab picked a page of knobs
//      mapmode <0|1>         the panel's Map toggle
//      knobclick <n>         a knob's cell was clicked
//      knobunmap <n>         a knob's unmap button was clicked
// Out: messages to vst~
//
// The plug-in's state is read from vst~ and restored through a short-lived
// pattr bound to it. "vststate" is a stored-only blob parameter that Live saves
// with the Set. "vstname" is another such blob, holding the plug-in's name, and
// "vstslots" one holding which plug-in param each automation dial drives.
// Replies go to "ppal-plugin-host-res" as: plugin_host_response <id> <json>

autowatch = 0;
inlets = 1;
outlets = 1;

const REPLY_CHANNEL = "ppal-plugin-host-res";

const state = {
  plugin: null,
  names: [],
  programs: [],
  info: {},
  values: {},
};

function request(id, json) {
  let req;

  try {
    req = JSON.parse(json);
  } catch {
    return;
  }

  // Every host hears every request; only the addressed device answers.
  if (String(req.deviceId) !== ownDeviceId()) return;
  // A request can beat live.thisdevice's bang (a load, right after the device
  // is created). An id that matches says Live's API is up.
  liveready();

  busy++;

  let deferred = false;

  try {
    const before = WRITE_OPS.has(req.op) ? readState() : null;
    // A failed read with a plug-in loaded still waits: the write lands later.
    const wait =
      before != null || (WRITE_OPS.has(req.op) && loadedPlugin() != null);

    // The plug-in held its stored state before this change: the restore took
    // (maybe late), so this request saves as usual.
    if (before != null) noteStoredHeld(before);
    sentParams.clear();
    if (WRITE_OPS.has(req.op)) writeSeq++;

    if (req.op === "program" || req.op === "preset_restore") {
      const verify = recallPreset(req);

      deferred = true;
      settleThenFinish(id, {}, verify);

      return;
    }

    const result = handle(req);

    if (req.op === "load") {
      // A freshly loaded plug-in's state keeps changing for a moment; saving
      // it now would leave a second write behind, outside this call's undo step.
      deferred = true;
      settleThenFinish(id, result);
    } else if (wait) {
      deferred = true;
      changeThenFinish(id, result, before, req);
    } else if (isRead(req, result)) {
      reply(id, { success: true, ...result });
    } else {
      finish(id, result);
    }
  } catch (error) {
    deferred = false;
    reply(id, { success: false, error: String(error?.message ?? error) });
  } finally {
    if (!deferred) busy--;
    // Even when it threw: the search puts the param back either way.
    if (req.op === "find") echoesQuietUntil = Date.now() + CHANGE_MAX_MS;
  }
}

// Inside the request, so the tool call's own undo step covers the write.
// A failed write must not fail the request: say so in the reply instead.
// sent: the request sent the plug-in a change, which makes it an edit (see
// isEdit).
function finish(id, result, sent = false) {
  const stateError = saveState("request", sent);

  reply(id, {
    success: true,
    ...result,
    ...(stateError ? { stateError } : {}),
  });
}

// Wait until two reads of the plug-in's state, SETTLE_INTERVAL_MS apart, agree
// (at most SETTLE_MAX_MS), then save and reply. The reply is late but well
// inside the load timeout. busy stays up until then.
const SETTLE_INTERVAL_MS = 250;
const SETTLE_MAX_MS = 3000;

function settleThenFinish(id, result, verifyPreset = null) {
  let started = Date.now();
  let previous = verifyPreset ? null : readState();
  let problem;

  finishWhen(
    SETTLE_INTERVAL_MS,
    id,
    result,
    () => {
      // Reading too early can leave a slow plug-in reporting the old preset.
      const elapsed = Date.now() - started;

      if (verifyPreset && elapsed < LATE_READ_MS) return false;

      const current = readState();
      const ready = current === previous || elapsed >= SETTLE_MAX_MS;

      previous = current;

      if (verifyPreset) {
        try {
          problem = verifyPreset(current, ready);
        } catch {
          // A failed retry or check must not fall through to a successful save.
          problem = { changed: true, error: "could not verify the recalled preset" };

          return true;
        }
        if (problem?.retried) {
          started = Date.now();
          previous = null;

          return false;
        }
      }

      return ready;
    },
    () => {
      if (problem) reply(id, { success: false, ...problem });
      else finish(id, result, true);
    },
    verifyPreset != null,
  );
}

// Ops that change nothing. They never save: a write would add an undo step to
// a read and mark the Set changed. The poll saves any other change.
const READ_OPS = new Set([
  "info", "params", "slots", "find", "lookup", "programs", "preset_snapshot",
]);

function isRead(req, result) {
  return READ_OPS.has(req.op) || result.unchanged === true;
}

// A plug-in applies a written value after the request (a few ms for most;
// Aalto's VST2 takes ~115 ms on Live 13), so its state changes only then.
// Saving before that leaves the write to the 2 s poll, and a duplicate or Set
// save right after the call loses it. So wait for the change, at most
// CHANGE_MAX_MS (a write that changes nothing waits that long).
// raw too: it can change the plug-in (a program change).
const WRITE_OPS = new Set(["set", "write", "raw"]);
const CHANGE_INTERVAL_MS = 5;
const CHANGE_MAX_MS = 250;

// find replies at once, but the plug-in can echo its sweep after that. For
// CHANGE_MAX_MS, pval takes those echoes as the request's own: as an edit, one
// would save the plug-in's defaults over a stored state it hasn't taken.
let echoesQuietUntil = 0;

function changeThenFinish(id, result, before, req) {
  const started = Date.now();
  const save = () => finish(id, result, sentChange(req, result, before, started));
  const entries = [...sentParams.values()];
  // Nothing was sent (every entry refused, no params, an empty raw): nothing
  // to wait for beyond the usual.
  const sent = req.op === "raw" ? result.sent?.length > 0 : entries.length > 0;

  if (!sent) {
    const seen = changeWatcher(before);

    finishWhen(CHANGE_INTERVAL_MS, id, result, () => seen() != null, save);

    return;
  }

  const done =
    lateState() === false
      ? fastWait(before, req, entries, started)
      : slowWait(before, req, entries, started + LATE_READ_MS);
  // Latched: once done() says yes, never ask it again. A wait acts on each
  // call: past its cap, fastWait would demote the plug-in.
  let ready = false;
  const doneAndSettled = () => {
    ready ||= done();

    return ready && Date.now() - dialMovedAt >= DIAL_SETTLE_MS;
  };

  finishWhen(CHANGE_INTERVAL_MS, id, result, doneAndSettled, save, true);
}

// A moved dial sends its value to the plug-in again through its speedlim (20
// ms), and the plug-in's state can change once more. A save that reads before
// then leaves that change to a later save, a third undo step.
const DIAL_SETTLE_MS = 100;
// When a write last moved a slot's dial.
let dialMovedAt = 0;

// A check to call every CHANGE_INTERVAL_MS: null while waiting, then what the
// state came to, and whether it differs from `before`. A failed read (null) is
// not a change: keep waiting. With no state from before (null), no change can
// be seen: wait it out.
function changeWatcher(before) {
  const started = Date.now();

  return () => {
    const elapsed = Date.now() - started;
    const now = readState();
    const changed = before != null && now != null && now !== before;

    return changed || elapsed >= CHANGE_MAX_MS ? { now, changed } : null;
  };
}

// Some plug-ins (SWAM Violin 3, Crystalline, Super VHS, Comeback Kid) show a write in their state late, and a read made too soon sticks the old
// state. So a write makes no read for LATE_READ_MS, unless the plug-in is known
// to be on time ("normal"). Not known yet is treated as late: slow, but saved
// right. One `write` can learn it (see slowWait).
const LATE_READ_MS = 1500;
// A timestamp is a few places; more differing places than this is not one.
const MAX_NOISE = 64;
// Places either side of a differing one that a timestamp can shift.
const NOISE_MARGIN = 4;
// Two normal verdicts in a row make a plug-in normal, so leave room for doubts.
const LEARN_TRIES = 4;
const NORMAL_VERDICTS = 2;
// E must arrive this soon after the nudge to count as on time. SWAM is fresh
// only after tens of ms, and its timestamp then beats the fast path's wait.
const NORMAL_WITHIN_MS = 25;
// What is known of the loaded plug-in. late: true, false or null (not known).
// tries: nudges made. normals: normal verdicts in a row. zone, length: where
// its state changes by itself (a timestamp), and how long it was, as learned.
// clean: every verdict so far saw no such noise. Then zone is empty and length
// is not kept (a state can change length with its values): states are compared
// exactly. Once a verdict shows noise, zone and length are positional.
function freshLag(plugin) {
  return {
    plugin,
    late: null,
    tries: 0,
    normals: 0,
    zone: null,
    length: null,
    clean: true,
  };
}

let lag = freshLag(null);
// Waits during which nothing else may read the state, or the read sticks.
let holding = 0;
// Counts write requests, and which one wrote each param last, so a wait only
// sends a param back if no other request has written it since.
let writeSeq = 0;
const lastWriter = new Map();
// Counts restores and replaced states, so a wait can tell one landed under it.
let replaceCount = 0;
// What the request's write kept, by param index: {index, old, value, steps}.
// old: the raw value before it. steps: how many different displays the param
// has (null: not known).
const sentParams = new Map();

function lateState() {
  const plugin = loadedPlugin();

  if (lag.plugin !== plugin) lag = freshLag(plugin);

  return lag.late;
}

// The old state, a timestamp aside once the plug-in's noise zone is known.
function sameState(a, b) {
  return lag.zone == null ? a === b : !differsOutside(a, b, lag.zone);
}

// Moved as far as the demotion goes: by what the param shows when the write
// knows it (a stepped param rewritten to its own step shows the same), else by
// its raw value.
function movedShown(entry) {
  return entry.shown ?? moved(entry);
}

function moved({ old, value }) {
  return !Number.isFinite(old) || Math.abs(old - value) >= 1e-4;
}

// The wait of a write to a plug-in not known to be on time: no read for
// LATE_READ_MS, then one read (S). If a `write` moved a param and S is still the
// old state, send the values again and wait once more. If S shows the write and
// the plug-in is unknown, learn by nudging one param (see nudgeVerdict). F, read
// last, is what gets saved. Never sends to another plug-in, over a restore or
// over a param another request wrote. Never throws.
function slowWait(before, req, entries, readAt, origin = null) {
  const mine = origin?.mine ?? writeSeq;
  const plugin = origin?.plugin ?? loadedPlugin();
  const epoch = origin?.epoch ?? replaceCount;
  const stable = () => loadedPlugin() === plugin && replaceCount === epoch;
  const owned = () => ownedEntries(entries, mine);
  const send = (list, key) => {
    for (const e of list) outlet(0, e.index, e[key]);
  };
  // A same-value resend doesn't always refresh a stuck state; a real change
  // does. So go through the old value to the new, but only for a param that
  // isn't a toggle or trigger (or of unknown steps), which would fire again.
  const sendAgain = (list) => {
    for (const e of list) {
      if (Number.isFinite(e.old) && moved(e) && e.steps > 2) {
        outlet(0, e.index, e.old);
      }

      outlet(0, e.index, e.value);
    }
  };
  let step = "read";
  let dueAt = readAt;
  let retried = false;
  let retriedBack = false;
  let nudge = null;
  let nudgedAt = 0;
  let quick = false;
  let watch = null;
  let s = null;
  let e = null;

  // The nudge puts the param back unless something else has taken over.
  const putBack = (again = false) => {
    if (stable() && lastWriter.get(nudge.index) === mine) {
      if (again) sendAgain([nudge]);
      else send([nudge], "value");
    }
  };

  const readFresh = () => {
    if (req.op !== "write" || before == null) return true;

    s = readState();

    if (s == null || !stable()) return true;

    if (sameState(s, before)) {
      const again = retried ? [] : owned().filter(moved);

      if (again.length === 0) return true;

      retried = true;
      sendAgain(again);
      dueAt = Date.now() + LATE_READ_MS;

      return false;
    }

    // A call that retried saves what it reads and learns nothing.
    nudge =
      !retried && writeSeq === mine && canLearn()
        ? pickNudge(entries, mine)
        : null;

    if (nudge == null) return true;

    lag.tries++;
    send([nudge], "old");
    watch = changeWatcher(s);
    nudgedAt = Date.now();
    step = "early";

    return false;
  };

  const readEarly = () => {
    const seen = watch();

    if (seen == null) return false;

    e = seen.now;
    quick = Date.now() - nudgedAt <= NORMAL_WITHIN_MS;
    putBack();
    step = "back";
    dueAt = Date.now() + LATE_READ_MS;

    return false;
  };

  const readBack = () => {
    const f = readState();

    // Still the old state: the plug-in is slower than LATE_READ_MS. Send again
    // and wait once more, or the old state would be saved.
    if (!retriedBack && f != null && sameState(f, before) && stable()) {
      retriedBack = true;
      putBack(true);
      dueAt = Date.now() + LATE_READ_MS;

      return false;
    }

    if (stable() && writeSeq === mine) {
      const noise = s != null && f != null ? differAt(s, f) : null;

      learn(
        nudgeVerdict(before, s, e, f, quick),
        noise == null ? null : noiseZone(s, noise),
        s?.length,
      );
    }

    return true;
  };

  return () => {
    try {
      if (step === "early") return readEarly();
      if (Date.now() < dueAt) return false;

      return step === "read" ? readFresh() : readBack();
    } catch {
      // Not learned. Put the nudged param back if it is still out.
      try {
        if (step === "early") putBack();
      } catch {
        // The plug-in is gone: nothing to put back.
      }

      return true;
    }
  };
}

// Learn only when the plug-in is still unknown, and not while automation could
// move the state.
function canLearn() {
  return (
    lateState() == null &&
    lag.tries < LEARN_TRIES &&
    !(playing && slotOfIndex.size > 0)
  );
}

// The last param this request sent, if it is still ours, really moved and is
// continuous or has more than 2 steps (a toggle or trigger must not be set back
// and forth). Only the last: nudging an earlier one would send it again after
// a later one it may reset, and leave that one out of place.
function pickNudge(entries, mine) {
  const last = entries[entries.length - 1];
  const fit =
    last != null &&
    ownedEntries([last], mine).length === 1 &&
    moved(last) &&
    last.steps > 2 &&
    Number.isFinite(last.old);

  return fit ? last : null;
}

// The params this request wrote that nothing has changed since and no slot drives.
function ownedEntries(entries, mine) {
  return entries.filter(
    (e) => !slotOfIndex.has(e.index) && lastWriter.get(e.index) === mine,
  );
}

// Keep a verdict. Late is final. Normal counts, and NORMAL_VERDICTS in a row
// make it final; a doubt starts the count again. The noise zone is kept too (a
// state of another length starts over), for the fast path and the retry.
function learn(late, zone, length) {
  if (zone != null) {
    if (zone.size === 0 && lag.clean) {
      lag.zone = zone;
    } else if (lag.clean || lag.length !== length || lag.zone == null) {
      // Noise shows for the first time, or the state has another length.
      lag.clean = false;
      lag.normals = 0;
      lag.zone = zone;
      lag.length = length;
    } else {
      for (const place of zone) lag.zone.add(place);
    }
  }

  if (late === true) {
    lag.late = true;
  } else if (late === false) {
    if (++lag.normals >= NORMAL_VERDICTS) lag.late = false;
  } else {
    lag.normals = 0;
  }
}

// The wait of a write to a plug-in learned normal: until the state differs from
// `before` outside its noise zone on two polls in a row (to the same state),
// at most CHANGE_MAX_MS, polling as before. A timestamp alone doesn't count. If
// that doesn't happen (and the write moved a param), or the state's length is
// not the learned one, the plug-in is not known after all: mark it unknown and
// carry on with this call on the slow path, so the write is still saved right.
// Not for another plug-in, or over a restore: then the wait just ends.
function fastWait(before, req, entries, started) {
  const mine = writeSeq;
  const origin = { plugin: loadedPlugin(), epoch: replaceCount, mine };
  const stable = () =>
    loadedPlugin() === origin.plugin && replaceCount === origin.epoch;
  let slow = null;
  let seen = null; // the state of the last poll that showed a change

  const demote = () => {
    if (!stable()) return true;

    lag.late = null;
    lag.normals = 0;
    slow = slowWait(before, req, entries, started + LATE_READ_MS, origin);

    return false;
  };

  return () => {
    if (slow != null) return slow();
    if (!stable()) return true;

    const now = readState();
    const zone = lag.zone ?? new Set();

    if (now != null && lag.length != null && now.length !== lag.length) {
      return demote();
    }

    if (now != null && before != null && differsOutside(now, before, zone)) {
      if (seen != null && !differsOutside(now, seen, zone)) return true;

      seen = now;
    } else {
      seen = null;
    }

    if (Date.now() - started < CHANGE_MAX_MS) return false;

    // No way to tell with no state from before: as always, save at the cap.
    if (before != null && ownedEntries(entries, mine).some(movedShown)) {
      return demote();
    }

    return true;
  };
}

// The nudge: send the param's old value, read early (E), send the new one,
// wait, read (F). S and F are both fresh for the new value, so where they
// differ is noise (a timestamp or counter). Late: E is S outside the noise.
// Normal: E is `before` outside it and came within NORMAL_WITHIN_MS (`quick`);
// a fresh E that came later is late. Any other doubt is unknown: a wrong
// "normal" loses a write.
function nudgeVerdict(before, s, e, f, quick) {
  if (before == null || s == null || e == null || f == null) return null;

  const noise = differAt(s, f);

  if (noise == null) return null;

  const zone = noiseZone(s, noise);

  if (!differsOutside(e, s, zone)) return true;

  if (differsOutside(e, before, zone)) return null;

  return !quick;
}

// Where two states differ, or null when they differ in length or too many places.
function differAt(a, b) {
  if (a === b) return [];
  if (a.length !== b.length) return null;

  const at = [];

  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i] && at.push(i) > MAX_NOISE) return null;
  }

  return at;
}

// The places `at`, widened to the whole number around each digit among them
// and by NOISE_MARGIN either side.
function noiseZone(state, at) {
  const zone = new Set();
  const digit = (i) => state[i] >= "0" && state[i] <= "9";

  for (const place of at) {
    for (let i = place - NOISE_MARGIN; i <= place + NOISE_MARGIN; i++) {
      zone.add(i);
    }

    if (!digit(place)) continue;

    for (let i = place - 1; digit(i); i--) zone.add(i);
    for (let i = place + 1; digit(i); i++) zone.add(i);
  }

  return zone;
}

// Whether two states differ anywhere outside the zone (or in length).
function differsOutside(a, b, zone) {
  if (a === b) return false;
  if (a.length !== b.length) return true;

  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i] && !zone.has(i)) return true;
  }

  return false;
}

// Whether a write request sent the plug-in a change, which makes it an edit.
// A refused write isn't one: saving it would write the plug-in's defaults over
// an untaken restore. set and write go by the result, not the state: a
// plug-in can apply a write after CHANGE_MAX_MS, and slots can move the state
// meanwhile. raw can't say (it can be a read, like "get"), so the state must
// have changed with no slot writing since it was sent. While a restore is
// unconfirmed, a raw change that shows only later waits for the next edit.
function sentChange(req, result, before, sentAt) {
  if (req.op === "write") return result.params.some((entry) => entry.ok);
  if (req.op === "set") return result.params.length > 0;

  const now = readState();

  return (
    result.sent?.length > 0 &&
    before != null &&
    now != null &&
    now !== before &&
    slotWriteAt < sentAt
  );
}

// Max can garbage-collect a scheduled Task that nothing references, and then it
// never fires. Hold each one made by a local until it runs out or is cancelled.
const heldTasks = new Set();

// Every intervalMs, ask done(); once it says yes, save and reply. busy stays
// up until then. holds: nothing else reads the state meanwhile (see "late").
function finishWhen(
  intervalMs,
  id,
  result,
  done,
  save = () => finish(id, result),
  holds = false,
) {
  if (holds) holding++;

  const task = new Task(function () {
    let ready;

    try {
      ready = done();
    } catch {
      // The check failed: end the wait and save, so busy comes down.
      ready = true;
    }

    if (!ready) return;

    task.cancel();
    heldTasks.delete(task);

    try {
      save();
    } catch (error) {
      reply(id, { success: false, error: String(error?.message ?? error) });
    } finally {
      busy--;
      if (holds) holding--;
    }
  });

  task.interval = intervalMs;
  heldTasks.add(task);
  task.repeat();
}

function readState() {
  try {
    return stateOf();
  } catch {
    return null;
  }
}

function pname(...names) {
  for (const name of names) state.names.push(String(name));
}

function pval(index, value, ...display) {
  if (index < 0) {
    state.info[index] = [value, ...display];

    return;
  }

  state.values[index] = { value, display: display.join(" ") };
  showKnobValue(Number(index), value, state.values[index].display);
  noteFollow(Number(index), Number(value));

  // Our own writes echo back synchronously while busy is up.
  if (busy > 0 || Date.now() < echoesQuietUntil) return;
  // MIDI from Live (All Notes Off on start and stop) lands on the stand-ins.
  if (isStandIn(index)) return;
  if (slotOfIndex.has(Number(index))) {
    // Skipped by the poll's compare, even once the slot is unmapped.
    savedParams?.wrote.add(Number(index));
    if (isSlotWrite(Number(index), value)) {
      slotWriteAt = Date.now();
      slotWroteAt.set(Number(index), slotWriteAt);

      return;
    }

    windowChangeAt = Date.now();
    slotEditAt = Date.now();
    slotEdited = true;
    markEdited(true);

    return;
  }

  // Anything else is an edit in the plug-in's own window.
  notePick(Number(index));
  markEdited();
}

// Whether a change to a param a slot drives came from the slot. Always while
// Live plays (so a window edit to it during playback is saved only by the next
// real save), and for a moment after a stop, while speedlim can still send a
// held value. Live sends a slot's first values about 20 ms before it reports
// that playback started (is_playing reads 0 too): a value that matches the
// slot's dial came from it, and a ramp that has moved on is sorted out by
// saveState when more slot writes follow and Live does start. A stopped
// preset change can match a dial too, so that alone never makes playback.
const STOP_GRACE_MS = 1000;

// A slot's dial follows its param when something other than the dial moved it
// (the plug-in window, a preset load), so Live's lanes and Push don't show a
// stale value. The plug-in's state is saved too: a change can carry data no
// param shows. So such an edit is two undo steps, the state and the dials.
//
// Never act on an echo as it arrives: a dial reaches vst~ through its speedlim,
// so an echo can be of a value the dial has already left, and setting the dial
// back starts a ping-pong. Note the param, and once echoes have been quiet as
// long as an edit waits to be saved (editDelay), compare. A shorter wait adds
// undo steps: a drag with pauses would follow more often than it saves.
// param index -> its last echoed value since the last check. Once echoes are
// quiet, the last one is the param's value: no need to ask the plug-in again
// (about 0.7 ms a param, with its display text).
const pendingFollow = new Map();
const followTask = new Task(followSettled);
const followLog = []; // experimental: what the last checks did, for the debug op
let followChecks = 0;

function logFollow(why) {
  followLog.push(`${Date.now() % 100000} ${why}`);
  if (followLog.length > 60) followLog.shift();
}

function debugInfo() {
  return {
    playing,
    restoredAgoMs: Date.now() - restoredAt,
    slotsReady,
    slotOfIndexSize: slotOfIndex.size,
    paramIndexesSize: paramIndexes?.size ?? null,
    pending: pendingFollow.size,
    followChecks,
    busy,
    followLog,
  };
}

let checking = false; // the check's own reads echo too

function noteFollow(index, value) {
  if (checking || !slotOfIndex.has(index)) return;
  if (pendingFollow.size === 0) logFollow("echoes start");

  pendingFollow.set(index, value);
  followTask.cancel();
  // lag.late, not lateState(): this runs inside vst~'s output, and reading vst~
  // from there on every automation echo stopped a relaunched clip's envelope
  // from moving its param (Serum 2).
  followTask.schedule(editDelay(lag.late));
}

function followSettled() {
  // A write is waiting to read the state: a read now would stick an old one.
  if (holding > 0) {
    followTask.schedule(editDelay());

    return;
  }

  const echoes = new Map(pendingFollow);
  const indexes = [...echoes.keys()];

  pendingFollow.clear();
  followChecks++;
  try {
    checking = true;
    let changes;

    const compareStart = Date.now();

    try {
      changes = followChanges(echoes);
    } finally {
      checking = false;
    }

    if (changes.length === 0) return logFollow(`none of ${indexes.length}`);

    // The state is saved first, so a preset load is two undo steps: this
    // state write (Live keeps a Max write as its own step) and the dials.
    // Undoing the dials' step brings their values back; the state's step
    // brings the whole sound.
    saveState("follow");
    setDials(changes);
    logFollow(`setting ${changes.length} of ${indexes.length} (compare ${Date.now() - compareStart} ms)`);
  } catch (error) {
    logFollow(`error ${error?.message ?? error}`);
  }
}

// The remote script sets the dials in one undo step, about 2000 times faster
// than the Live API here (5-6 ms a param on Live's main thread, so a big preset
// load on a generated device froze Live for seconds). Falls back to the Live API
// when the remote script doesn't answer.
// The ports the remote script may be on: it takes the first free one.
const REMOTE_SCRIPT_PORTS = [3349, 3351, 3352, 3353, 3354, 3355, 3356, 3357, 3358];
// After a scan finds no script, use the Live API this long before scanning again.
const REMOTE_SCRIPT_RETRY_MS = 30000;
// How long one request may go unanswered. A round trip takes under 100 ms.
const REMOTE_SCRIPT_TIMEOUT_MS = 1000;
let remotePort = null; // the port the remote script last answered on
let remoteMissingAt = 0;

function setDials(changes) {
  const started = Date.now();

  askRemoteScript(
    "/generated-device/set-params",
    {
      values: changes.map(({ param, value }) => [param, value]),
      expect: changes.slice(0, 8).map(({ param, was }) => [param, was]),
      // Setting an automated dial overrides its automation.
      skip_automated: true,
    },
    ({ set, skipped }, port) =>
      logFollow(`set ${set} via remote script :${port} in ${Date.now() - started} ms, ${skipped} automated`),
    (why) => {
      setDialsByApi(changes);
      logFollow(`set ${changes.length} via Live API (${why})`);
    },
  );
}

// Sends `body`, with this device's path, to the remote script's `route`:
// onAnswer(result, port) on a 200, else onNone(why). Tries the port that
// answered last, then the rest. Another Live's script may hold a port and have
// a device at our path, so `body.expect` carries what some of our params hold
// now, and a script whose device doesn't match refuses.
function askRemoteScript(route, body, onAnswer, onNone) {
  if (remotePort == null && Date.now() - remoteMissingAt < REMOTE_SCRIPT_RETRY_MS) {
    return onNone("no remote script");
  }

  const others = REMOTE_SCRIPT_PORTS.filter((port) => port !== remotePort);
  const sent = JSON.stringify({
    device_path: lookUp("this_device", (api) => api.unquotedpath),
    ...body,
  });

  askPorts(route, sent, remotePort == null ? others : [remotePort, ...others], onAnswer, onNone);
}

function askPorts(route, sent, ports, onAnswer, onNone) {
  const [port, ...rest] = ports;

  if (port == null) {
    remotePort = null;
    remoteMissingAt = Date.now();
    return onNone("no remote script answered");
  }

  const xhr = new XMLHttpRequest();
  let done = false;
  // No answer at all: XMLHttpRequest itself is stuck (seen in a Live that had
  // been open a long time, until it was restarted), so skip the other ports.
  const giveUp = new Task(() => {
    heldTasks.delete(giveUp);
    if (done) return;

    done = true;
    logFollow(`:${port} no answer in ${REMOTE_SCRIPT_TIMEOUT_MS} ms`);
    askPorts(route, sent, [], onAnswer, onNone);
  });

  xhr.open("POST", `http://127.0.0.1:${port}${route}`);
  xhr.onreadystatechange = function () {
    if (xhr.readyState !== 4 || done) return;

    done = true;
    giveUp.cancel();
    heldTasks.delete(giveUp);
    if (xhr.status !== 200) {
      logFollow(`:${port} answered ${xhr.status} ${String(xhr.responseText).slice(0, 80)}`);

      return askPorts(route, sent, rest, onAnswer, onNone);
    }

    remotePort = port;
    onAnswer(JSON.parse(xhr.responseText), port);
  };
  xhr.send(sent);
  heldTasks.add(giveUp);
  giveUp.schedule(REMOTE_SCRIPT_TIMEOUT_MS);
}

// Through the Live API, not messages to the dials: Live gives each dial
// message its own undo step, but merges API changes into the open step.
function setDialsByApi(changes) {
  lookUp("live_set", (song) => song.call("begin_undo_step"));
  try {
    for (const { param, value } of changes) {
      lookUp(`this_device parameters ${param}`, (api) => {
        if (Number(api.get("automation_state")) === 0) api.set("value", value);
      });
    }
  } finally {
    lookUp("live_set", (song) => song.call("end_undo_step"));
  }
}

// The dials that differ from their param now.
function followChanges(echoes) {
  // Playing: automation moves the dials. Just stopped: a speedlim may still
  // send a held value. Restoring (load, duplicate, undo): the stored state can
  // be older than the dials, and Live restores the dials itself.
  if (playing || Date.now() - stoppedAt < STOP_GRACE_MS) return skip("playing");
  if (Date.now() - restoredAt < RESTORE_SETTLE_MS) return skip("restoring");
  // A retry may still replace what the plug-in holds, and nothing is saved
  // meanwhile. The dials are pushed once the check ends (pushBakedDials).
  if (restoreCheck != null) return skip("restore unconfirmed");

  const changes = [];

  for (const [index, value] of echoes) {
    const n = slotOfIndex.get(index);
    const dial = Number(this.patcher.getnamed(`slotdial${n}`)?.getvalueof());

    if (!isFinite(value) || Math.abs(dial - value) < 1e-4) continue;

    const param = paramIndexOf(dialName(n));

    if (param != null) changes.push({ param, value, was: dial });
  }

  return changes;
}

function skip(why) {
  logFollow(`skipped: ${why}`);

  return [];
}

function isSlotWrite(index, value) {
  if (playing || Date.now() - stoppedAt < STOP_GRACE_MS) return true;

  // The dial holds what a write just put there, so an echo of it matches. A
  // plug-in that shows the write late echoes it after the write's wait, and an
  // edit is saved, which is the only way such a state is saved. Not a slot write.
  const own = ownDialValue.get(index);

  if (
    own != null &&
    Date.now() - own.at < OWN_DIAL_MS &&
    Math.abs(own.value - Number(value)) < 1e-4
  ) {
    return false;
  }

  const dial = this.patcher.getnamed(`slotdial${slotOfIndex.get(index)}`);

  return Math.abs(Number(dial?.getvalueof()) - Number(value)) < 1e-4;
}

function handle(req) {
  switch (req.op) {
    case "info":
      return info();
    case "load":
      return load(req);
    case "params":
      return readParams(req);
    case "programs":
      return { loaded: presetPlugin(), programs: readPrograms() };
    case "preset_snapshot": {
      const loaded = presetPlugin();

      transferPreset(req);

      return { loaded, epoch: replaceCount };
    }
    case "set":
      return { params: setParams(req.params ?? []) };
    case "write":
      return { params: writeParams(req.params ?? [], req.blocked) };
    case "find":
      return findValues(req);
    case "lookup":
      return lookupName(req);
    case "raw":
      return raw(req.message ?? []);
    case "map":
      return mapSlot(req);
    case "unmap":
      return unmapSlot(req);
    case "slots":
      // Experimental: `slots` carries the debug info, so the tool needs no change.
      return BAKED ? { debug: debugInfo() } : listSlots();
    default:
      throw new Error(`unknown op: ${req.op}`);
  }
}

// How each format is loaded: the message `vst~` takes, and the start of the
// `currentplug` it then reads. VST3 and VST2 load by bundle name without the
// extension; AU loads by the AU's name without its vendor.
const FORMATS = {
  VST3: { message: "plug_vst3", prefix: "C74_VST3:/" },
  AU: { message: "plug_au", prefix: "C74_AU:/" },
  VST2: { message: "plug_vst", prefix: "C74_VST:/" },
};

// None of this fails loudly: a bad name leaves the old plug-in loaded or loads
// another format's (plug_au "Serum2" loads the VST3), and a bad subname keeps
// the bundle's first plug-in. So check what actually loaded.
// "sub" picks a plug-in inside a VST3 bundle that holds several; it is sent
// only then, because bundles without a moduleinfo.json can't be searched by
// subname, and only VST3 has it. "name" is the plug-in's name.
//
// What vst~ knows a VST3 or VST2 by depends on when Max last scanned: an older
// scan lists the file's name ("Serum2"), a newer one the plug-in's ("Serum 2"),
// and some plug-ins are in neither (not scanned, or in Live's custom VST
// folder). So try the file, then the name, then a plug-in sharing the file
// ("siblings") with the name as its subname, then the file's full "path".
// A load by path ignores subname, so a shared file gets one of its "ids" with
// the path instead.
function load({ format, file, path, sub, name, siblings, ids, synth }) {
  if (!file) throw new Error("load needs file");

  const kind = FORMATS[format ?? "VST3"];

  if (!kind) throw new Error(`unknown plug-in format: ${format}`);

  const label = String(name ?? sub ?? file);
  const picked = !!sub && kind === FORMATS.VST3;
  const tries = loadTries(kind, {
    file,
    path,
    sub: picked && sub,
    name,
    siblings,
    ids,
  });

  state.plugin = null;
  state.names = [];
  pathLoad = null;
  replaceStored();

  let result = null;
  let problem = null;
  let used = null;

  for (const attempt of tries) {
    used = attempt;
    ({ result, problem } = tryLoad(kind, attempt, label, !!synth));
    if (!problem) break;
  }

  if (problem) {
    outlet(0, "unplug");
    // An empty vst~ has nothing to store: with lastSaved null, no save
    // writes it over the stored state.
    lastSaved = null;
    state.names = [];
    state.info = {};
    showName(null);
    throw new Error(problem);
  }

  state.plugin = label;
  // Compare the new state with what's stored, not with the last one seen:
  // after an ignored restore that's the same plug-in's defaults, so a reload
  // of it would save nothing and leave the old state stored.
  lastSaved = null;
  nameDevice(label);
  saveName(label, {
    format: Object.keys(FORMATS).find((key) => FORMATS[key] === kind),
    file: used.token,
    path: kind !== FORMATS.AU && path ? String(path) : null,
    sub: used.sub,
    id: used.id,
  });
  showName(label);
  // A mapping stored before this load was for another plug-in, so there is
  // nothing left to wait for.
  slotsReady = true;
  slotCache = null;
  readSlots();

  return { ...result, plugin: state.plugin };
}

// Each try: the message and what it loads, the subname to send after it, and
// "token", what currentplug then reads after the prefix. A load by path reads
// as the bare file name ("Serum2.vst3"), which is "leaf". "changed": the
// subname must move vst~ off the plug-in the first message loaded. "id" goes
// with the path in place of the subname: `plug <path> <id>` reads back as
// "<leaf> <id>", and a wrong id loads nothing.
function loadTries(kind, { file, path, sub, name, siblings, ids }) {
  const message = kind.message;
  const token = String(file);
  const tries = [{ message, target: token, token, sub: sub ? String(sub) : null }];

  if (kind === FORMATS.AU) return tries;

  if (name && String(name) !== token) {
    tries.push({ message, target: String(name), token: String(name), sub: null });
  }
  for (const sibling of siblings ?? []) {
    tries.push({
      message,
      target: String(sibling),
      token: String(sibling),
      sub: String(name),
      changed: true,
    });
  }
  if (path) {
    const byPath = {
      message: "plug",
      target: String(path),
      token,
      sub: sub ? String(sub) : null,
      leaf: String(path).replace(/^.*\//, ""),
    };
    const picks = sub ? (ids ?? []) : [];

    for (const id of picks) tries.push({ ...byPath, id: Number(id) });
    if (picks.length === 0) tries.push(byPath);
  }

  return tries;
}

function tryLoad(kind, attempt, label, synth) {
  state.info = {};
  outlet(0, "unplug");

  if (attempt.id == null) outlet(0, attempt.message, attempt.target);
  else outlet(0, attempt.message, attempt.target, attempt.id);

  const before = attempt.changed ? info().loaded : null;

  if (attempt.sub && attempt.id == null) outlet(0, "subname", attempt.sub);

  const result = info();
  const want = { kind, attempt, label, before };

  return { result, problem: loadProblem(want, synth, result) };
}

// A good load reads "<prefix><token> <numeric id>" (the id can be missing right
// after a load). With a VST3 subname on a file loaded by its own name, the id
// is missing when subname found nothing. Without one, a bundle may read with
// or without the id.
function loadProblem({ kind, attempt, label, before }, synth, result) {
  const { token, leaf, sub } = attempt;
  const loaded = result.loaded;
  const prefix = `${kind.prefix}${token}`;
  const format = Object.keys(FORMATS).find((key) => FORMATS[key] === kind);
  const fail = (why) => `could not load "${label}": ${why}`;

  if (!loaded) return fail(`nothing loaded from "${token}"`);

  // A load by path reads as the bare file name, then the id it was sent with.
  const withId = attempt.id != null && loaded === `${leaf} ${attempt.id}`;
  const bare = leaf != null && (loaded === leaf || withId);

  if (!bare && !loaded.startsWith(prefix)) {
    return fail(`loaded ${loaded} instead of ${format} "${token}"`);
  }

  const rest = bare ? loaded.slice(leaf.length) : loaded.slice(prefix.length);

  if (rest !== "" && !/^ -?\d+$/.test(rest)) {
    return fail(`loaded ${loaded} instead of ${format} "${token}"`);
  }
  if (sub && (rest === "" || loaded === before)) {
    return fail(
      `the VST3 bundle "${token}" loaded its first plug-in (${loaded}) instead`,
    );
  }
  if (result.numParams == null) return fail("no parameters");
  if (result.isSynth !== synth) {
    const describe = (isSynth) =>
      isSynth ? "an instrument" : "an audio effect";

    return fail(
      `it loaded as ${describe(result.isSynth)}, not ${describe(synth)}`,
    );
  }

  return null;
}

function info() {
  for (const i of [-1, -2, -4, -7, -10]) outlet(0, "get", i);

  const num = (i) => (state.info[i] == null ? null : Number(state.info[i][0]));
  const loaded = loadedPlugin();
  // The stored plug-in's name when it didn't load (not installed here).
  const missing = loaded == null ? storedNameDict()?.get("name") : null;

  return {
    plugin: state.plugin ?? storedName() ?? loaded,
    loaded,
    ...(missing && { missing: String(missing) }),
    // Not loaded yet, which isn't "not installed": until adoptStored the Set's
    // restore, which loads it, may still be on its way.
    ...(missing && !adopted && { loading: true }),
    numParams: num(-4),
    numInputs: num(-1),
    numOutputs: num(-2),
    isSynth: num(-7) === 1,
    latency: num(-10),
  };
}

function presetPlugin() {
  const loaded = loadedPlugin();

  if (!loaded) throw new Error("no plug-in loaded");
  if (
    busy > 1 ||
    restoreCheck?.ran === false ||
    (!adopted && !restoreTried && storedState() != null)
  ) {
    throw new Error("the plug-in is still changing. Try again.");
  }

  return loaded;
}

function pgmname(...names) {
  // Keep unnamed slots: removing one shifts every program number after it.
  for (const name of names) state.programs.push(String(name ?? ""));
}

function readPrograms() {
  state.programs = [];
  outlet(0, "pgmnames");

  return state.programs;
}

function selectProgram({ index, expectedName }) {
  const programs = readPrograms();

  if (!Number.isInteger(index) || index < 1 || index > programs.length) {
    throw new Error("no such program in the active bank");
  }

  const name = programs[index - 1];

  if (!name.trim() || name !== expectedName) {
    throw new Error("the program name no longer matches the active bank");
  }

  const before = readState();
  const snapshot = snapshotOf(before);

  if (snapshot == null) throw new Error("could not read the plug-in state");
  outlet(0, index);

  return { stored: before, blob: snapshot.blob };
}

// The identity is vst~'s currentplug, never the editable device name.
function recallPreset(req) {
  const loaded = presetPlugin();

  if (
    loaded !== req.expectedLoaded ||
    (req.op === "preset_restore" && req.expectedEpoch !== replaceCount)
  ) {
    throw new Error("the loaded plug-in changed");
  }

  const seq = ++writeSeq;
  const replaced = replaceCount;
  const slotAt = slotWriteAt;
  const previous =
    req.op === "program" ? selectProgram(req) : transferPreset(req);
  let mayRetry = previous?.prepared != null;

  return (current, ready) => {
    // A fresh instance can drop its first restore. Never retry over an edit,
    // even if a later sample returned to the exact starting state.
    if (current !== previous?.before || edited || slotWriteAt !== slotAt) {
      mayRetry = false;
    }
    if (!ready) return;
    if (
      loadedPlugin() !== loaded ||
      seq !== writeSeq ||
      replaced !== replaceCount
    ) {
      return { changed: true, error: "another change interrupted preset recall" };
    }
    if (req.op === "program") {
      const after = snapshotOf(current);

      if (after == null || (previous.blob != null && !after.blob)) {
        return { changed: true, error: "could not verify the program change" };
      }
      if (holdsStored(current, previous)) {
        return {
          error: "plug-in state unchanged. The program may already be selected",
        };
      }

      return;
    }

    const blob = snapshotOf(current)?.blob;

    if (!validBlob(blob)) {
      return { changed: true, error: "could not verify the recalled preset" };
    }
    // A plug-in can rewrite the incoming state. An unchanged blob is the
    // one case where a different preset showed no effect.
    if (blob !== previous?.original) return;

    if (mayRetry && restorer != null) {
      mayRetry = false;
      // V8 owns the prepared snapshot until this call replies or times out.
      const dict = new Dict(req.transfer);

      try {
        if (dict.stringify() === previous.prepared) {
          restoreInto(dict.name);

          return { retried: true };
        }
      } finally {
        dict.freepeer();
      }
    }

    return { error: "the plug-in kept its previous state" };
  };
}

// JUCE prefixes the encoded state with its size in bytes.
function validBlob(blob) {
  if (typeof blob !== "string" || !/^[1-9]\d*\.[.A-Za-z0-9+]+$/.test(blob)) {
    return false;
  }

  const dot = blob.indexOf(".");

  return blob.length - dot - 1 === Math.ceil(Number(blob.slice(0, dot)) * 4 / 3);
}

function parsePresetState(json) {
  try {
    return JSON.parse(json);
  } catch {
    // JSON parser errors can quote part of the plug-in's private state.
    throw new Error("could not read the plug-in state");
  }
}

// V8 owns the named Dict until the reply. Take only the edited blob from
// it, keeping this instance's current snapshot metadata.
function transferPreset({ op, transfer }) {
  if (!transfer) throw new Error("missing preset transfer");

  const before = readState();
  const target = parsePresetState(before);
  const original = target?.snapshot?.blob;

  if (!validBlob(original)) throw new Error("no usable plug-in state");

  const dict = new Dict(transfer);

  try {
    if (op === "preset_snapshot") {
      dict.parse(JSON.stringify({ blob: original }));

      return;
    }

    const blob = parsePresetState(dict.stringify())?.blob;

    if (!validBlob(blob)) throw new Error("invalid preset state");

    target.snapshot.blob = blob;
    dict.parse(JSON.stringify(target));
    restoreInto(dict.name);

    return original === blob ? null : { before, original, prepared: dict.stringify() };
  } finally {
    dict.freepeer();
  }
}

// Debug: send vst~ any message; numeric atoms go as numbers.
function raw(message) {
  const atoms = message.map((a) => (a !== "" && !isNaN(a) ? Number(a) : a));

  // A plug-in load or swap replaces the stored state, as load() does.
  if (/^plug/.test(String(atoms[0]))) replaceStored();
  outlet(0, ...atoms);

  return { sent: atoms };
}

// Live compensates for the latency a device declares, and a patch declares
// it in its "latency" attribute. The hosted plug-in's latency can change any
// time (and the attribute resets on reload), so keep them in step.
const LATENCY_POLL_MS = 1000;
const latencyTask = new Task(syncLatency);

latencyTask.interval = LATENCY_POLL_MS;
latencyTask.repeat();

function syncLatency() {
  busy++;

  try {
    delete state.info[-10];
    outlet(0, "get", -10);

    const samples = Number(state.info[-10]?.[0] ?? 0);

    if (samples !== Number(this.patcher.getattr("latency"))) {
      this.patcher.setattr("latency", samples);
    }
  } finally {
    busy--;
  }
}

// A plug-in can rename or reorder its params at any time, so a request that
// takes names reads them again first, once.
function loadNames() {
  state.names = [];
  outlet(0, "params");
}

// Plug-ins repeat names across modules (two envelopes, each with "Attack"),
// and a name has to reach one param. A repeat gets " (2)", " (3)" in the
// plug-in's own order, skipping any name another param already has. Every
// name read or matched goes through here; state.names keeps the plug-in's
// own, for spotting stand-ins.
let named = { from: null, names: [] };

function paramNames() {
  if (named.from !== state.names || named.names.length !== state.names.length) {
    named = { from: state.names, names: uniqueNames(state.names) };
  }

  return named.names;
}

function uniqueNames(names) {
  const used = new Set(names);
  const seen = new Map();

  return names.map((name) => {
    let count = seen.get(name);

    if (count == null) {
      seen.set(name, 1);

      return name;
    }

    let candidate;

    do {
      count++;
      candidate = `${name} (${count})`;
    } while (used.has(candidate));

    seen.set(name, count);
    used.add(candidate);

    return candidate;
  });
}

// VST3 plug-ins expose a stand-in param per MIDI CC, pitch bend and
// aftertouch, usually per channel: one unbroken block of 132 or 2080 near the
// end. Vendors name them differently ("CC 1, CH 4", "MIDI CC 0|0", "CC107
// Chan 16", "MIDI CC"), and real params can say "Pitch Bend" too, so hide the
// longest run of MIDI-looking names, and only when it's that long.
const MIDI_NAME =
  /MIDI ?CC|^CC ?\d|Pitch ?Bend|Aftertouch|Channel ?Pressure|Chan(nel)? ?\d/i;
const MIN_STAND_IN_RUN = 128;

let standIn = null; // {count, range} for the names it was computed from

function isStandIn(index) {
  if (state.names.length === 0) loadNames();
  if (standIn?.count !== state.names.length) {
    standIn = { count: state.names.length, range: standInRange(state.names) };
  }

  return index - 1 >= standIn.range[0] && index - 1 < standIn.range[1];
}

function standInRange(names) {
  let best = [0, 0];

  for (let i = 0; i < names.length; ) {
    if (!MIDI_NAME.test(names[i])) {
      i++;
      continue;
    }

    let j = i;

    while (j < names.length && MIDI_NAME.test(names[j])) j++;
    if (j - i > best[1] - best[0]) best = [i, j];
    i = j;
  }

  return best[1] - best[0] >= MIN_STAND_IN_RUN ? best : [0, 0];
}

const DEFAULT_LIMIT = 100;

// `all` is a debug switch only ppal-plugin-host sends: it lists the stand-ins
// too. A search is always just a name filter.
function readParams({ names, search, all, offset = 0, limit = DEFAULT_LIMIT }) {
  loadNames();

  const wanted = names?.length ? new Set(names.map(String)) : null;
  const needle = search?.toLowerCase();
  const matches = [];

  const [hideFrom, hideTo] = standInRange(state.names);
  const isStandIn = (i) => i >= hideFrom && i < hideTo;

  paramNames().forEach((name, i) => {
    if (wanted ? wanted.has(name) : all === true || !isStandIn(i)) {
      if (!needle || name.toLowerCase().includes(needle)) matches.push(i + 1);
    }
  });

  const page = wanted ? matches : matches.slice(offset, offset + limit);

  return {
    total: matches.length,
    params: page.map((index) => readParam(index)),
  };
}

function readParam(index, name) {
  const read = getParam(index);

  return {
    index,
    name: name ?? paramNames()[index - 1],
    value: read.value,
    display: read.display,
  };
}

// Every param read goes through here. The plug-in answers through pval, so
// busy is up: the answer isn't an edit, and doesn't map an armed slot.
function getParam(index) {
  delete state.values[index];
  busy++;

  try {
    outlet(0, "get", index);
  } finally {
    busy--;
  }

  return state.values[index] ?? {};
}

// --- Saving the plug-in's state in the Set ---
// vst~'s getvalueof() returns the plug-in's current state as a dict (a
// C74Snapshot: plug-in id plus the plug-in's own state chunk). We copy it into
// vststate only when it changed, since each write is a Live undo step and Live
// saves whatever vststate holds. vst~ has parameter_enable and autosave off:
// with them on, every value sent to vst~ is its own undo step.
// Writes happen:
//   - at the end of each request (above)
//   - EDIT_DEBOUNCE_MS after the last edit in the plug-in's window
//   - when playback stops, if edits are still pending
//   - when the poll below sees the state changed (program changes, wavetables
//     and other edits that send no parameter change)
// Exception: a read request or the poll that finds the state changed only
// because slots wrote since the last save adopts it without writing, so
// automation adds no undo steps. The cost: a change meanwhile that moves only
// slots' params, or no param (a wavetable load), is saved only by the next
// real save.
// Nonzero while this script is talking to vst~, so its echoes aren't edits.
let busy = 0;
const EDIT_DEBOUNCE_MS = 300;
const POLL_MS = 2000;
let savedAt = 0; // when lastSaved was last written or adopted
let lastSaved = null; // the state string we last wrote or found stored
// The params of the state lastSaved names: {of: that state, values: index ->
// value, wrote: indexes slots changed since}. Slots' params can differ from
// values after a playback start carried it over. Unused once lastSaved names
// another state.
let savedParams = null;
let edited = false;
// The edit in debounce: when a window change to a param no slot drives, or a
// knob turn, last came (0: none), and whether a slot's param changed in the
// window too (slotEditAt says when).
let editAt = 0;
let slotEdited = false;
// Until adoptStored() runs, the Set's restore may not have: a quiet save then
// would write the plug-in's defaults over the stored state.
let adopted = false;
let adopting = false;
const editTask = new Task(flushEdit);
const initTask = new Task(adoptStored);
const pollTask = new Task(pollState);
let playing = false;
let transport = null;

pollTask.interval = POLL_MS;
pollTask.repeat();

// Once the Set has loaded: restore the stored state (if the listener below
// hasn't yet), then take what the plug-in reports as saved, so the first poll
// doesn't write it back. (The two strings can differ in key order even when the
// state is the same.)
// A fallback: a restore the plug-in is seen to hold adopts at once (see
// confirmRestore). This is for a wrapper with nothing stored or no plug-in.
// Scheduled by liveready(), ADOPT_MS after the device has loaded.
const ADOPT_MS = 1500;

function adoptStored() {
  adopting = true;
  initTask.cancel();
  watchStored();
  if (lastSaved == null && !restoreTried) restoreStored();
  // A failed read leaves it null: adoption must still end, or nothing is saved
  // for the rest of the session. (Nothing is known to make it fail: an empty
  // vst~ reads as a short state.)
  if (lastSaved == null && !storedReplaced && storedState() != null) {
    lastSaved = readState();
  }
  adopted = true;

  slotsReady = true;
  slotCache = null;
  // Don't push the dials into the plug-in here: a dial is synced only when
  // mapped, so its saved value can be older than the restored state.
  showName(pluginName());
  // Fill the knobs now: until then the panel shows the patch's blank defaults.
  if (BAKED) adoptBaked();
  else readSlots();
}

// Experimental: a fresh generated device loads its plug-in and sets every dial to its
// param; one restored from a Set pushes the dials it already has.
function adoptBaked() {
  const fresh = loadedPlugin() == null && storedNameDict() == null;

  if (!fresh) return pushBakedDials();

  load(BAKED.load);

  const map = readSlots();

  busy++;
  try {
    for (const n of Object.keys(map)) {
      const dial = Number(this.patcher.getnamed(`slotdial${n}`)?.getvalueof());
      const param = readParam(map[n].index).value;

      // Each set is an undo step, so the device bakes in the plug-in's
      // defaults and a fresh one should need none.
      if (Math.abs(dial - param) >= 1e-4) setDial(n, param);
    }
  } finally {
    busy--;
  }
}

// Experimental: a restored generated device pushes its dials into the plug-in: Live
// saved them, and the plug-in's stored state can be older (see noteFollow).
// Only once the plug-in has loaded and no restore is still being checked: a
// retry would undo the push, and the push would read as an ignored restore.
// Runs at adoption and each time a restore check ends.
const bakedPushTask = new Task(pushBakedDials);

function pushBakedDials() {
  if (!BAKED || !adopted || restoreCheck != null || loadedPlugin() == null) {
    return;
  }

  const map = readSlots();
  let pushed = 0;

  busy++;
  try {
    for (const n of Object.keys(map)) {
      const dial = Number(this.patcher.getnamed(`slotdial${n}`)?.getvalueof());
      const param = Number(readParam(map[n].index).value);

      if (!isFinite(dial) || Math.abs(dial - param) < 1e-4) continue;
      outlet(0, Number(map[n].index), dial);
      slotWroteAt.set(Number(map[n].index), Date.now());
      pushed++;
    }
  } finally {
    busy--;
  }
  // Slots wrote: the next poll takes the change as saved, not as an edit.
  if (pushed > 0) slotWriteAt = Date.now();
  logFollow(`pushed ${pushed} dials`);
}

function stateOf() {
  return this.patcher.getnamed("vst").getvalueof().stringify();
}

// Live cuts a restored string at Max's symbol limit (~32 KB), and most plug-in
// states are bigger: they came back cut, and the plug-in reset to its defaults.
// So vststate keeps the snapshot's blob in parts, and this script restores it
// (vststate has no cord to vst~, which can't read the parts).
// Live restores vststate at load, on a duplicate, and on undo or redo.
let storedListener = null;
let nameListener = null;
let plugListener = null;
const RESTORE_SETTLE_MS = 3000;
let restoredAt = 0;

function loadbang() {
  makeRestorer();
  watchStored();
}

// On Windows vst~ doesn't bring the plug-in back from the stored state after
// a Set reload, and nowhere can it bring back one loaded by path. So when a
// restore leaves nothing loaded, load what vstname says and restore again.
// Never before the restore has had its chance. At a Set open on macOS this
// runs too: vst~ is still empty when the restore lands (Live 12.4.16).
// Once per stored state: if the restore after it unloads the plug-in again,
// loading it once more would only repeat that, several times a second.
let restoreTried = false;
let storedReplaced = false; // a load replaced the Set's stored state
let replugged = false;
// The plug-in replugStored() loaded by path, which reads under its bundle's name
// and not always the "file" its name and slots were saved with: {read: what
// currentplug read, file, picked: by id, same: it is the plug-in saved}.
let pathLoad = null;
const restoreSoon = new Task(() => restoreStored());

// A plug-in load replaces the stored state on purpose, even one that failed: a
// pending restore check would restore the old plug-in over it.
function replaceStored() {
  replaceCount++;
  restoreCheck = null;
  restoreFailed = false;
  restoreCheckTask.cancel();
  restoreSoon.cancel();
  // Nor may the Set's first restore, if it hasn't run yet, and adoptStored
  // mustn't take the new plug-in's state as saved before the load saves it.
  restoreTried = true;
  storedReplaced = true;
}

const replugCheck = new Task(() => {
  if (!restoreTried || replugged || !replugStored()) return;

  replugged = true;
  // A tick later: a state restored in the tick the plug-in loads is lost.
  restoreSoon.schedule(0);
});

// Returns whether it loaded one.
function replugStored() {
  if (loadedPlugin() != null) return false;

  const stored = storedNameDict();
  const kind = FORMATS[stored?.get("format")];
  const send = (message, target) => {
    outlet(0, message, String(target));
    if (stored.get("sub")) outlet(0, "subname", String(stored.get("sub")));
  };

  // A Set saved before the format was stored has none: leave it alone.
  if (!kind) return false;

  pathLoad = null;
  slotCache = null; // read with nothing loaded, so it holds no slots
  send(kind.message, stored.get("file"));
  if (loadedPlugin() == null && stored.get("path")) {
    // A bare path loads a shared file's first plug-in, so pick by id. A load by
    // name stored no id, but the state has it (0 says nothing). If the id loads
    // nothing, try the bare path.
    const id = stored.get("id") ?? (storedId() || null);

    if (id != null) outlet(0, "plug", String(stored.get("path")), Number(id));
    const picked = loadedPlugin() != null;

    if (!picked) send("plug", stored.get("path"));
    pathLoad = {
      read: loadedPlugin(),
      file: String(stored.get("file")),
      picked,
      // A bare path loads a shared file's first plug-in, maybe not the one saved.
      same: picked || (!stored.get("sub") && !loadedAnother()),
    };
  }

  return loadedPlugin() != null;
}

// Whether the stored state is known to be for another plug-in than the one
// loaded. Some plug-ins report id 0, which says nothing.
function loadedAnother() {
  const now = snapshotOf(readState())?.pluginsaveduniqueid;
  const saved = storedId();

  return !!now && !!saved && now !== saved;
}

// pathLoad, while the plug-in it loaded is still the one loaded.
function currentPathLoad() {
  return pathLoad?.read != null && pathLoad.read === loadedPlugin() ? pathLoad : null;
}

function storedId() {
  return snapshotOf(storedState())?.pluginsaveduniqueid;
}

function watchStored() {
  if (storedListener) return;

  const stored = this.patcher.getnamed("vststate");

  // An arrow, so `this` stays the script (it reaches the patcher).
  storedListener = new MaxobjListener(stored, () => onStoredChange());
  // vstname may be restored after the state.
  nameListener = new MaxobjListener(this.patcher.getnamed("vstname"), () =>
    replugCheck.schedule(0),
  );
  // vst~ has no "plug-in loaded" message, but its currentplug attribute
  // changes when one loads, and that calls a listener.
  plugListener = new MaxobjListener(
    this.patcher.getnamed("vst"),
    "currentplug",
    () => onPlugChange(),
  );
}

// A plug-in that loads after the check gave up, when no restore reached a
// plug-in while it ran, is restored then and checked anew. (Not seen in Live:
// at a Set open replugCheck loads the plug-in at once.) "due" then "done": once per stored state, so a restore that
// swaps plug-ins can't loop, and a plug-in that ignored its restore (Nexus 5)
// isn't restored again when it reloads.
let lateRestore = null;
const lateRestoreTask = new Task(() => {
  if (!restoreFailed || storedReplaced || loadedPlugin() == null) return;
  // A request is talking to the plug-in: restoring now would undo its write.
  if (busy > 0) {
    lateRestoreTask.schedule(RESTORE_SAMPLE_MS);

    return;
  }

  // Restoring would undo an edit made in the plug-in's window meanwhile.
  if (edited) return;

  // It may have loaded holding its state.
  noteStoredHeld(readState());
  if (!restoreFailed) return;

  post("ppal-plugin-host: the plug-in loaded late; restoring its saved state\n");
  restoreStored();
});

// A plug-in loaded while a restore is unconfirmed: restore now, not at the
// next retry. Once per check: a restore that makes vst~ swap plug-ins would
// otherwise repeat, several times a second.
function onPlugChange() {
  if (loadedPlugin() == null) return;
  // The name row can have been set before the plug-in loaded.
  showName(pluginName());
  if (lateRestore === "due" && restoreFailed && !storedReplaced) {
    lateRestore = "done";
    // A tick later, as below.
    lateRestoreTask.schedule(0);
  }
  if (restoreCheck == null || restoreCheck.replugged) return;

  restoreCheck.replugged = true;
  // A tick later: a state restored in the tick the plug-in loads is lost.
  restoreSoon.schedule(0);
}

function onStoredChange() {
  const stored = storedState();

  // Live put a state in vststate (load, duplicate, undo, redo): a check or
  // failed restore of the state that was there no longer counts.
  restoreFailed = false;
  if (restoreCheck != null && restoreCheck.stored !== stored) {
    restoreCheck = null;
    restoreCheckTask.cancel();
  }
  // Our own write: the plug-in already has it. Not "equals lastSaved": after
  // an undo the plug-in can hold B while lastSaved is still A, and a redo of A
  // then went unrestored, so the next edit wrote B over A.
  const own = ownWrite;

  ownWrite = null;
  if (own != null && stored === own) return;

  replaceCount++;

  // lastSaved names the state Live just replaced: compare the next save with
  // the stored one instead, or a request that brings that state back isn't
  // saved. Not when vststate is now empty (an undo of the first save): with
  // nothing stored to compare with, the poll would write the state back.
  if (stored != null) lastSaved = null;
  replugged = false;
  lateRestore = null;
  restoreStored(stored);
}

function restoreStored(stored = storedState()) {
  if (stored == null) return;

  const wanted = forLoaded(stored);

  // The plug-in holds it already: the restore has had its chance.
  // (And it's saved: a window edit made before adoptStored is then saved
  // as a change, not adopted.)
  if (wanted === readState()) {
    restoreTried = true;
    confirmRestore(wanted);
    // No restore ran, so nothing rewrites it: saved even before adoptStored.
    lastSaved = wanted;

    return;
  }

  // From now on, even while the restore waits for a restorer: a save in that
  // tick would write over the state Live just put in vststate.
  expectRestore(stored);

  // Used up this tick: come back when the next one is made.
  if (restorer == null) {
    restoreSoon.schedule(0);

    return;
  }

  const dict = new Dict();

  dict.parse(wanted);
  const before = loadedPlugin() == null ? null : readState();
  const shown = loadedPlugin() == null ? null : paramValues();

  // Up, so the plug-in's echoes of the restore don't count as edits: saving
  // them would add an undo step and drop the redo.
  busy++;
  if (BAKED) logFollow("state restored");
  replaceCount++;
  try {
    restoreInto(dict.name);
    // Not into an empty vst~: replugCheck loads the plug-in and restores again.
    if (restoreCheck != null && loadedPlugin() != null) {
      restoreCheck.ran = true;
      restoreCheck.before = before;
      restoreCheck.shown = shown;
    }
    // Most plug-ins take the state in the call. Check now, before slots, an
    // edit or Vital's own rewrite can change it.
    const held = readState();

    if (restoreCheck != null && holdsStored(held, restoreCheck)) {
      confirmRestore(held);
      watchRevert(held, shown);
    }
  } finally {
    busy--;
    restoredAt = Date.now();
    restoreTried = true;
    replugCheck.schedule(0);
  }
}

// A plug-in can take a restore and then drop it: Atoms goes back to its
// preset's values within 20 ms, under vst~ only. So when a restore lands in
// the call, note every param in that tick, and REVERT_CHECK_MS later set back
// the ones that moved. The values it sets back differ a little from the stored
// state's text, so the plug-in's state then reads as an edit and is saved.
// Two gates keep it off a plug-in that holds its restore:
// - The params moved in the call. If they follow the restore a moment later
//   instead, the values noted are the ones it is about to replace.
// - The state changed since. Unchanged, nothing was dropped.
// A param whose slot wrote since the note is left alone: automation or a
// dial moved it, and setting it back fights the slot.
const REVERT_CHECK_MS = 100;
let revert = null; // {held, values, seq, at}
const revertTask = new Task(undoRevert);

// before: every param's value just before the restore, or null with no plug-in.
function watchRevert(held, before) {
  revertTask.cancel();
  revert = null;
  if (before == null) return;

  const values = paramValues();

  if (![...values].some(([index, value]) => before.get(index) !== value)) return;

  revert = { held, values, seq: writeSeq, at: Date.now() };
  revertTask.schedule(REVERT_CHECK_MS);
}

function paramValue(index) {
  return getParam(index).value;
}

// index -> value for every param but the MIDI stand-ins.
function paramValues() {
  if (state.names.length === 0) loadNames();

  const values = new Map();

  for (let index = 1; index <= state.names.length; index++) {
    if (isStandIn(index)) continue;

    const value = paramValue(index);

    if (value != null) values.set(index, value);
  }

  return values;
}

function undoRevert() {
  const noted = revert;

  revert = null;
  if (noted == null || loadedPlugin() == null) return;
  // A request wrote since: its values are newer than the restore's.
  if (busy > 0 || holding > 0 || writeSeq !== noted.seq) return;
  if (readState() === noted.held) return;

  let count = 0;

  busy++;
  try {
    for (const [index, value] of noted.values) {
      if ((slotWroteAt.get(index) ?? 0) >= noted.at) continue;
      if (paramValue(index) === value) continue;
      outlet(0, index, value);
      count++;
    }
  } finally {
    busy--;
  }

  if (count > 0) {
    post(
      `ppal-plugin-host: ${pluginName() ?? "the plug-in"} dropped its restored ` +
        `state, so ${count} param(s) were set back\n`,
    );
  }
}

// A plug-in can ignore a restore (too early in a Set load, or it just does)
// and keep its defaults. The next save would then write those defaults over
// the stored state for good. So for RESTORE_SETTLE_MS after a restore, check
// that the plug-in's blob reaches the stored one; if it never does, restore
// again (RESTORE_TRIES in all), then keep the stored state: no automatic save
// writes over it until the plug-in is seen holding it after all, Live restores
// again (reopen, duplicate, undo, redo), a plug-in is loaded, or an edit is
// saved (see isEdit).
// Two tests that look right and aren't:
// - "the blob moved off its defaults": the plug-in's echo of the restore or a
//   settle-window edit moves it too, so an ignored restore would pass.
// - "pluginsaveduniqueid matches": it names the plug-in, not its state, so the
//   defaults match too (and the same id after an edit blocked every save).
// The blob is sampled from 50 ms, doubling, not read once: Vital rewrites its
// blob about a second after a restore, so it matches only early.
// Each try waits twice as long as the last (3, 6, then 12 s), for a big Set
// that keeps Live busy while it loads, and samples at least 3 times however
// late its Tasks run.
const RESTORE_TRIES = 3;
// A plug-in can ignore a restore made just after it loads (Pianoteq 9, one
// load in two), and its state then reads as it did before the restore. That
// is retried sooner and apart from RESTORE_TRIES: after 250, 500 and 1000 ms.
// While Live plays and slots write, the state moves anyway: then the params
// tell (see ignoredUnderSlots).
const RESTORE_FAST_TRIES = 3;
const RESTORE_FAST_MS = 250;
const RESTORE_SAMPLE_MS = 50;
const RESTORE_MIN_SAMPLES = 3;
const RESTORE_PENDING =
  "not saved: the plug-in hasn't taken its saved state yet, so that state is " +
  "kept. Try again in a few seconds.";
// {stored, blob, tries, ran, started, wait, samples, touched, seenAt}: a
// restore not confirmed yet. ran: the restore reached a loaded plug-in (it can
// wait a tick for a restorer or for replugCheck). touched: a window edit that
// wasn't saved, or a change a poll saw RESTORE_SETTLE_MS or more after the
// restore, changed the plug-in meanwhile, so a retry would undo it. seenAt:
// when lastSaved last took what the plug-in holds. before, shown: its state
// and params just before the try. slow: this try waits the whole settle window.
let restoreCheck = null;
let restoreFailed = false;
let ownWrite = null; // the state this script last wrote to vststate
const restoreCheckTask = new Task(checkRestore);

function expectRestore(stored) {
  // A retry keeps its check.
  if (restoreCheck?.stored !== stored) {
    restoreCheck = {
      stored,
      blob: snapshotOf(stored)?.blob ?? null,
      tries: 1,
      fast: 0,
      before: null,
      shown: null,
      ran: false,
      touched: false,
      seenAt: 0,
    };
  }

  restoreFailed = false;
  // A late restore still due was for that failure, so it goes too. This is the
  // only way back to a failed restore, so no other site that clears the
  // failure needs to.
  if (lateRestore === "due") lateRestore = null;
  sampleRestore(restoreCheck);
}

function sampleRestore(check) {
  check.started = Date.now();
  check.wait = RESTORE_SAMPLE_MS;
  check.samples = 0;
  check.slow = false;
  restoreCheckTask.cancel();
  restoreCheckTask.schedule(RESTORE_SAMPLE_MS);
}

function checkRestore() {
  const check = restoreCheck;

  if (check == null) return;

  // A read now would stick a late plug-in's old state.
  if (holding > 0) {
    restoreCheckTask.schedule(RESTORE_SAMPLE_MS);

    return;
  }

  const now = readState();

  if (holdsStored(now, check)) {
    confirmRestore(now);

    return;
  }

  // Unchanged since before the restore: the plug-in ignored it. While Live
  // plays and slots wrote since, the state says nothing (a late plug-in can
  // read unchanged with its params moved): the params read at the decision
  // tell. Until then it runs on the fast span, so it decides at 250 ms, not
  // 3 s. Only while playing: a stopped slot write is a dial turn, and a retry
  // would set its param back while the dial still shows the new value.
  const fast = check.fast < RESTORE_FAST_TRIES && check.before != null;
  const underSlots =
    fast &&
    playing &&
    !check.slow &&
    slotWriteAt >= check.started &&
    check.shown?.size > 0;
  const ignored = fast && (now === check.before || underSlots);
  const span = ignored
    ? RESTORE_FAST_MS * 2 ** check.fast
    : RESTORE_SETTLE_MS * 2 ** (check.tries - 1);
  const left = span - (Date.now() - check.started);

  check.samples++;
  if (left > 0 || check.samples < RESTORE_MIN_SAMPLES) {
    check.wait = Math.max(RESTORE_SAMPLE_MS, Math.min(check.wait * 2, left));
    restoreCheckTask.schedule(check.wait);

    return;
  }

  // A request is talking to the plug-in: restoring now would undo its write.
  if (busy > 0) {
    restoreCheckTask.schedule(RESTORE_SAMPLE_MS);

    return;
  }

  // The params say it was taken, or an edit blocks a retry anyway: wait the
  // settle window as before, with no second read.
  if (underSlots && (check.touched || edited || !ignoredUnderSlots(check))) {
    check.slow = true;
    restoreCheckTask.schedule(RESTORE_SAMPLE_MS);

    return;
  }

  // Restoring again would undo an edit made in the plug-in's window meanwhile,
  // even one still in its debounce, or what slots wrote (unless the params
  // show they moved only their own). (A request's change ends the check.)
  const touched =
    check.touched || edited || (!underSlots && slotWriteAt > check.started);

  if ((ignored || check.tries < RESTORE_TRIES) && !touched) {
    post(
      `ppal-plugin-host: restore ignored, retrying (${restoreSummary(check.stored, now)})\n`,
    );
    if (ignored) check.fast++;
    else check.tries++;
    // Here too, in case the retry finds nothing to restore.
    sampleRestore(check);
    restoreStored();

    return;
  }

  restoreCheck = null;
  restoreFailed = true;
  if (BAKED) bakedPushTask.schedule(0);
  if (!check.ran) lateRestore ??= "due";
  // What the plug-in holds, so a late restore shows as a change. Not with an
  // edit in its debounce: the flush would find nothing changed and drop it.
  if (now != null && !edited) lastSaved = now;
  const what =
    loadedPlugin() == null
      ? "the plug-in isn't loaded, so it can't take its saved state"
      : `${pluginName() ?? "the plug-in"} may have ignored its saved state`;

  post(
    `ppal-plugin-host: ${what} (${restoreSummary(check.stored, now)}). ` +
      "Keeping it until the next edit, which is saved over it.\n",
  );
}

// Whether a restore was ignored while slots wrote: no param moved since the
// try but ones a slot wrote since. One read of every param, up to ~14 ms (282
// params). A plug-in that takes restores late, with one that moves no other
// param (an undo of a write to an automated param), looks ignored too: up to
// RESTORE_FAST_TRIES needless restores, then the check ends as before. (One
// that takes restores in the call is confirmed there.)
function ignoredUnderSlots(check) {
  if (loadedPlugin() == null) return false;

  const values = readSavedParams();

  return ![...values].some(
    ([index, value]) =>
      check.shown.has(index) &&
      check.shown.get(index) !== value &&
      (slotWroteAt.get(index) ?? 0) < check.started,
  );
}

// Confirm a pending restore, or clear a failed one, when the plug-in holds
// the stored state.
function noteStoredHeld(json) {
  if (restoreCheck != null && holdsStored(json, restoreCheck)) {
    confirmRestore(json);
  }
  if (restoreFailed && holdsStoredState(json, storedState())) {
    restoreFailed = false;
    lastSaved = json;
  }
}

// The plug-in holds its stored state, so the restore took and what it holds
// is saved. Left as it was, lastSaved could name a state polled meanwhile, and
// a change back to that one would answer success unsaved.
// Not before adoptStored: some plug-ins (Avenger) rewrite their state a moment
// after a restore, and adoptStored must take that as saved, or the first poll
// writes it (an undo step on every Set load).
function confirmRestore(held) {
  restoreCheck = null;
  restoreCheckTask.cancel();
  restoreSoon.cancel();
  if (adopted) {
    lastSaved = held;
  } else if (!adopting) {
    // The Set's restore has landed, so there is nothing left to wait for. A
    // tick later: this can run inside the restore.
    initTask.schedule(0);
  }
  // A tick later too: the plug-in is still taking the restore.
  if (BAKED) bakedPushTask.schedule(0);
}

function holdsStoredState(json, stored) {
  return (
    stored != null && holdsStored(json, { stored, blob: snapshotOf(stored)?.blob })
  );
}

// Whether a state is the stored one, whatever its key order. A VST2 without
// a chunk has no blob, only its param values: compare the whole snapshot.
function holdsStored(json, { stored, blob }) {
  if (json == null) return false;
  if (json === stored) return true;

  const now = snapshotOf(json);

  if (blob != null) return now?.blob === blob;

  const want = snapshotOf(stored);

  return now != null && want != null && unnamed(now) === unnamed(want);
}

// Not pluginname: forLoaded() restores a state under the name vst~ has for
// the plug-in now, which can differ from the stored one.
function unnamed(snapshot) {
  return canonical({ ...snapshot, pluginname: null });
}

function canonical(value) {
  if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
  if (value == null || typeof value !== "object") return JSON.stringify(value);

  const keys = Object.keys(value).sort();
  const entries = keys.map((key) => `${JSON.stringify(key)}:${canonical(value[key])}`);

  return `{${entries.join(",")}}`;
}

function snapshotOf(json) {
  try {
    return JSON.parse(json).snapshot ?? null;
  } catch {
    return null;
  }
}

function restoreSummary(stored, current) {
  const describe = (json) => {
    const snapshot = json == null ? null : snapshotOf(json);

    return `id ${snapshot?.pluginsaveduniqueid}, ${snapshot?.blob?.length} chars`;
  };

  return `stored ${describe(stored)}; plug-in ${describe(current)}`;
}

// vst~ loads the plug-in a state names before it takes the state, and when it
// can't, it unloads the one it has. It can't when the plug-in was loaded by
// path, or when Max's record of it has changed since the save (Max rewrites
// them when Live's custom VST3 folder is on). So a state for the plug-in that
// is loaded is given the names vst~ has for it now.
function forLoaded(stored) {
  const current = loadedPlugin() == null ? null : readState();

  if (current == null) return stored;

  const now = JSON.parse(current);
  const wanted = JSON.parse(stored);
  const idNow = now.snapshot?.pluginsaveduniqueid;

  // Not the same plug-in: the bare path of a shared file loads its first.
  if (idNow == null || idNow !== wanted.snapshot?.pluginsaveduniqueid) {
    return stored;
  }

  wanted.origin = now.origin;
  wanted.snapshot.pluginname = now.snapshot.pluginname;

  const dict = new Dict();

  dict.parse(JSON.stringify(wanted));

  return dict.stringify();
}

// vst~ only takes a state from a pattr bound to it, and a pattr left bound
// re-reads the whole state on every param change, glitching the audio while
// automation moves. So a spare pattr is bound for one restore, then removed.
// A new pattr can't restore in the tick it's made, so the next is made ahead.
// (Unbinding with "bindto" and an empty name crashed Live.)
let restorer = null;
const restorerTask = new Task(makeRestorer);

function makeRestorer() {
  restorer ??= this.patcher.newdefault(0, 0, "pattr", "vstrestore");
}

function restoreInto(dictName) {
  if (restorer == null) throw new Error("plug-in restore not ready");

  const used = restorer;

  restorer = null;
  try {
    used.message("bindto", "vst");
    used.message("dictionary", dictName);
  } finally {
    this.patcher.remove(used);
    restorerTask.schedule(0);
  }
}

// The stored snapshot, rebuilt to what vst~ reports.
function storedState() {
  const stored = this.patcher.getnamed("vststate").getvalueof();

  // Nothing stored yet: pattr answers with a number, not a dict.
  if (stored == null || typeof stored.stringify !== "function") return null;

  const json = stored.stringify();

  // Saved before the blob was split: use it as it is.
  if (!json.includes('"blobparts"')) return json;

  const value = JSON.parse(json);
  const { blobparts, ...rest } = value.snapshot;
  const dict = new Dict();

  // A one-part list comes back as a plain string. The blob is the snapshot's
  // last key, so putting it back last keeps the string equal to vst~'s.
  value.snapshot = { ...rest, blob: [].concat(blobparts).join("") };
  dict.parse(JSON.stringify(value));

  return dict.stringify();
}

// The snapshot with its blob split into parts that survive Live's restore.
function storedForm(json) {
  const value = JSON.parse(json);
  const blob = value.snapshot?.blob;

  if (typeof blob !== "string") return json;

  const { blob: _blob, ...rest } = value.snapshot;
  const blobparts = [];

  for (let start = 0; start < blob.length; start += CHUNK_SIZE) {
    blobparts.push(blob.slice(start, start + CHUNK_SIZE));
  }

  value.snapshot = { ...rest, blobparts };

  return JSON.stringify(value);
}

// Copy the plug-in's state into the blob if it changed. Returns an error
// message or null; never throws. However it ends (saved, adopted, nothing to
// save, or failed) the pending edit is cleared, so polling resumes: after a
// failure the next poll retries.
function saveState(why, changed = false) {
  const previous = lastSaved;
  // Read at most once a call: a big plug-in's state is megabytes to rebuild.
  let stored;
  const storedOnce = () => (stored === undefined ? (stored = storedState()) : stored);

  try {
    // A wrapper with no plug-in has nothing to store; don't write an empty one.
    if (lastSaved == null && !loadedPlugin()) return settled();
    if (!adopted && (why === "poll" || why === "edit")) return settled();

    // A request before the Set's restore has run (Live can restore vststate
    // before the listener is up) would write the plug-in's defaults over it.
    if (!adopted && !restoreTried && storedOnce() != null) {
      settled();

      return RESTORE_PENDING;
    }

    const current = stateOf();

    // A plug-in that ignored its restore took it after all. Taking it changes
    // what the plug-in holds, so an unchanged state skips the stored one,
    // which can be megabytes to parse every poll. Before lastSaved is filled
    // from the stored state below, which would hide that it was taken.
    if (
      restoreFailed &&
      current !== lastSaved &&
      holdsStoredState(current, storedOnce())
    ) {
      restoreFailed = false;
      lastSaved = current;
    }
    if (lastSaved == null) lastSaved = storedOnce();
    // Before the early return below, or a save that finds nothing changed
    // leaves a restore the plug-in took late unconfirmed.
    if (restoreCheck != null && holdsStored(current, restoreCheck)) {
      confirmRestore(current);
    }
    // A request that sent a change saves even with nothing changed since
    // lastSaved: after an undo emptied vststate (nothing holds the state), and
    // while the stored state is kept (a poll can have taken it as seen
    // without saving it).
    const kept =
      changed &&
      (storedOnce() == null || restoreCheck != null || restoreFailed);
    // Playback started, and the debounce holds nothing but slots' params: take
    // it as saved. A change to a param no slot drives is an edit, so a plug-in
    // that moves linked params as automation starts adds an undo step per
    // start (none probed did).
    const playbackStart =
      slotEditStartedPlayback() &&
      editAt === 0 &&
      ((why === "edit" && playing) || why === "stop");
    // Before the early return: a plug-in can report a window edit's param
    // change before its state shows it, and the poll that then sees it must
    // be free to save it. An edit that ends the check saves even a state a
    // poll took as seen.
    const ended =
      !playbackStart && isEdit(why, changed) && endUnconfirmedRestore();

    if (current === lastSaved && !kept && !ended) {
      // Saved as of now: slot writes before this no longer explain a change.
      savedAt = Date.now();
      if (restoreCheck != null) restoreCheck.seenAt = savedAt;
      if (why === "poll") keepSavedParams(current);

      return settled();
    }

    const settling = Date.now() - restoredAt < RESTORE_SETTLE_MS;
    // Don't write over a stored state the plug-in hasn't taken (see
    // expectRestore). A quiet change is taken as saved, like the settle window
    // below.
    if (restoreCheck != null) {
      // A window edit still in its debounce counts too: settled() drops it.
      if (
        why === "edit" ||
        why === "stop" ||
        edited ||
        (why === "poll" && pollTouches(restoreCheck))
      ) {
        restoreCheck.touched = true;
      }
      if (why === "poll" || why === "edit") {
        lastSaved = current;
        restoreCheck.seenAt = Date.now();
      }
      settled();

      return changed ? RESTORE_PENDING : null;
    }

    // Slots wrote since the last save and no param they don't drive moved, or
    // a restore is settling (Vital changes its state on its own about a second
    // after one; Cassette echoes late and reports its old state for a while):
    // take the new state as saved without writing it, so neither adds an undo
    // step (which would also drop a redo) or overwrites the restored state.
    // (A change that moves no param, like a wavetable load, is missed too.)
    const quiet = why === "poll" || why === "edit";
    const afterSlots = why === "poll" && slotWriteAt > savedAt && !settling;

    // While Live plays, leave the change for the first poll after the stop to
    // compare: a read per poll would add up over long automation.
    if (afterSlots && playing) return settled();

    // The compare's read: every param, up to ~14 ms (Diva's 282). Not after a
    // failed restore, which never writes.
    const params =
      afterSlots && !restoreFailed && savedParams?.of === lastSaved
        ? readSavedParams()
        : null;

    if (
      playbackStart ||
      (quiet && settling) ||
      (afterSlots && !unslottedMoved(params))
    ) {
      // Only slots' params changed at a start: the baseline holds for the rest.
      if (playbackStart && savedParams?.of === lastSaved) {
        savedParams.of = current;
      }
      lastSaved = current;
      savedAt = Date.now();
      if (params != null) savedParams = paramsOf(current, params);
      if (BAKED) {
        logFollow(`state adopted (${why}${playbackStart ? " playbackStart" : ""}${settling ? " settling" : ""})`);
      }

      return settled();
    }

    // Live restored an older or newer stored state (undo, redo): the blob
    // already holds it, and writing again would drop the redo.
    if (current === storedOnce() || holdsStoredState(current, storedOnce())) {
      lastSaved = current;
      if (params != null) savedParams = paramsOf(current, params);

      return settled();
    }
    if (restoreFailed) {
      // Taken as seen, so the poll doesn't compare it again every 2 s.
      lastSaved = current;
      if (BAKED) logFollow(`state matches stored (${why})`);

      return settled();
    }

    const dict = new Dict();

    dict.parse(storedForm(current));
    lastSaved = current;
    ownWrite = current;
    // What's stored is ours now: no first restore to wait for.
    restoreTried = true;
    this.patcher.getnamed("vststate").message("dictionary", dict.name);
    savedAt = Date.now();
    if (params != null) savedParams = paramsOf(current, params);
    if (BAKED) logFollow(`state saved (${why})`);

    return settled();
  } catch (error) {
    // Forget the failed state so the next poll sees it as changed and retries.
    lastSaved = previous;
    settled();
    post(`ppal-plugin-host: could not save state: ${error}\n`);

    return `could not save the plug-in state: ${error?.message ?? error}`;
  }
}

// Taken by the poll that finds the state unchanged, once per state and only
// with slots mapped, so saves without automation read nothing. Not while a
// restore is unconfirmed or settling: a late plug-in's params can move before
// its state does.
function keepSavedParams(current) {
  if (
    slotOfIndex.size === 0 ||
    savedParams?.of === current ||
    restoreCheck != null ||
    Date.now() - restoredAt < RESTORE_SETTLE_MS
  ) {
    return;
  }

  savedParams = paramsOf(current, readSavedParams());
}

function paramsOf(state, values) {
  return { of: state, values, wrote: new Set() };
}

// Every param, including slots' (a slot can be unmapped before the compare).
// The reads echo through pval: busy keeps them from being edits, checking
// from the follow check.
function readSavedParams() {
  const was = checking;

  checking = true;
  try {
    return paramValues();
  } finally {
    checking = was;
  }
}

// Whether a param slots neither drive nor wrote since the baseline differs
// from it. No params read (no baseline): false.
function unslottedMoved(params) {
  if (params == null) return false;

  const { values, wrote } = savedParams;

  return [...params].some(
    ([index, value]) =>
      !slotOfIndex.has(index) &&
      !wrote.has(index) &&
      values.has(index) &&
      values.get(index) !== value,
  );
}

// A stopped change to a slot's param that slots wrote after was playback's
// first value: Live sends those up to PLAY_LEAD_MS before it reports playing.
// Only if Live did start then: a stopped change matching a slot's dial also
// counts as a slot write.
function slotEditStartedPlayback() {
  return (
    slotEdited &&
    slotWriteAt >= slotEditAt &&
    startedAt >= slotEditAt &&
    startedAt - slotEditAt <= PLAY_LEAD_MS
  );
}

// An edit is saved even over a stored state the plug-in may not have taken: a
// plug-in whose state shows a change late (Massive X) looks just like one that
// ignored its restore, and every edit to it was lost. Only automatic saves
// keep the stored state. An edit is a request that sent the plug-in a change
// (see sentChange), or a window edit whose last change came after the settle
// window. Not its flush time: an echo of the restore late in the window
// flushes after it. A slot's param counts unless it was playback's first value.
function isEdit(why, changed) {
  if (changed) return true;
  if (!edited) {
    return (
      (why === "edit" || why === "stop") &&
      Date.now() - restoredAt >= RESTORE_SETTLE_MS
    );
  }

  const slot = slotEdited && !slotEditStartedPlayback() ? slotEditAt : 0;

  return Math.max(editAt, slot) - restoredAt >= RESTORE_SETTLE_MS;
}

// A change only a poll sees (a preset from the plug-in's own browser) would be
// undone by a retry, so it ends the retries when:
// - it comes RESTORE_SETTLE_MS or more after the restore: before, it is the plug-in's
//   own rewrite (Vital, Avenger);
// - lastSaved was read from the plug-in since the restore: otherwise it can be
//   the stored state, which an ignored restore differs from;
// - no slot wrote since the last save: then slots made it;
// - the restore reached the plug-in: until then restoredAt isn't this check's.
function pollTouches(check) {
  return (
    check.ran &&
    check.seenAt >= restoredAt &&
    Date.now() - restoredAt >= RESTORE_SETTLE_MS &&
    slotWriteAt <= savedAt
  );
}

// Not before the restore has reached the plug-in (it can wait a tick for a
// restorer, or for replugCheck to load the plug-in): the edit would be saved
// over what Live just restored. Returns whether it ended one.
function endUnconfirmedRestore() {
  if (!(restoreCheck?.ran || restoreFailed)) return false;

  post("ppal-plugin-host: saving an edit over an unconfirmed restore\n");
  restoreCheck = null;
  restoreCheckTask.cancel();
  restoreSoon.cancel();
  restoreFailed = false;

  return true;
}

function settled() {
  edited = false;
  editAt = 0;
  editTask.cancel();
  // Spent: a stopped slot change counts only for the save right after it.
  // Left set, a later edit in the same playback looked like playback starting.
  slotEdited = false;
  slotEditAt = 0;

  return null;
}

// slot: a change to a param a slot drives, timed by slotEditAt instead.
function markEdited(slot = false) {
  if (!slot) editAt = Date.now();
  edited = true;
  editTask.cancel();
  editTask.schedule(editDelay());
}

// How long an edit waits to be saved. A late plug-in's state shows the edit only
// after LATE_READ_MS (see lateState).
function editDelay(late = lateState()) {
  return late === true ? LATE_READ_MS : EDIT_DEBOUNCE_MS;
}

function flushEdit() {
  if (holding > 0) {
    // A read now would stick a late plug-in's old state; the request's own
    // save takes the pending edit.
    editTask.schedule(EDIT_DEBOUNCE_MS);

    return;
  }

  if (edited) saveState("edit");
}

// Skipped during requests (they save themselves) and while edits are pending.
// Also skipped while automation is writing slots: a state change made only by
// slot writes would otherwise be saved (one undo step) every poll for as long
// as the automation moves. The poll after the last slot write catches up.
function pollState() {
  if (slotsReady) readSlots();
  if (busy > 0 || edited) return;
  if (Date.now() - slotWriteAt < POLL_MS) return;

  saveState("poll");
}

function onTransport(args) {
  if (args[0] !== "is_playing") return;

  const wasPlaying = playing;

  playing = Number(args[1]) === 1;
  if (!wasPlaying && playing) startedAt = Date.now();
  if (wasPlaying && !playing) stoppedAt = Date.now();
  if (wasPlaying && !playing && edited && holding === 0) saveState("stop");
}

// --- Live's API ---
// LiveAPI isn't usable when the script loads, and a call made too early
// doesn't throw: ids read as nothing, and an observer made then never fires.
// A timer can't wait it out. When a slow load holds the thread, every timer
// set at load fires at once, before the API is up. So live.thisdevice says
// when: its bang arrives here through a prepend.
let liveReady = false;

function liveready() {
  if (liveReady) return;

  liveReady = true;
  liveReadyCheck.cancel();
  watchTransport();
  watchDeviceName();
  if (!adopted && !adopting) initTask.schedule(ADOPT_MS);
}

// In case the bang never comes (the script reloaded alone, after an edit
// inside Max): without adoption nothing is saved for the rest of the session.
const LIVE_READY_CHECK_MS = 5000;
const LIVE_READY_RETRY_MS = 1000;
const liveReadyCheck = new Task(function () {
  if (liveReady) return;

  if (liveApiUp()) liveready();
  else liveReadyCheck.schedule(LIVE_READY_RETRY_MS);
});

liveReadyCheck.schedule(LIVE_READY_CHECK_MS);

function liveApiUp() {
  try {
    return Number(lookUp("this_device", (api) => api.id)) > 0;
  } catch {
    return false;
  }
}

// The one object every lookup points afresh and clears after. A LiveAPI left
// on a path keeps a Live listener armed, and each one built costs Live until
// the device reloads; every host hears every request, so they would pile up.
// One built before Live's API is up may never work, so until then each lookup
// builds its own.
let probe = null;
let probeAt = null; // the path the probe holds while a lookup uses it

// Point the probe at a path, return use(probe), and clear it.
function lookUp(path, use) {
  if (probe == null) {
    const api = new LiveAPI(path);

    if (!liveReady) {
      try {
        return use(api);
      } finally {
        api.path = "";
      }
    }

    probe = api;
  } else {
    probe.goto(path);
  }

  const outer = probeAt;

  probeAt = path;
  try {
    return use(probe);
  } finally {
    probeAt = outer;
    // A lookup inside another's use (an observer a set fired) puts it back.
    if (outer == null) probe.path = "";
    else probe.goto(outer);
  }
}

// Live's transport.
function watchTransport() {
  try {
    transport = new LiveAPI(onTransport, "live_set");
    transport.property = "is_playing";
  } catch (error) {
    post(`ppal-plugin-host: could not watch playback: ${error}\n`);
  }
}

// The Live device's name. The user can rename it at any time, which shows or
// hides the panel's name row.
function watchDeviceName() {
  try {
    nameWatcher = new LiveAPI(onDeviceName, "this_device");
    nameWatcher.property = "name";
  } catch (error) {
    post(`ppal-plugin-host: could not watch the device name: ${error}\n`);
  }
}

// --- Automation slots ---
// SLOT_COUNT live.dials are the parameters Live can automate. Each can drive
// one plug-in param; the mapping is saved in the "vstslots" blob as JSON
// {"<slot>": {index, name, file}}. Live reads a dial's name once at load, so
// the names are fixed and the mapping is ours. The names are zero-padded so
// Live lists them in order. Entries for another plug-in file are ignored.
const SLOT_COUNT = 128; // npm run plugin-host:build sets this
// Experimental: a device generated for one plug-in sets this to
// {load: <load request>, slots: {"<n>": {index, name, label}}, pages}. Its
// dials are named for the plug-in's params and the mapping is fixed.
const BAKED = null;
const NAME_WIDTH = Math.max(2, String(SLOT_COUNT).length);
const SLOTS_REFRESH_MS = 500;
// Unmapped slots whose automation now drives nothing, until mapped again. Not
// saved: a reopened Set shows them as plain unmapped slots.
const inactiveSlots = new Set();

let slotsReady = false; // the stored mapping is readable, or a plug-in was loaded
let slotCache = null; // {at, map}: re-read at most every SLOTS_REFRESH_MS
let slotWriteAt = 0; // when a slot last wrote to vst~
// param index -> when its slot last wrote. Only compared with a later time, so
// stale entries are harmless.
const slotWroteAt = new Map();
const routed = {}; // slot -> what its prepend sends: a param index or "ignore"
const slotOfIndex = new Map(); // param index -> the slot that drives it
let stoppedAt = 0; // when Live's transport last stopped
let startedAt = 0; // when Live's transport last started
// Live sends a slot's first value up to about 20 ms before it reports playing
// (1-3 ms measured on Live 12.4).
const PLAY_LEAD_MS = 50;
let slotEditAt = 0; // when a slot's param last changed while stopped

// Each dial reaches vst~ through its "slotprep<n>" prepend and one shared
// "route ignore", never through this script, so automation doesn't wait on
// it. A prepend holds its param's index, or "ignore" when the slot drives
// nothing. pval learns of slot writes from vst~'s echo.
function routeSlots(map) {
  slotOfIndex.clear();

  for (let n = 1; n <= SLOT_COUNT; n++) {
    const target = map[n]?.index ?? "ignore";

    if (target !== "ignore") slotOfIndex.set(Number(target), n);
    if (routed[n] === target) continue;

    routed[n] = target;
    this.patcher.getnamed(`slotprep${n}`)?.message("set", target);
  }
}

function setDial(n, value) {
  if (!isFinite(value)) return;

  this.patcher.getnamed(`slotdial${n}`)?.message("set", Number(value));
}

function dialName(n) {
  if (BAKED) return BAKED.slots[n]?.name ?? "";

  return `Slot ${String(n).padStart(NAME_WIDTH, "0")}`;
}

// Setting a dial would override its automation, so map checks first. A dial
// that can't be found has none.
function dialHasAutomation(n) {
  return findDial(n, (dial) => Number(dial.get("automation_state")) !== 0) === true;
}

// The param list is fixed once the device has loaded, so look it up once.
let paramIndexes = null;

function paramIndexOf(name) {
  if (paramIndexes == null) {
    const count = lookUp("this_device", (api) => api.getcount("parameters"));

    paramIndexes = new Map();
    for (let i = 0; i < count; i++) {
      paramIndexes.set(lookUp(`this_device parameters ${i}`, (api) => String(api.get("name"))), i);
    }
  }

  return paramIndexes.get(name);
}

function slotNumber(slot) {
  const n = Number(slot);

  if (!Number.isInteger(n) || n < 1 || n > SLOT_COUNT) {
    throw new Error(`slot must be 1-${SLOT_COUNT}`);
  }

  return String(n);
}

// The slot's dial is set to the param's value, unless the slot already drives
// this param or the dial has arrangement automation.
function mapSlot({ slot: slotArg, name, index }) {
  if (BAKED) throw new Error("this device's slots are fixed");
  if (!slotsReady) throw new Error("the device is still loading");

  const n = slotNumber(slotArg);

  if (loadedFile() == null) throw new Error("no plug-in loaded");
  loadNames();

  const target = resolveEntry(index != null ? { index } : { name });

  if (target.error) throw new Error(target.error);

  const map = { ...readSlots() };
  const old = map[n];

  if (old?.index === target.index) {
    return { slot: Number(n), ...identity(target), dialSet: false, unchanged: true };
  }

  const read = readParam(target.index);
  const dialSet = !dialHasAutomation(n);

  map[n] = { index: target.index, name: read.name };
  if (dialSet) setDial(n, read.value);
  saveSlots(map);
  inactiveSlots.delete(Number(n));

  return { ...slotEntry(n, map[n]), dialSet };
}

function unmapSlot({ slot: slotArg }) {
  if (BAKED) throw new Error("this device's slots are fixed");
  if (!slotsReady) throw new Error("the device is still loading");

  const n = slotNumber(slotArg);

  // Without the plug-in, readSlots() sees none of the stored slots, so saving
  // would erase every mapping kept for when the plug-in is back.
  if (loadedFile() == null) throw new Error("no plug-in loaded");

  const map = { ...readSlots() };
  const old = map[n];

  delete map[n];
  saveSlots(map);

  return { slot: Number(n), unmapped: old != null };
}

function listSlots() {
  const map = readSlots();

  return {
    slotCount: SLOT_COUNT,
    slots: sortedSlots(map).map((n) => slotEntry(n, map[n])),
  };
}

function slotEntry(n, entry) {
  return { slot: Number(n), index: entry.index, name: entry.name };
}

function sortedSlots(map) {
  return Object.keys(map).sort((a, b) => Number(a) - Number(b));
}

// The mapping for the plug-in that is loaded now, cached briefly.
function readSlots() {
  const now = Date.now();

  if (slotCache != null && now - slotCache.at < SLOTS_REFRESH_MS) {
    return slotCache.map;
  }

  slotCache = { at: now, map: storedSlots() };
  routeSlots(slotCache.map);
  showKnobs(slotCache.map);

  return slotCache.map;
}

function storedSlots() {
  if (BAKED) return BAKED.slots;

  const files = [loadedFile()];
  const reload = currentPathLoad();

  if (reload?.same) files.push(reload.file);

  return pickSlots((file) => files.includes(file));
}

// Every stored slot whose "file" passes the test.
function pickSlots(test) {
  try {
    const stored = this.patcher.getnamed("vstslots")?.getvalueof();

    // Nothing stored yet: pattr answers with a number, not a dict.
    if (stored == null || typeof stored.get !== "function") return {};

    const all = JSON.parse(String(stored.get("json") ?? "{}"));
    const map = {};

    for (const n of Object.keys(all)) {
      if (all[n]?.file != null && test(all[n].file)) map[n] = all[n];
    }

    return map;
  } catch (error) {
    post(`ppal-plugin-host: could not read the slots: ${error}\n`);

    return {};
  }
}

// Saves what readSlots returned, so entries for another plug-in file go. Not
// after a reload by path that may have loaded another plug-in: the saved
// plug-in's slots stay stored for when it is back.
function saveSlots(map) {
  const dict = new Dict();
  const reload = currentPathLoad();
  const loaded = loadedFile();
  // Under the loaded file's own name they are already in the map, less any just
  // unmapped.
  const keeps = reload != null && !reload.same && reload.file !== loaded;
  const kept = keeps ? pickSlots((file) => file === reload.file) : {};
  // The name the next reload tries first, not the one this load reads as.
  const file = (reload?.same && storedNameDict()?.get("file")) || loaded;
  const saved = { ...kept };

  for (const n of Object.keys(map)) saved[n] = { ...map[n], file };

  dict.set("json", JSON.stringify(saved));
  this.patcher.getnamed("vstslots").message("dictionary", dict.name);
  slotCache = { at: Date.now(), map };
  routeSlots(map);
  showKnobs(map);
}

// --- Panel knobs ---
// The slot dials aren't in the panel. KNOB_COUNT knobs ("knob<n>") show one
// page of slots, picked by the "knobpage" tab. They are Live parameters set
// to Hidden, which Live neither automates nor gives undo steps. A knob shows its
// param as the plug-in reports it (vst~'s echo), whatever moved it. Turning one
// moves its slot's dial, which drives the plug-in and is what Live automates.
// An unmapped slot's knob is inactive, ignores the mouse and reads 0.
const KNOB_COUNT = 16;
// Echoes trail a drag by up to one speedlim interval; showing them would pull
// the knob back under the mouse.
const DRAG_HOLD_MS = 150;
// The page menu's pages: {name, first, count}, `count` slots from slot `first`.
const PAGES = BAKED?.pages ?? slotPages();
// A name gets two lines under its knob (one in a generated device). Max
// doesn't clip another: it draws it over the row below. So a longer name is
// cut, which takes knowing how Max wraps it: from these widths (Ableton Sans
// Medium, ASCII 32-126, in hundredths of an em) at the label's font size.
const NAME_LINES = BAKED ? 1 : 2;
const CHAR_EM = [
  23, 31, 46, 59, 59, 84, 72, 25, 40, 40, 45, 59, 31, 41, 30, 47, 59, 59, 59,
  59, 59, 59, 59, 59, 59, 59, 30, 32, 60, 59, 59, 48, 92, 65, 61, 68, 68, 57,
  55, 71, 70, 28, 54, 64, 50, 85, 72, 73, 60, 73, 64, 57, 59, 69, 65, 97, 63,
  61, 60, 38, 47, 37, 59, 60, 60, 53, 58, 52, 57, 53, 38, 56, 56, 24, 24, 51,
  24, 81, 56, 55, 58, 58, 40, 45, 40, 55, 50, 72, 48, 49, 46, 44, 40, 40, 60,
];
const NAME_FONT_PT = 9;
// A knob cell's width (CELL_WIDTH in plugin-host-panel.ts) less the label's
// 8 pt of padding, and 1 pt more because the widths leave out kerning. A
// generated device's cells are wider (MENU_LAYOUT in plugin-host-panel.ts).
const NAME_LINE_PT = BAKED ? 55 : 47;
// A knob's Info View text. Unmapped, it is KNOB_HELP in plugin-host-panel.ts.
// Mapped, it gives the param's whole name, since the one under the knob may be
// cut.
const KNOB_HELP = "Shows and sets the plug-in parameter this slot automates.";
const UNMAPPED_HELP = `${KNOB_HELP} Inactive until a parameter is assigned to the slot, by Producer Pal or with Map.`;
const INACTIVE_TEXT = "Automation inactive";
const INACTIVE_HELP = `${KNOB_HELP} This slot's automation does nothing until a parameter is assigned to the slot again, by Producer Pal or with Map.`;
let knobPage = 0;
let knobsShown = null; // the page and mapping the knobs last showed
const turnedAt = {}; // knob -> when the user last turned it
const knobValue = {}; // knob -> the value it holds: last set here or turned to
const knobIndex = {}; // knob -> the param index it shows

// --- Map mode ---
// The Map toggle links a slot to a plug-in control by hand: click a knob's
// cell to arm its slot, and a control moved in the plug-in's window is mapped
// to it. vst~ reports changes, not touches, so the control has to move.
// The slot stays armed, so moving another control maps that one instead: a
// wrong pick is fixed without going back to the panel. Only the change that
// starts a gesture (the first after GESTURE_GAP_MS of quiet in the window)
// counts, so a control that moves several params maps the first, and the rest
// of a drag maps nothing. Changes while Live plays (a plug-in's own modulation
// moves params) and to a param a slot already drives are never picked.
// A second click on the armed knob, arming another knob, a page change or
// turning Map off disarms. The red X unmaps the armed slot; the dial's
// automation stays in Live, driving nothing.
const ARMED_TEXT = "Move a control";
let mapMode = false;
let armed = null; // the slot waiting for a plug-in control to move
let picked = null; // {slot, index} waiting for pickTask
const GESTURE_GAP_MS = 300;
let windowChangeAt = 0; // when a param last changed in the plug-in's window
// vst~ is mid-output when it reports a change, so the mapping, which reads
// the param back from it, waits a tick.
const pickTask = new Task(mapPicked);

function mapmode(on) {
  if (BAKED) return;

  mapMode = Number(on) === 1;
  armed = null;
  showKnobs(readSlots());
}

function knobclick(i) {
  const n = knobSlot(i);

  if (!mapMode || n == null) return;

  armed = armed === n ? null : n;
  showKnobs(readSlots());
}

// The slot stays armed, ready for another control.
function knobunmap(i) {
  const n = knobSlot(i);

  if (!mapMode || n == null || n !== armed) return;

  try {
    // Read before unmapping: the check needs the slot's dial.
    const automated = dialHasAutomation(n);

    if (unmapSlot({ slot: n }).unmapped) noteInactive(n, automated);
  } catch (error) {
    post(`ppal-plugin-host: could not unmap slot ${n}: ${error}\n`);
  }

  showKnobs(readSlots());
}

// Arrangement automation shows on the dial (but not while the track plays from
// Session). Max can't see a Session clip's envelope, so ask the remote script;
// without it, only arrangement automation is caught.
function noteInactive(n, automated) {
  if (automated) {
    inactiveSlots.add(n);

    return;
  }

  const param = paramIndexOf(dialName(n));

  if (param == null) return;

  const dial = Number(this.patcher.getnamed(`slotdial${n}`)?.getvalueof());

  askRemoteScript(
    "/plugin-host/slot-automation",
    { parameter_index: param, expect: [[param, dial]] },
    ({ session_clips: clips }) => {
      // Mapped again while the answer was on its way: nothing to warn about.
      if (clips > 0 && readSlots()[n] == null) {
        inactiveSlots.add(n);
        showKnobs(readSlots());
      }
    },
    () => {},
  );
}

function notePick(index) {
  const now = Date.now();
  const startsGesture = now - windowChangeAt > GESTURE_GAP_MS;

  windowChangeAt = now;
  if (armed == null || playing || !startsGesture) return;

  picked = { slot: armed, index };
  pickTask.schedule(0);
}

function mapPicked() {
  const pick = picked;

  picked = null;
  // A click, page change or Map-off since the pick disarms it.
  if (pick == null || !mapMode || pick.slot !== armed) return;

  try {
    mapSlot(pick);
  } catch (error) {
    post(`ppal-plugin-host: could not map slot ${pick.slot}: ${error}\n`);
  }

  showKnobs(readSlots());
}

// An armed knob on another page has no border, so a page change disarms.
function knobpage(page) {
  const next = Number(page) || 0;

  if (next !== knobPage) armed = null;
  knobPage = next;
  showKnobs(readSlots());
}

// Keep in step with slotPages in plugin-host-device.ts
function slotPages() {
  return Array.from({ length: Math.ceil(SLOT_COUNT / KNOB_COUNT) }, (_, p) => {
    const first = p * KNOB_COUNT + 1;
    const last = Math.min(SLOT_COUNT, first + KNOB_COUNT - 1);

    return { name: `Slots ${first}–${last}`, first, count: last - first + 1 };
  });
}

// The dial's value reaches vst~ through the slot's own path. Live keeps the
// dial, but the wrapper never pushes dials into the plug-in on load, so the
// turn is saved into the plug-in's state too, like an edit in its window.
// A knob also sends the value it holds when it's made active again (a page
// change), which would drive the new page's slots to the old page's values.
// So the value a knob already holds isn't a turn.
function knob(i, value) {
  const n = knobSlot(i);

  if (n == null || !isFinite(value) || readSlots()[n] == null) return;
  if (Math.abs(Number(value) - (knobValue[i] ?? NaN)) < 1e-6) return;

  knobValue[i] = Number(value);
  turnedAt[i] = Date.now();
  this.patcher.getnamed(`slotdial${n}`)?.message(Number(value));
  markEdited();
}

// The slot knob i shows, or null when the page has fewer knobs.
function knobSlot(i) {
  const page = PAGES[knobPage];

  return page && i <= page.count ? page.first + Number(i) - 1 : null;
}

function showKnobs(map) {
  const key = `${knobPage} ${mapMode} ${armed} ${JSON.stringify(map)} ${[...inactiveSlots]}`;

  if (key === knobsShown) return;

  knobsShown = key;

  for (let i = 1; i <= KNOB_COUNT; i++) {
    const n = knobSlot(i);
    const entry = n == null ? null : map[n];
    const knobBox = this.patcher.getnamed(`knob${i}`);
    // Set the value first: making a knob active sends what it holds.
    const value = entry ? shownValue(n, entry.index) : 0;

    // A generated device's knob shows the plug-in's short name above and its
    // value text below; a slot's shows the slot above and its param below.
    const label = BAKED ? BAKED.slots[n]?.label : dialName(n);
    let below = BAKED ? state.values[entry?.index]?.display : entry?.name;

    const isArmed = n != null && n === armed;
    const inactive = !entry && inactiveSlots.has(n);

    if (!BAKED) {
      const border = this.patcher.getnamed(`knobarm${i}`);
      const unmap = this.patcher.getnamed(`knobunmap${i}`);
      const unmapX = this.patcher.getnamed(`knobunmapx${i}`);

      below ??= inactive ? INACTIVE_TEXT : isArmed ? ARMED_TEXT : "—";
      if (border) border.hidden = !isArmed;
      if (unmap) unmap.hidden = !(isArmed && entry);
      if (unmapX) unmapX.hidden = !(isArmed && entry);
    }

    if (BAKED && knobBox) knobBox.hidden = n == null;
    this.patcher.getnamed(`knoblabel${i}`)?.message("set", short(label));
    const nameBox = this.patcher.getnamed(`knobname${i}`);

    nameRects[i] ??= nameBox?.getattr("presentation_rect");
    nameBox?.message("set", short(below));

    knobIndex[i] = entry ? Number(entry.index) : undefined;
    setKnob(i, value);
    knobBox?.message("active", entry ? 1 : 0);
    // "active 0" only greys a knob out: it still turns, and sends nothing, so
    // it can't be turned back. With the mouse ignored, the box behind the knob
    // gets the hover, and shows the same Info View text. In map mode it gets
    // every knob's clicks, which arm the slot.
    knobBox?.message("ignoreclick", entry && !mapMode ? 0 : 1);

    let help = inactive ? INACTIVE_HELP : UNMAPPED_HELP;

    if (entry) help = `${KNOB_HELP}\n\nMapped to: ${entry.name}`;

    knobBox?.message("annotation", help);
    this.patcher.getnamed(`knobhelp${i}`)?.message("annotation", help);
  }
}

// A name set before the panel is first drawn (a Set opened with the device off
// screen) makes live.comment resize itself to the text on one line, some time
// after the set, and it stays that way: the name runs over its neighbours.
// Putting the width back right after the set doesn't hold, so it is checked
// for as long as the device lives.
const NAME_FIT_MS = 1000;
const nameRects = {}; // each name box's place in the panel, as built
const nameFitTask = new Task(fitNames);

nameFitTask.interval = NAME_FIT_MS;
nameFitTask.repeat();

function fitNames() {
  for (let i = 1; i <= KNOB_COUNT; i++) {
    const box = this.patcher.getnamed(`knobname${i}`);
    const rect = nameRects[i];

    if (box == null || rect == null) continue;

    // The width only: Max picks the height once the text wraps.
    if (box.getattr("presentation_rect")?.[2] !== rect[2]) {
      box.message("presentation_rect", ...rect);
    }
  }
}

function short(text) {
  const name = String(text ?? "");

  if (nameLines(name) <= NAME_LINES) return name;

  for (let end = name.length - 1; end > 0; end--) {
    const cut = `${name.slice(0, end).trimEnd()}…`;

    if (nameLines(cut) <= NAME_LINES) return cut;
  }

  return "…";
}

// How many lines Max wraps a name into. It breaks at spaces only, and a word
// wider than a line wherever the line fills.
function nameLines(name) {
  let lines = 1;
  let used = 0;

  for (const word of name.split(" ")) {
    const space = used > 0 ? textWidth(" ") : 0;

    if (used + space + textWidth(word) <= NAME_LINE_PT) {
      used += space + textWidth(word);
      continue;
    }

    if (used > 0) {
      lines++;
      used = 0;
    }

    for (const char of word) {
      if (used + textWidth(char) > NAME_LINE_PT) {
        lines++;
        used = 0;
      }

      used += textWidth(char);
    }
  }

  return lines;
}

// Anything outside the table counts as a full em, wider than nearly all of it.
function textWidth(text) {
  let em = 0;

  for (const char of text) em += CHAR_EM[char.charCodeAt(0) - 32] ?? 100;

  return (em * NAME_FONT_PT) / 100;
}

// What a slot's knob shows: the param as the plug-in reports it, or the slot's
// dial when the plug-in doesn't answer.
function shownValue(n, index) {
  const value = readParam(Number(index)).value;

  return isFinite(value)
    ? value
    : Number(this.patcher.getnamed(`slotdial${n}`)?.getvalueof()) || 0;
}

// Two slots can drive one param, so every knob showing it follows.
function showKnobValue(index, value, display) {
  if (!isFinite(value)) return;

  for (let i = 1; i <= KNOB_COUNT; i++) {
    if (knobIndex[i] !== index) continue;
    if (BAKED) this.patcher.getnamed(`knobname${i}`)?.message("set", short(display));
    if (Date.now() - (turnedAt[i] ?? 0) < DRAG_HOLD_MS) continue;

    setKnob(i, value);
  }
}

function setKnob(i, value) {
  knobValue[i] = Number(value);
  this.patcher.getnamed(`knob${i}`)?.message("set", Number(value));
}

// Whether a kept param shows something else than it did, when both are known.
function noteShown(index, before, after) {
  const entry = sentParams.get(index);

  if (entry != null && before != null && after != null) {
    entry.shown = String(before) !== String(after);
  }
}

function setParams(changes) {
  loadNames();

  const results = changes.map((change) => {
    const index =
      change.index != null
        ? Number(change.index)
        : paramNames().indexOf(String(change.name)) + 1;

    if (!Number.isInteger(index) || index < 1 || index > state.names.length) {
      throw new Error(`no param ${change.name ?? change.index}`);
    }

    const held = readParam(index);
    const old = Number(held.value);

    outlet(0, index, Number(change.value));
    sentParams.delete(index);
    sentParams.set(index, {
      index,
      old,
      value: Number(change.value),
      steps: null,
    });
    lastWriter.set(index, writeSeq);

    const landed = readParam(index);

    noteShown(index, held.display, landed.display);

    return landed;
  });

  return results;
}

// Set params to what they should display, e.g. "-6 dB" or "1/16". vst~ can
// turn a 0-1 value into text only by setting it, so each param is searched:
// sample the range, take the value whose text matches, else bisect on the
// number it shows. A param nothing matches goes back to where it was.
// Entry: {index | name, text?, number?, bare?}. `number` is in the units
// Producer Pal compares in (Hz, ms). `bare` says the text had no unit, so the
// number is in the unit the param shows now: 3 on "2.50 kHz" means 3 kHz.
// A ratio ("4:1") comes as text alone and is read here.
// Result per entry: {ok, index, name, value, display, scale?, floor?, range?}.
// `scale` is what a bare number was multiplied by to reach the compare units,
// `floor` says "-inf" landed on the lowest number the param shows because no
// value shows "-inf", and `range` is what the param goes from and to, as
// {from, to, words?}, when the number was past it and landed on the nearest end.
// | {ok: false, kind: "missing" | "ambiguous" | "nomatch" | "unreadable" |
//   "failed" | "changed" | "blocked", error, matches?}
// | {superseded: <position of the entry that replaces it>, index, name}.
const SAMPLES = 128;
const BISECT_STEPS = 30;
const HINT_TEXTS = 8;

function writeParams(entries, blocked) {
  loadNames();

  const targets = entries.map((entry) => resolveEntry(entry));
  const results = targets.map((target, i) => {
    if (target.error) return failure(target);

    const last = lastOf(targets, target.index);

    if (last !== i) return { superseded: last, ...identity(target) };

    const refused = blockedError(target.index, blocked);

    if (refused) return { ok: false, kind: "blocked", error: refused };

    return writeOne(target, entries[i]);
  });

  return results;
}

// Why a param may not be searched, when its name contains any of the blocked
// texts. A param that acts when set (a preset button) acts on every value the
// search tries, and putting the value back doesn't undo that.
function blockedError(index, blocked = []) {
  const { name } = identity({ index });
  const lower = name.toLowerCase();

  return blocked.some((text) => lower.includes(text.trim().toLowerCase()))
    ? `"${name}" is blocked: setting it tries many values, and the plug-in may act ` +
        "on each one. Only the user should change the block list " +
        "(blockedPluginParams in ~/.producer-pal/settings.json)"
    : null;
}

function lastOf(targets, index) {
  return targets.map((target) => target.index).lastIndexOf(index);
}

function identity(target) {
  return { index: target.index, name: paramNames()[target.index - 1] };
}

function failure(target) {
  return {
    ok: false,
    kind: target.kind,
    error: target.error,
    ...(target.matches ? { matches: target.matches } : {}),
  };
}

// An index is the plug-in's own param number; a name matches exactly first,
// then ignoring case and padding.
function resolveEntry(entry) {
  const count = state.names.length;

  if (entry.index != null) {
    const index = Number(entry.index);

    return index >= 1 && index <= count
      ? { index }
      : { kind: "missing", error: `no param ${entry.index}` };
  }

  const found = namedIndexes(String(entry.name ?? ""));

  if (found.length === 1) return { index: found[0] };
  if (found.length > 1) {
    const matches = found.map((index) => identity({ index }));

    return { kind: "ambiguous", error: "more than one param has that name", matches };
  }

  return { kind: "missing", error: "no param with that name" };
}

// Which params a name reaches, as {matches: [{index, name}]}.
function lookupName({ name }) {
  if (loadedFile() == null) throw new Error("no plug-in loaded");
  loadNames();

  return {
    matches: namedIndexes(String(name ?? "")).map((index) => identity({ index })),
  };
}

// The params a name reaches: the ones named exactly so, else ignoring case
// and padding.
function namedIndexes(name) {
  const exact = indexesOf((n) => n === name);

  if (exact.length > 0) return exact;

  const wanted = name.trim().toLowerCase();

  return indexesOf((n) => n.trim().toLowerCase() === wanted);
}

function indexesOf(test) {
  const found = [];

  paramNames().forEach((name, i) => {
    if (test(name)) found.push(i + 1);
  });

  return found;
}

// A throw answers for this entry alone, so the entries already written are
// still reported. One after `keep()` left the param moved: kind "changed".
function writeOne(target, entry) {
  const { index } = target;
  let kept = false;

  try {
    const original = readOriginal(index);

    if (original == null) {
      return { ok: false, kind: "unreadable", error: UNREADABLE };
    }

    return searching(index, original, (keep) => {
      const samples = sampleParam(index);
      const found = searchValue(index, entry, original.display, samples);

      if (found.error) return { ok: false, kind: "nomatch", error: found.error };

      outlet(0, index, found.value);
      sentParams.delete(index);
      sentParams.set(index, {
        index,
        old: original.back,
        value: found.value,
        steps: new Set(samples.map((sample) => sample.display)).size,
      });
      lastWriter.set(index, writeSeq);
      keep();
      kept = true;

      // Before the read, which can throw: a param left moved still overrides.
      const dials = moveSlotDials(index, found.value);
      const landed = readParam(index);

      noteShown(index, original.display, landed.display);

      return {
        ok: true,
        ...identity(target),
        value: landed.value,
        display: landed.display,
        ...dials,
        ...(found.scale ? { scale: found.scale } : {}),
        ...(found.floor ? { floor: true } : {}),
        ...(found.range ? { range: found.range } : {}),
      };
    });
  } catch (error) {
    return {
      ok: false,
      kind: kept ? "changed" : "failed",
      error: String(error?.message ?? error),
    };
  }
}

// A write to a param a slot drives also moves the slot's dial, so Live
// overrides the slot's automation instead of taking the value back. That is a
// second undo step after the save. Through the Live API so the move can be read
// back. A toggle or trigger is sent twice (write, then dial); a trigger can't
// be told apart, so it still moves. Never throws: {overrode: true} when a dial
// that had automation moved, {unmoved: [slot, ...]} for dials that didn't.
function moveSlotDials(index, value) {
  const unmoved = [];
  let overrode = false;

  try {
    for (const n of slotsDriving(index)) {
      try {
        // Whether a lane's automation was overridden.
        const laneMoved = withDial(n, (dial) => {
          const lane = Number(dial.get("automation_state")) === 1;

          // Live ignores a write of the value a param holds: nothing to override.
          if (Math.abs(Number(dial.get("value")) - value) < 1e-6) return false;

          dial.set("value", value);
          dialMovedAt = Date.now();
          // A set that fails doesn't throw, so check and count it unmoved.
          if (Math.abs(Number(dial.get("value")) - value) >= 1e-4) {
            throw new Error("unmoved");
          }

          return lane;
        });

        // A late plug-in's echo of this value is an edit, not a slot write.
        ownDialValue.set(index, { value, at: Date.now() });
        if (laneMoved) overrode = true;
      } catch {
        unmoved.push(Number(n));
      }
    }
  } catch {
    // The slots can't be read: none is known to drive the param.
  }

  return {
    ...(overrode ? { overrode } : {}),
    ...(unmoved.length > 0 ? { unmoved } : {}),
  };
}

// param index -> {value, at}: what a write last put on a slot's dial.
const ownDialValue = new Map();
// A late plug-in can echo a write this long after it.
const OWN_DIAL_MS = 10000;

function slotsDriving(index) {
  const map = readSlots();

  return sortedSlots(map).filter((n) => Number(map[n].index) === index);
}

// Runs use() on the Live parameter of a slot's dial, found by name and checked,
// since the cached list can be stale: a wrong index could hit "Device On".
// Returns use's answer, or NO_DIAL when the device has no such parameter.
const NO_DIAL = Symbol("no dial");

function findDial(n, use) {
  const name = dialName(n);

  for (const fresh of [false, true]) {
    if (fresh) paramIndexes = null;

    const at = paramIndexOf(name);

    if (at == null) continue;

    const answer = lookUp(`this_device parameters ${at}`, (api) =>
      String(api.id) !== "0" && String(api.get("name")) === name ? use(api) : NO_DIAL,
    );

    if (answer !== NO_DIAL) return answer;
  }

  return NO_DIAL;
}

function withDial(n, use) {
  const answer = findDial(n, use);

  if (answer === NO_DIAL) throw new Error(`no parameter ${dialName(n)}`);

  return answer;
}

const UNREADABLE = "the plug-in gave no value for this param, so it wasn't moved";

// A param before a search moves it, with `back` (a number) to put it back to.
// Null when the plug-in gave no value: with nothing to put back, the search
// must not start.
function readOriginal(index) {
  const read = readParam(index);
  const back = read.value == null ? NaN : Number(read.value);

  return Number.isFinite(back) ? { ...read, back } : null;
}

// Runs a search that moves the param, then puts the param back where
// `original` had it, even if the search throws. `run` calls `keep()` once it
// has set the param to stay.
function searching(index, original, run) {
  let keeping = false;

  try {
    return run(() => {
      keeping = true;
    });
  } finally {
    if (!keeping) outlet(0, index, original.back);
  }
}

// Where a param shows each text or number, without leaving it moved: the
// search moves the param, then it goes back to where it was.
// Request: {index | name, values: [{text?, number?, bare?}]}.
// Result: {index, name, low, high, values}, where low and high are what the
// param shows at 0 and 1, and each value is {value, display, outside?} or
// {error}. `outside` says the number is past every value the param shows, so
// `value` is the nearest end (for "-inf" with no such value: the lowest).
function findValues({ index, name, values = [], blocked }) {
  if (loadedFile() == null) throw new Error("no plug-in loaded");
  loadNames();

  const target = resolveEntry(index != null ? { index } : { name });

  if (target.error) throw new Error(target.error);

  const refused = blockedError(target.index, blocked);

  if (refused) return { ...identity(target), values: values.map(() => ({ error: refused })) };

  const original = readOriginal(target.index);

  if (original == null) throw new Error(UNREADABLE);

  return searching(target.index, original, () => {
    const samples = sampleParam(target.index);
    const found = values.map((wanted) => {
      const hit = searchValue(target.index, wanted, original.display, samples);

      if (hit.error) return { error: hit.error };

      outlet(0, target.index, hit.value);

      return {
        value: hit.value,
        display: readParam(target.index).display,
        ...(hit.outside ? { outside: true } : {}),
      };
    });

    return {
      ...identity(target),
      low: samples[0].display,
      high: samples[SAMPLES].display,
      values: found,
    };
  });
}

// What the param shows at SAMPLES + 1 values across 0-1.
function sampleParam(index) {
  const samples = [];

  for (let i = 0; i <= SAMPLES; i++) {
    const value = i / SAMPLES;

    outlet(0, index, value);
    samples.push({ value, display: String(readParam(index).display ?? "") });
  }

  return samples;
}

// Where in 0-1 does the param show this text or number? `before` is what it
// showed before the search moved it.
function searchValue(index, { text, number, bare }, before, samples = sampleParam(index)) {
  const wanted = text == null ? null : looseText(text);
  const hit =
    (wanted && samples.find((s) => matchesText(s.display, wanted))) ||
    infiniteEnd(samples, text);

  if (hit) return { value: hit.value };

  const floor = lowestEnd(samples, text);

  if (floor) return floor;
  if (number == null) return searchRatio(index, samples, text);

  const unitError = bare ? null : wrongUnit(samples, text);

  if (unitError) return { error: unitError };

  // The unit the param showed before the search, not at the sample it lands on.
  const scale = bare ? bareScale(String(before ?? "")) : 1;
  const target = scaled(Number(number), scale);
  const found = bisect(index, samples, target);

  if (found) {
    const unitPast =
      found.range && !bare ? unitPastPlainNumbers(samples, text, found.range) : null;

    if (unitPast) return { error: unitPast };

    return scale === 1 ? found : { ...found, scale };
  }

  return { error: noMatch(samples, text ?? String(number)) };
}

// "4:1" on a param that shows ratios to 1 ("4.00:1", "4.0 : 1"). Any other text
// or param is refused: 4:1 must not become 4 Hz.
function searchRatio(index, samples, text) {
  const ratio = ratioNumber(String(text ?? ""));
  // "1:1" alone doesn't count: a param showing "1:1" to "1:10" has it too.
  const showsRatios = samples.some((s) => (ratioNumber(s.display) ?? 1) !== 1);
  const found =
    ratio == null || !showsRatios ? null : bisect(index, samples, ratio, ratioNumber);

  return found ?? { error: noMatch(samples, text) };
}

// TS reads a ratio the same way (isRatio in hosted-landed-number.ts).
const RATIO = /^\s*\+?\s*(\d+\.?\d*|\.\d+)\s*:\s*1(?:\.0+)?\s*$/;

// The 4 of "4:1", or null for anything else, "1:4" included.
function ratioNumber(display) {
  const ratio = RATIO.exec(display);

  return ratio && Number(ratio[1]);
}

// A minus before a number, at the start or right after "[", becomes a hyphen, so
// "-6 dB" matches "−6 dB" and "[−6 dB]".
function looseText(text) {
  return String(text)
    .replace(/\s+/g, "")
    .replace(/(^|\[)[\u2212\u2013](?=\.?\d)/g, "$1-")
    .toLowerCase();
}

// "-inf" lands on the sample that shows "-inf dB" (or "-Inf", "-∞").
const INFINITE = /^\s*([-+\u2212\u2013]?)\s*(inf|∞)/i;

function infiniteEnd(samples, text) {
  const asked = INFINITE.exec(String(text ?? ""));

  if (!asked) return null;

  const negative = isMinus(asked[1]);

  return samples.find((s) => {
    const shown = INFINITE.exec(s.display);

    return shown != null && isMinus(shown[1]) === negative;
  });
}

// A hyphen, the Unicode minus (U+2212) or an en dash (U+2013).
function isMinus(sign) {
  return sign === "-" || sign === "\u2212" || sign === "\u2013";
}

// "-inf" with no sample showing it means the lowest number the param shows,
// when the numbers only rise or only fall (a pan "50L" to "50R" has no lowest
// end). A unit written after it (dB) must be one the param shows. Null for any
// other text, or a param that doesn't fit.
function lowestEnd(samples, text) {
  const asked = INFINITE.exec(String(text ?? ""));

  if (!asked || !isMinus(asked[1]) || !isMonotonic(samples)) return null;

  const unit = /(?:inf\w*|∞)\s*(\S*)\s*$/i.exec(String(text))?.[1] ?? "";
  const unitError = unit ? wrongUnit(samples, `0 ${unit}`) : null;

  if (unitError) return { error: unitError };

  let lowest = null;

  for (const s of samples) {
    const n = displayNumber(s.display);

    if (n != null && (lowest == null || n < lowest.n)) lowest = { n, value: s.value };
  }

  return lowest && { value: lowest.value, outside: true, floor: true };
}

// The whole text, or a part of it that stands alone ("[-17.9dB]").
function matchesText(display, wanted) {
  const shown = looseText(display);

  return shown === wanted || shown.includes(`[${wanted}]`);
}

// The sign (every one isMinus knows, or a plus) and the digits. Some plug-ins
// put a space between them. TS reads the sign the same way (hosted-landed-number.ts).
const LEADING_NUMBER = /^\s*([-+\u2212\u2013]?)\s*(\d+\.?\d*|\.\d+)\s*/;

// A display's leading number and the unit after it, or null if it has no number.
function splitDisplay(display) {
  const number = LEADING_NUMBER.exec(display);

  if (!number) return null;

  const size = Number(number[2]);

  return {
    number: isMinus(number[1]) ? -size : size,
    unit: /^\S*/.exec(display.slice(number[0].length))[0],
  };
}

// The number a display starts with, in the units Producer Pal compares in:
// Hz (kHz scaled) and ms (µs, s and min scaled). Null for a display that isn't a number.
function displayNumber(display) {
  const parts = splitDisplay(display);

  if (!parts) return null;

  return scaled(parts.number, unitScale(parts.unit));
}

// Divides by 1000 for 0.001, so 57 µs is exactly the 0.057 that "0.057 ms" is.
function scaled(number, scale) {
  return scale < 1 ? number / Math.round(1 / scale) : number * scale;
}

// How many of the compare unit (Hz, ms) one of this unit is; 1 for any other.
function unitScale(unit) {
  if (/^(k(hz)?|s|secs?|seconds?)$/i.test(unit)) return 1000;
  if (/^(mins?|minutes?)$/i.test(unit)) return 60000;

  return MICROSECONDS.test(unit) ? 0.001 : 1;
}

// With the micro sign (U+00B5), the Greek mu (U+03BC) or a plain u.
const MICROSECONDS = /^[\u00b5\u03bcu]s$/i;

// What a number with no unit is multiplied by to reach the compare units: it
// means the unit the param shows, so 1000 for kHz, k and s. TS reads a
// written "3 kHz", "0.8 s" or "0.8 sec" the same way (param-label-parsing.ts).
function bareScale(display) {
  return unitScale(splitDisplay(display)?.unit ?? "");
}

// Units that are one kind once scaled; any other unit counts as unknown.
const UNIT_KINDS = [
  ["Hz", /^k?hz$/i],
  ["ms", /^([m\u00b5\u03bcu]?s|secs?|seconds?|mins?|minutes?)$/i],
  ["dB", /^db$/i],
  ["%", /^(%|percent)$/i],
  ["st", /^(st|semis?|semitones?)$/i],
  ["ct", /^(ct|cents?)$/i],
  ["deg", /^(°|deg|degrees?)$/i],
];

function unitKind(unit) {
  return UNIT_KINDS.find(([, pattern]) => pattern.test(unit))?.[0] ?? null;
}

// A note fraction's unit as splitDisplay reads it: "1/16" gives "/16", "1/8T"
// gives "/8T", "1/4D" gives "/4D".
const NOTE_FRACTION = /^\/\d+[td.]?$/i;

// A number written in one unit on a param that shows only another, say
// "500 ms" on "20 Hz" to "20 kHz": say what it shows. Null when the units
// agree, or either one is unknown. A display that is a bare number or a note
// fraction names no unit, so it is skipped.
function wrongUnit(samples, text) {
  const asked = splitDisplay(String(text ?? ""))?.unit ?? "";
  const kind = unitKind(asked);
  const shown = [];

  for (const { display } of samples) {
    const unit = splitDisplay(display)?.unit;

    if (unit == null || unit === "" || NOTE_FRACTION.test(unit)) continue;
    if (unitKind(unit) == null || unitKind(unit) === kind) return null;
    if (!shown.includes(unit)) shown.push(unit);
  }

  if (kind == null || shown.length === 0) return null;

  return `wrong unit: the param shows ${shown.join("/")}, not ${asked}`;
}

// A number with a unit, past every number of a param that shows only plain ones,
// likely means another scale (30% for 0.3), so it is refused, not set to an end.
// Null when the text has no unit or the param shows one.
function unitPastPlainNumbers(samples, text, { from, to }) {
  const plain = samples.every(({ display }) => !splitDisplay(display)?.unit);

  if (!plain || !splitDisplay(String(text ?? ""))?.unit) return null;

  return `"${text}" is out of range; the param shows plain numbers from ${from} to ${to}, with no unit`;
}

// `read` takes the number from a display, or null when it shows none.
function bisect(index, samples, target, read = displayNumber) {
  const shown = samples.map((s) => read(s.display));
  const numeric = shown.filter((n) => n != null);

  if (numeric.length < 2) return null;

  const bracket = bracketOf(shown, target);
  let best = closest(samples, shown, target);

  // Past every number the param shows: the closest sample.
  if (bracket == null) {
    const range = rangePassed(index, samples, best, target);

    return { value: best.value, outside: best.number !== target, ...(range ? { range } : {}) };
  }

  const { from, to, loIsLow } = bracket;
  let lo = samples[from].value;
  let hi = samples[to].value;

  for (let step = 0; step < BISECT_STEPS && best.number !== target; step++) {
    const mid = (lo + hi) / 2;

    outlet(0, index, mid);

    const display = String(readParam(index).display ?? "");
    const n = read(display);

    // No number: past the last one, toward the end that shows none. Between
    // two numbers it's a gap ("Off"), and the closest so far stands.
    if (n == null) {
      if (shown[from] == null) lo = mid;
      else if (shown[to] == null) hi = mid;
      else break;
      continue;
    }

    if (isCloser(n, best.number, target)) best = { value: mid, number: n, display };
    if ((n < target) === loIsLow) lo = mid;
    else hi = mid;
  }

  // The end shows no number: past the last one, toward a word ("Max").
  const end = shown[from] == null ? from : shown[to] == null ? to : null;
  const past =
    end != null &&
    !beforeInfinity(samples[end].display, best, target) &&
    isPast(best, target);
  const range = past ? shownRange(index, samples) : null;
  // Ratios have no range to name (scaleOf), but one can still be past the last.
  const outside = range != null || (past && read === ratioNumber);

  return { value: best.value, ...(outside && { outside }), ...(range && { range }) };
}

// Whether a target past the last number still lies before an infinite end, as
// -80 does between "-60.0 dB" and "-inf dB".
function beforeInfinity(display, best, target) {
  const infinite = INFINITE.exec(display);

  if (!infinite) return false;

  return isMinus(infinite[1]) ? target < best.number : target > best.number;
}

// The param's range when the target is past the closest number it shows, not
// just within its last digit. Null when it isn't, or there is no range to name.
function rangePassed(index, samples, best, target) {
  return isPast(best, target) ? shownRange(index, samples) : null;
}

function isPast(best, target) {
  return Math.abs(best.number - target) > halfLastDigit(best.display);
}

// The samples the target lies between, as {from, to, loIsLow}: the first two
// numbers in a row that bracket it (samples between them showing none are
// skipped), else an end that shows no number ("-inf dB") beside the first or
// last number, when the target is past it. Null when it is past every number.
function bracketOf(shown, target) {
  const at = shown.flatMap((n, i) => (n == null ? [] : [i]));

  for (let k = 0; k < at.length - 1; k++) {
    const a = shown[at[k]];
    const b = shown[at[k + 1]];

    if (Math.min(a, b) <= target && target <= Math.max(a, b)) {
      return { from: at[k], to: at[k + 1], loIsLow: a <= b };
    }
  }

  const first = at[0];
  const last = at[at.length - 1];
  const upFirst = shown[first] <= shown[at[1]];
  const upLast = shown[at[at.length - 2]] <= shown[last];

  if (first > 0 && (upFirst ? target < shown[first] : target > shown[first])) {
    return { from: first - 1, to: first, loIsLow: upFirst };
  }

  if (last < shown.length - 1 && (upLast ? target > shown[last] : target < shown[last])) {
    return { from: last, to: last + 1, loIsLow: upLast };
  }

  return null;
}

// Whether the numbers a param shows only rise, or only fall, across 0-1.
function isMonotonic(samples) {
  const shown = samples.map((s) => displayNumber(s.display)).filter((n) => n != null);

  return (
    shown.length > 0 &&
    (shown.every((n, i) => i === 0 || n >= shown[i - 1]) ||
      shown.every((n, i) => i === 0 || n <= shown[i - 1]))
  );
}

// What a param goes from and to, as the texts it shows, and any words it shows
// past its numbers. An infinite end is an end, not a word. Null when its numbers
// aren't on one scale (a pan's "50L" and "50R", note fractions).
function shownRange(index, samples) {
  const numeric = samples.map((s) => displayNumber(s.display) != null);
  const texts = samples.filter((_, i) => numeric[i]).map((s) => s.display);
  const scales = new Set(texts.map(scaleOf));
  const words = [];

  if (scales.size !== 1 || scales.has(null)) return null;

  for (const end of [0, SAMPLES]) {
    if (numeric[end]) continue;

    const infinite = INFINITE.test(samples[end].display);
    const word = samples[end].display.trim();
    const at = end === 0 ? numeric.indexOf(true) : numeric.lastIndexOf(true);
    const beside = samples[end === 0 ? at - 1 : at + 1];
    const text = infinite ? word : endBeside(index, beside, samples[at]);

    if (end === 0) texts.unshift(text);
    else texts.push(text);
    if (!infinite && word !== "") words.push(word);
  }

  if (!isMonotonic(samples)) texts.sort((a, b) => placeOf(a) - placeOf(b));

  return {
    from: texts[0].trim(),
    to: texts[texts.length - 1].trim(),
    ...(words.length > 0 ? { words } : {}),
  };
}

// Where a number or an infinite end sorts.
function placeOf(display) {
  const huge = isMinus(INFINITE.exec(display)?.[1]) ? -Number.MAX_VALUE : Number.MAX_VALUE;

  return displayNumber(display) ?? huge;
}

// The last number shown between a sample that shows one and the next, a word:
// "10.0", where the samples go from "9.9" to "Max".
function endBeside(index, wordAt, numberAt) {
  let word = wordAt.value;
  let { value: number, display: end } = numberAt;

  for (let step = 0; step < BISECT_STEPS; step++) {
    const mid = (word + number) / 2;

    outlet(0, index, mid);

    const display = String(readParam(index).display ?? "");

    if (displayNumber(display) == null) word = mid;
    else {
      number = mid;
      end = display;
    }
  }

  return end;
}

// What a display's number is measured in: "" for none (a bare k is thousands,
// not a unit). Null when more digits follow, as in "1/16" or "1 : 4": the first
// number alone doesn't place the display on a scale.
function scaleOf(display) {
  const rest = display.replace(LEADING_NUMBER, "").trim();

  if (/\d/.test(rest)) return null;

  return unitKind(rest) ?? rest.toLowerCase().replace(/^k$/, "");
}

// Half the last digit a display shows, in the compare units: 0.005 for "1.00",
// 5 for "3.00 kHz". A number no further than this from an end is that end, so
// 1.004 on a param ending at "1.00" is still 1. The hair more is float noise.
function halfLastDigit(display) {
  const decimals = LEADING_NUMBER.exec(display)?.[2].split(".")[1]?.length ?? 0;
  const digit = 10 ** -decimals * unitScale(splitDisplay(display)?.unit ?? "");

  return digit / 2 + digit * 1e-9;
}

function closest(samples, shown, target) {
  let best = null;

  shown.forEach((n, i) => {
    if (n != null && (best == null || isCloser(n, best.number, target))) {
      best = { ...samples[i], number: n };
    }
  });

  return best;
}

// Whether `a` is closer to the target than `b`. Two numbers on one side of it
// are compared directly: from a huge target (1e16) their distances round to the
// same float.
function isCloser(a, b, target) {
  if (a <= target && b <= target) return a > b;
  if (a >= target && b >= target) return a < b;

  return Math.abs(a - target) < Math.abs(b - target);
}

// Say what the param does show, so the next try can use it.
function noMatch(samples, wanted) {
  const seen = [];

  for (const { display } of samples) {
    const text = display.trim();

    if (text && !seen.includes(text)) seen.push(text);
    if (seen.length >= HINT_TEXTS) break;
  }

  return `nothing displays as "${wanted}"; it shows values like ${seen.join(", ")}`;
}

let nameShown = null; // what the name row last showed
let nameWatcher = null; // observes this device's name

// vst~ restores the plug-in after a Set reload or duplicate, but not its name.
// The device is named after the plug-in when it loads, and the Set keeps that.
// The name counts as the plug-in's only while it still fits the file vst~
// reports, so a name the user typed over it doesn't pass for the plug-in.
function nameDevice(label) {
  lookUp("this_device", (api) => api.set("name", label));
}

// The device was renamed (also called once when observing starts).
function onDeviceName(args) {
  if (args[0] !== "name") return;

  showName(pluginName());
}

function deviceName() {
  if (!liveReady) return null;

  try {
    return lookUp("this_device", (api) => String(api.get("name")[0]));
  } catch {
    return null; // unknown: the name row then shows
  }
}

// The plug-in's name, from the load, else from what the Set kept.
function pluginName() {
  return state.plugin ?? storedName() ?? loadedFile();
}

// After a reload, vst~ knows only the file, so the name loaded with it is
// saved with the Set. The device name can't hold it: it may be renamed.
// "format", "path" and "sub" are what replugStored() loads it again with.
function saveName(name, { format, file, path, sub, id }) {
  try {
    const dict = new Dict();

    dict.set("name", name);
    dict.set("file", file);
    dict.set("format", format);
    if (path) dict.set("path", path);
    if (sub) dict.set("sub", sub);
    if (id != null) dict.set("id", id);
    this.patcher.getnamed("vstname").message("dictionary", dict.name);
  } catch (error) {
    post(`ppal-plugin-host: could not save the plug-in name: ${error}\n`);
  }
}

// Trusted only for the file it was saved with, or the plug-in replugStored()
// picked by id.
function storedName() {
  const stored = storedNameDict();
  const name = stored?.get("name");
  const known =
    stored?.get("file") === loadedFile() ||
    currentPathLoad()?.picked === true;

  return name && known ? String(name) : null;
}

function storedNameDict() {
  const stored = this.patcher.getnamed("vstname")?.getvalueof();

  // Nothing stored yet: pattr answers with a number, not a dict.
  return stored != null && typeof stored.get === "function" ? stored : null;
}

// The Open button (a live.text button, which sends bang): opens the
// plug-in's own window.
function openeditor() {
  outlet(0, "open");
}

// The name row in the device panel; no name means no plug-in. The device is
// named after the plug-in on load, so the row only shows a name that differs
// from the device's. "No plug-in loaded" always shows.
function showName(name) {
  const text = name ? String(name) : "No plug-in loaded";
  const hidden = !!name && text === deviceName();
  const shown = `${hidden ? "hidden" : "shown"} ${text}`;

  if (shown === nameShown) return;

  const row = this.patcher.getnamed("pluginname");

  if (row == null) return;

  nameShown = shown;
  row.message("set", text);
  row.hidden = hidden ? 1 : 0;
}

// "<prefix><file> <id>", and the id can be missing right after a load. So
// "Pro-Q 4" with no id reads like file "Pro-Q" with id 4: when the file this
// device loaded fits either reading, it wins. A plug-in loaded by path reads
// as its bare file name ("Serum2.vst3"), then the id it was picked by, if any.
function loadedFile() {
  const plug = loadedPlugin();
  const match = /^C74_\w+:\/(.*?)( -?\d+)?$/.exec(plug ?? "");

  if (match == null) {
    return plug == null
      ? null
      : plug.replace(/\.(vst3|vst|dll)( -?\d+)?$/i, "");
  }

  const known = storedNameDict()?.get("file");

  return known === `${match[1]}${match[2] ?? ""}` ? String(known) : match[1];
}

// After a Set reload or duplicate, vst~ restores the plug-in on its own.
function loadedPlugin() {
  const plug = this.patcher.getnamed("vst")?.getattr("currentplug");
  const name = Array.isArray(plug) ? plug.join(" ") : plug;

  return name ? String(name) : null;
}

// Read once: a device keeps its id when moved, to another track too, and a
// reload or duplicate runs a new script. An id read before Live's API is up is
// 0, so only a real one is kept.
let ownId = null;

function ownDeviceId() {
  if (ownId != null) return ownId;

  const id = String(lookUp("this_device", (api) => api.id));

  if (Number(id) > 0) ownId = id;

  return id;
}

// Max cuts a symbol at ~32,767 UTF-8 bytes. A UTF-16 unit is at most 3 bytes,
// so 10,000 units always fit.
const CHUNK_SIZE = 10000;

function reply(id, payload) {
  const json = JSON.stringify(payload);
  const chunks = [];
  let start = 0;

  while (start < json.length) {
    let end = Math.min(start + CHUNK_SIZE, json.length);
    const last = json.charCodeAt(end - 1);

    // Don't cut a surrogate pair: each half would arrive as U+FFFD.
    if (end < json.length && last >= 0xd800 && last <= 0xdbff) end--;

    chunks.push(json.slice(start, end));
    start = end;
  }

  messnamed(REPLY_CHANNEL, "plugin_host_response", id, ...chunks);
}
