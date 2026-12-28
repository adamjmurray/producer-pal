// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

// Listener device script, embedded in the device's v8.codebox. Whenever the
// transport runs, it files the gen~ sums under the bar they were measured in.
// Producer Pal reads a bar range over the plug-in host bus with op
// `listener_read`, and asks for the Keep Last setting with `listener_info`.
// Only the addressed device answers those. Every listener answers
// `listener_status`, which names no device. It ignores every other op, so
// nothing mistakes it for a plug-in host wrapper.
//
// With Keep Last on, the device moves itself to the end of its chain whenever a
// device is added after it, so it hears the whole chain.

autowatch = 0;
inlets = 1;
outlets = 1;

const REPLY_CHANNEL = "ppal-plugin-host-res";
// The gen~ stats buffer: see the layout in listener.genexpr.
const STATS = 46;
const PEAK = 4;
const SAMPLE_RATE = 22;
// Eight counts of samples above -3, -6, ... -24 dBFS: 3 dB steps down to where
// a limiter or clipper ceiling is likely to sit. Counts add across bars.
const BINS = 38;
const BIN_COUNT = 8;
// How many 100 ms loudness slices follow the stats; a gating window is four.
// The slices' peaks come after room for MAX_SLICES of them.
const SLICE_COUNT = 23;
const MAX_SLICES = 512;
// Long enough for the stats and both sets of slices at 44.1 kHz.
const BUFFER_MS = 40;
const WINDOW_SLICES = 4;
// Loudness gates (BS.1770): a window under the absolute gate, or this far
// under the average of the rest, is left out, so rests don't pull a part's
// loudness down.
const ABSOLUTE_GATE_LUFS = -70;
const RELATIVE_GATE_LU = 10;
// The spread of loudness: these percentiles of the 400 ms windows over the
// absolute gate. The relative gate is left out, since it cuts the quiet end.
const SPREAD_PERCENTILES = [10, 50, 95];
// A slice this close to the highest slice peak (dB) counts as a top peak.
const TOP_PEAK_DB = 3;
// Where gen~ writes the number of the snap the buffer holds, after the slices.
const SNAP = 1070;
// gen~ copies its sums on its next audio block, up to 46 ms away with a large
// buffer, or never while the device is off. So after a snap, look for its number
// in the buffer this often, this many times.
const READ_DELAY_MS = 15;
const MAX_READS = 20;
// The gen~ measures the audio this late. Live reports a bar line or a start up to
// about 40 ms after it, and measuring on time then filed a downbeat's attack in
// the bar before. The cost: a bar's last moments (up to this long) count toward
// the next. listener.genexpr has the same number.
const MEASURE_LATE_MS = 60;
// A width band quieter than this (mean power, dB) has no width to report.
const SILENT_BAND_DB = -100;
const BANDS = [
  ["sub", 20, 60],
  ["bass", 60, 250],
  ["lmid", 250, 500],
  ["mid", 500, 2000],
  ["pres", 2000, 4000],
  ["bril", 4000, 6000],
  ["air", 6000, 20000],
];
// Where each band's sums start: mid power, side power, mid x side.
const BAND_MID = 8;
const BAND_SIDE = 24;
const BAND_CROSS = 31;

const host = this.patcher;
// bar index (0-based) -> [...sums, bar samples, heard at (ms), slot, slices,
// transport run, chain id, slice peaks]
const buckets = new Map();
const LENGTH = STATS;
const HEARD_AT = STATS + 1;
const SLOT = STATS + 2;
const SLICES = STATS + 3;
const RUN = STATS + 4;
const CHAIN = STATS + 5;
const SLICE_PEAKS = STATS + 6;
// A bar's slot: the Session clip slot playing on the track, NO_SLOT for none
// (the Arrangement, or a track with no slots), MIXED when it changed mid-bar.
const NO_SLOT = -1;
const MIXED = -2;
// A slot change this close to a bar line (share of the bar) belongs to the
// bar on its side: a quantized launch lands on the line, and the observer
// fires a moment before or after the playhead does.
const EDGE = 0.1;
let bufferName = null;
let buffer = null;
let ownId = null;
let snapCount = 0;
let playing = false;
let currentBar = null;
// The song time (beats) at the last update; a jump back is a loop wrap.
let lastBeats = 0;
// A jump back under this is jitter, not a loop wrap: no loop is that short.
const MIN_WRAP_BEATS = 0.1;
// Counts transport starts: which start a bar was heard in.
let transportRun = 0;
let songApi = null;
let timeApi = null;
let playApi = null;
// Every observing LiveAPI stays referenced here: Max stops calling back once
// one is garbage collected.
let slotApi = null;
let slotTrack = null;
let slot = NO_SLOT;
let barSlot = NO_SLOT;
// The scheduled read of the last snap, held until it is done: Max never runs a
// Task that is garbage collected first. While it waits, new snaps queue.
let pendingStore = null;
// After a stop, the snap that waits for the last of the late audio.
let pendingStop = null;
const queuedSnaps = [];

// Keep Last: the toggle's varname on the device face, and a Global shared by
// every listener holding their device ids, so each can tell the others from
// other devices even after a rename.
const KEEP_LAST = "keeplast";
const REGISTRY = "ppal-listener-ids";
const MAX_AUDIO_EFFECT = "MxDeviceAudioEffect";
let devicesApi = null;
// The id of the chain being watched. An id, not a path: a path changes when
// tracks shift, which would restart the watch and drop the next add.
let devicesParent = null;
// Whether the device changed chains during the bar being heard.
let barMoved = false;
// How many devices the parent held at the last report; null until the first.
let deviceCount = null;
let moveTask = null;
let localIds = [];
// The one object every lookup points afresh and clears after. A LiveAPI left
// on a path keeps a Live listener armed, and each one built costs Live until
// the device reloads; lookups run at every bar line, so they would pile up.
let probe = null;
const PARENT = "this_device canonical_parent";

function bang() {
  if (bufferName != null) return;

  bufferName = `ppal-listener-${Math.floor(Math.random() * 1e9)}`;
  host.newdefault(400, 20, "buffer~", bufferName, BUFFER_MS, 1);
  host.getnamed("dsp").message("stats", bufferName);
  buffer = new Buffer(bufferName);
  ownId = lookUp("this_device", (api) => String(api.id));
  songApi = new LiveAPI("live_set");
  playApi = new LiveAPI(onPlaying, "live_set");
  playApi.property = "is_playing";
  timeApi = new LiveAPI(onTime, "live_set");
  timeApi.property = "current_song_time";
  watchSlot();
  register();
  watchDevices();
}

// Watch the playing slot of the track the device is on now. It is checked
// again at every bar line, because the device can move: create-device loads
// it onto a temp track, then moves it to its target and deletes the temp.
function watchSlot(parent = readParent()) {
  const track = parent.path;

  if (track === slotTrack) return;

  slotTrack = track;
  retire(slotApi, () => (slotApi = null));
  slot = NO_SLOT;

  // Only a regular track has clip slots; main and return tracks don't.
  if (!track.startsWith("live_set tracks ")) return;

  // Only the current watch counts, in case a retired one still fires.
  const api = new LiveAPI((args) => api === slotApi && onSlot(args), track);

  slotApi = api;
  // Max reports the current slot as soon as the property is set.
  api.property = "playing_slot_index";
}

function onSlot(args) {
  if (args[0] !== "playing_slot_index") return;

  slot = Number(args[1]) >= 0 ? Number(args[1]) : NO_SLOT;

  if (!playing || currentBar == null || slot === barSlot) return;

  const beats = Number(songApi.get("current_song_time")[0]);
  const into = beats / beatsPerBar() - currentBar;

  // Near the end, the next bar takes the new slot when it starts.
  if (into < EDGE) barSlot = slot;
  else if (into <= 1 - EDGE) barSlot = MIXED;
}

// Watch the devices of the chain the device is in. Like the slot watch, it
// follows the device when it moves: create-device loads it onto a temp track,
// and the chain it left may never report again (the temp track is deleted), so
// it is checked from other events too, not only from the old watch. A new
// watch sets the count as it starts, so only a later add moves the device.
// Returns true when it started watching another chain.
function watchDevices({ id: parent } = readParent()) {

  // A device being deleted has no chain to watch.
  if (parent === devicesParent || parent === "0") return false;

  devicesParent = parent;
  deviceCount = null;
  barMoved = true;

  retire(devicesApi, () => (devicesApi = null));

  // Only the current watch counts, in case a retired one still fires. Watched
  // by id, so it follows the chain when tracks shift.
  const api = new LiveAPI(
    (args) => api === devicesApi && onDevices(args),
    `id ${parent}`,
  );

  devicesApi = api;
  // Max reports the current devices as soon as the property is set.
  api.property = "devices";

  return true;
}

// Move to the end only when the device count rose since the last report, and
// never on the first report after loading or watching a chain, which only
// sets that count. Undoing the move reloads the device, so a device that moved
// on every report would put itself back after each undo, and undo would never
// get past it.
function onDevices(args) {
  if (args[0] !== "devices") return;

  // The first report of a new watch comes from inside this call.
  if (watchDevices()) return;

  const ids = args
    .slice(1)
    .filter((x) => x !== "id")
    .map(String);
  const rose = deviceCount != null && ids.length > deviceCount;

  deviceCount = ids.length;

  if (!rose || !keepLast() || !deviceAfter(ids)) return;

  // Live refuses changes made inside an observer callback.
  moveTask = new Task(moveToEnd);
  moveTask.schedule(0);
}

// Whether a device other than a listener sits after this one.
function deviceAfter(ids) {
  const at = ids.indexOf(ownId);

  if (at < 0) return false;

  const listeners = listenerIds();

  return ids.slice(at + 1).some((id) => !listeners.includes(id));
}

function moveToEnd() {
  moveTask = null;

  if (!keepLast()) return;

  const [parent, ids] = lookUp(PARENT, (api) => [
    String(api.id),
    api
      .get("devices")
      .filter((x) => x !== "id")
      .map(String),
  ]);

  if (!deviceAfter(ids)) return;

  songApi.call("move_device", `id ${ownId}`, `id ${parent}`, ids.length);
  watchDevices();
}

// The Keep Last toggle; on when it can't be read, as it starts.
function keepLast() {
  const value = host.getnamed(KEEP_LAST)?.getvalueof();
  const on = Number(Array.isArray(value) ? value[0] : value);

  return value == null || Number.isNaN(on) || on !== 0;
}

// The device ids of the listeners that still exist. A saved Set's ids can
// come back as other devices, so each must be a Max audio effect.
function listenerIds() {
  const live = readIds().filter((id) =>
    lookUp(
      `id ${id}`,
      (api) =>
        String(api.id) === id &&
        api.get("class_name")[0] === MAX_AUDIO_EFFECT,
    ),
  );

  writeIds(live);

  return live;
}

// Point the probe at a path or "id N", read it, and clear it. Max ignores an
// "id N" sent to goto, so an id is assigned bare; a bad one leaves the cleared
// probe on nothing, id 0.
function lookUp(target, use) {
  const id = target.match(/^id (\d+)$/)?.[1];

  if (probe == null) probe = new LiveAPI(target);
  else if (id != null) probe.id = id;
  else probe.goto(target);

  try {
    return use(probe);
  } finally {
    probe.path = "";
  }
}

// The path and id of the track or chain the device is in now.
function readParent() {
  return lookUp(PARENT, (api) => ({
    path: String(api.unquotedpath),
    id: String(api.id),
  }));
}

// Stop a replaced watch: clearing its path disarms Live's listener, which
// garbage collection never does. Detach it first, so a report the clear
// sets off is ignored as a stale watch's.
function retire(api, detach) {
  detach();

  if (api != null) api.path = "";
}

function register() {
  writeIds([...new Set([...listenerIds(), ownId])]);
}

// Max calls this when the device is freed: leave the shared list.
function notifydeleted() {
  if (ownId != null) writeIds(readIds().filter((id) => id !== ownId));
}

function readIds() {
  const shared =
    typeof Global === "function" ? new Global(REGISTRY).ids : localIds;

  return String(shared ?? "")
    .split(",")
    .filter((id) => id !== "");
}

function writeIds(ids) {
  if (typeof Global === "function") new Global(REGISTRY).ids = ids.join(",");
  else localIds = ids;
}

function beatsPerBar() {
  const num = Number(songApi.get("signature_numerator")[0]) || 4;
  const den = Number(songApi.get("signature_denominator")[0]) || 4;

  return (num * 4) / den;
}

function barAt(beats) {
  return Math.floor(beats / beatsPerBar() + 1e-9);
}

function onPlaying(args) {
  if (args[0] !== "is_playing") return;

  const now = Number(args[1]) === 1;

  if (now && !playing) {
    // Soon after a stop, the snap that closes the stopped bar starts the new
    // sums too. Another would wait its turn and cut into the play.
    if (pendingStop != null) finishStop();
    else if (pendingStore == null) snapshot(null);

    transportRun++;
    lastBeats = Number(songApi.get("current_song_time")[0]);
    currentBar = barAt(lastBeats);
    watchSlot();
    watchDevices();
    barMoved = false;
    barSlot = slot;
  } else if (!now && playing) {
    closeStoppedBar();
    currentBar = null;
  }

  playing = now;
}

function onTime(args) {
  if (args[0] !== "current_song_time" || !playing) return;

  const beats = Number(args[1]);
  const bar = barAt(beats);
  // A jump back inside the bar is a loop wrap: the end of that pass.
  const wrapped = bar === currentBar && beats < lastBeats - MIN_WRAP_BEATS;

  lastBeats = beats;

  if (currentBar != null && bar === currentBar && !wrapped) return;

  // One lookup for both watches.
  const parent = readParent();

  closeBar(parent);
  currentBar = bar;
  watchSlot(parent);
  barSlot = slot;
}

// File the bar just heard.
function closeBar(parent) {
  snapshot(endBar(parent));
}

// The bar that just ended, as store() files it, or null when the device changed
// chains during it: that bar is part one track, part another. All of it is read
// now, not when the sums arrive: a change made meanwhile would then look older
// than the bar, and a new tempo would misjudge its length.
function endBar(parent) {
  watchDevices(parent);

  const tempo = Number(songApi.get("tempo")[0]) || 120;
  const seconds = (beatsPerBar() * 60) / tempo;
  const ended = {
    bar: currentBar,
    slot: barSlot,
    run: transportRun,
    chain: devicesParent,
    heardAt: Date.now(),
    seconds,
    minSeconds: minSeconds(seconds),
  };
  const moved = barMoved;

  barMoved = false;

  return moved ? null : ended;
}

// Close the bar a stop ended, once the last of the late audio is measured.
function closeStoppedBar() {
  const ended = endBar();
  const task = new Task(finishStop);

  pendingStop = { ended, task };
  task.schedule(MEASURE_LATE_MS);
}

function finishStop() {
  const { ended, task } = pendingStop;

  pendingStop = null;
  task.cancel();
  snapshot(ended);
}

// Close the running sums and file them under the bar endBar() gave. Null
// discards them (audio from before the transport started, or from no known bar).
//
// gen~ has one stats buffer, so a snap waits until the last one is read: a
// second snap would overwrite its sums first. A stop at endTime snaps a few ms
// after the bar line's snap, and that lost the last bar.
function snapshot(ended) {
  if (pendingStore != null) {
    queuedSnaps.push(ended);
    return;
  }

  // The sums run from the last snap gen~ took. If it missed one (the device was
  // off), they hold more than this bar, so they aren't filed.
  const sound = snapTaken();
  let reads = 0;

  snapCount++;
  host.getnamed("dsp").message("snap", snapCount);
  pendingStore = new Task(() => {
    reads++;

    const taken = snapTaken();

    if (!taken && reads < MAX_READS) {
      pendingStore.schedule(READ_DELAY_MS);
      return;
    }

    pendingStore = null;
    if (taken && sound && ended != null) store(ended);
    if (queuedSnaps.length > 0) snapshot(queuedSnaps.shift());
  });
  pendingStore.schedule(READ_DELAY_MS);
}

// Whether the buffer holds the sums of the last snap sent.
function snapTaken() {
  return buffer != null && peek(SNAP, 1)[0] === snapCount;
}

// Max gives one value as a bare number.
function peek(start, count) {
  const values = buffer.peek(1, start, count);

  return typeof values === "number" ? [values] : [...values];
}

// A bar heard for less than this (a stop, start or jump just past a bar line)
// isn't filed, so it doesn't replace what the bar held either. It is half a beat,
// or an eighth of the bar if that is less: a play of one beat loses some at its
// end. Never under MIN_HEARD: a stop can land that far into the next bar.
const MIN_HEARD = 0.15;

function minSeconds(barSeconds) {
  const beats = Number(songApi.get("signature_numerator")[0]) || 4;

  return Math.max(MIN_HEARD, barSeconds * Math.min(0.125, 0.5 / beats));
}

function store({ bar, slot: heardSlot, run, chain, heardAt, ...length }) {
  const sums = peek(0, STATS);
  const barSamples = length.seconds * sums[SAMPLE_RATE];

  if (!(sums[0] >= length.minSeconds * sums[SAMPLE_RATE])) return;

  const count = Math.min(sums[SLICE_COUNT], MAX_SLICES);
  const slicesAt = (start) => (count > 0 ? peek(start, count) : []);

  // The bar's full length and when it was heard ride along, so a read can
  // tell a partial bar and one heard before the mix changed.
  buckets.set(bar, [
    ...sums,
    barSamples,
    heardAt,
    heardSlot,
    slicesAt(STATS),
    run,
    chain,
    slicesAt(STATS + MAX_SLICES),
  ]);
}

function request(id, json) {
  let req;

  try {
    req = JSON.parse(json);
  } catch {
    return;
  }

  // Never start up from here: a request can reach a just-loaded device before
  // live.thisdevice says the Live API is ready, and a start-up then fails for
  // good. Until then it doesn't answer.
  if (ownId == null) return;

  if (req.op === "listener_status") {
    reply(id, status());
    return;
  }

  if (String(req.deviceId) !== ownId) return;
  if (req.op !== "listener_read" && req.op !== "listener_info") return;

  // Producer Pal asks right after placing a listener: the chance to follow it.
  watchDevices();
  reply(
    id,
    req.op === "listener_info"
      ? { success: true, listener: true, keepLast: keepLast() }
      : read(req),
  );
}

// Whether this listener has heard the transport stop and filed the last bar, so
// a caller can wait for that instead of guessing how long it takes.
function status() {
  return {
    success: true,
    listener: true,
    playing,
    filing: pendingStop != null || pendingStore != null,
  };
}

function reply(id, payload) {
  messnamed(REPLY_CHANNEL, "plugin_host_response", id, JSON.stringify(payload));
}

// Bars are 1-based like Live's display, and `to` is inclusive. With no `to`,
// it reads through the last measured bar. A `slot` reads that Session clip:
// the latest run of bars heard while it alone played. Bars heard on another
// chain, before the device was moved, aren't this track's: they read as
// unmeasured.
function read({ from, to, slot: asked }) {
  const all = [...buckets.keys()]
    .filter((b) => buckets.get(b)[CHAIN] === devicesParent)
    .sort((a, b) => a - b)
    .map((b) => b + 1);
  const slotOf = (bar) => buckets.get(bar - 1)[SLOT];
  const slots = [...new Set(all.map(slotOf))]
    .filter((s) => s >= 0)
    .sort((a, b) => a - b);
  let first;
  let last;
  let measured;

  if (asked != null) {
    measured = latestRun(all.filter((bar) => slotOf(bar) === Number(asked)));
    first = measured[0] ?? 1;
    last = measured.at(-1) ?? first;
  } else {
    first = Math.max(1, Math.floor(Number(from) || 1));
    last =
      to == null
        ? Math.max(first, all.at(-1) ?? first)
        : Math.floor(Number(to) || first);
    measured = all.filter((bar) => bar >= first && bar <= last);
  }

  const total = new Array(LENGTH + 1).fill(0);
  const times = [];

  for (const bar of measured) {
    const sums = buckets.get(bar - 1);

    times.push(sums[HEARD_AT]);

    for (let i = 0; i <= LENGTH; i++) {
      total[i] =
        i === PEAK || i === SAMPLE_RATE
          ? Math.max(total[i], sums[i])
          : total[i] + sums[i];
    }
  }

  const heard = measured.map((bar) => buckets.get(bar - 1));
  const base = {
    success: true,
    listener: true,
    range: [first, last],
    measuredBars: ranges(measured),
    allBars: ranges(all),
    // The bars of the latest launch, which aren't always the highest numbers.
    ...(all.length > 0 && { latestBars: ranges(latestRun(all)) }),
    slots,
    ...(all.length < buckets.size && { moved: true }),
    ...(asked != null && { slot: Number(asked) }),
  };

  if (measured.length === 0) return base;

  return {
    ...base,
    ...metrics(total),
    ...loudness(heard),
    ...spike(heard),
    firstHeardAt: Math.min(...times),
    lastHeardAt: Math.max(...times),
  };
}

// K-weighted loudness of the bars in LUFS, gated as BS.1770 has it: 400 ms
// windows stepped by a slice, leaving out those under the absolute gate and
// then those far under the average of the rest. With every window under the
// absolute gate, it is the loudness of them all. Also the spread of those
// windows' loudness, when two or more are over the absolute gate.
function loudness(bars) {
  const slices = bars.flatMap((b) => b[SLICES]);
  const mean = (xs) => xs.reduce((sum, x) => sum + x, 0) / (xs.length || 1);
  const lufs = (powers) => {
    const power = mean(powers);

    return power > 0 ? -0.691 + 10 * Math.log10(power) : -200;
  };
  const windows = [];

  for (let i = 0; i + WINDOW_SLICES <= slices.length; i++) {
    windows.push(mean(slices.slice(i, i + WINDOW_SLICES)));
  }

  if (windows.length === 0) windows.push(mean(slices));

  const audible = windows.filter((w) => lufs([w]) > ABSOLUTE_GATE_LUFS);
  const floor = lufs(audible) - RELATIVE_GATE_LU;
  const kept = audible.filter((w) => lufs([w]) > floor);

  const round = (x) => Math.round(x * 10) / 10;
  const levels = audible.map((w) => lufs([w])).sort((a, b) => a - b);

  return {
    lufs: round(lufs(kept.length > 0 ? kept : windows)),
    ...(levels.length >= 2 && {
      lufsSpread: SPREAD_PERCENTILES.map((p) => round(percentile(levels, p))),
    }),
  };
}

// How far the highest peaks stand over the level around them, in dB: high for
// brief spikes, low for sustained peaks. It is the median, over the slices whose
// peak is near the highest of all the bars, of slice peak minus slice level.
function spike(bars) {
  const powers = bars.flatMap((b) => b[SLICES]);
  const peaks = bars.flatMap((b) => b[SLICE_PEAKS]);
  const top = peaks.reduce((max, peak) => Math.max(max, peak), 0);
  const near = top * 10 ** (-TOP_PEAK_DB / 20);
  const crests = powers
    .map((power, i) => [power, peaks[i]])
    .filter(([power, peak]) => power > 0 && peak > 0 && peak >= near)
    // The power is left plus right: half is the mean of the two channels, so
    // hard-panned audio reads 3 dB higher than the same audio centered.
    .map(([power, peak]) => 20 * Math.log10(peak) - 10 * Math.log10(power / 2))
    .sort((a, b) => a - b);

  if (crests.length === 0) return {};

  return { spike: Math.round(percentile(crests, 50) * 10) / 10 };
}

// The p-th percentile of sorted values, interpolating between neighbours.
function percentile(sorted, p) {
  const at = ((sorted.length - 1) * p) / 100;
  const below = Math.floor(at);
  const above = Math.ceil(at);

  return sorted[below] + (sorted[above] - sorted[below]) * (at - below);
}

// One launch's worth of bars: of the bars heard in the latest transport start
// that has any of them, the last run of consecutive bar numbers. Bars heard in
// one start overwrite each other, so a loop is one run however often it wraps.
function latestRun(bars) {
  const runOf = (bar) => buckets.get(bar - 1)[RUN];
  const newest = Math.max(0, ...bars.map(runOf));
  const latest = bars.filter((bar) => runOf(bar) === newest);
  let start = latest.length - 1;

  while (start > 0 && latest[start - 1] === latest[start] - 1) start--;

  return latest.slice(Math.max(start, 0));
}

function metrics(t) {
  const n = t[0];
  const db = (p) => (p > 0 ? 10 * Math.log10(p) : -200);
  const round = (x, d = 1) => Math.round(x * 10 ** d) / 10 ** d;
  const corr = (xy, xx, yy) => (xx * yy > 0 ? xy / Math.sqrt(xx * yy) : 1);
  // Side vs mid in dB; null when there is no side (mono), "silent" when the
  // band holds nothing. With no mid (L and R cancel) it is the side level over
  // the -200 floor, far above any real mix.
  const width = (mid, side) => {
    if (db((mid + side) / n) < SILENT_BAND_DB) return "silent";

    return side > 0 ? round(db(side) - db(mid)) : null;
  };
  const peak = db(t[PEAK] * t[PEAK]);
  const rms = db((t[1] + t[2]) / (2 * n));
  // Mid + side is the mean of left and right power, so what cancels between the
  // sides still counts. A mono band reads its mid alone.
  const bandPow = BANDS.map((_, i) => t[BAND_MID + i] + t[BAND_SIDE + i]);
  const side = sideBands(t, n);
  const totalBand = bandPow.reduce((a, b) => a + b, 0);
  const abs = {};
  const rel = {};

  BANDS.forEach(([name], i) => {
    abs[name] = round(db(bandPow[i] / n));
    rel[name] = round(db(bandPow[i]) - db(totalBand));
  });

  const rate = t[SAMPLE_RATE] || 48000;

  return {
    seconds: round(n / rate, 1),
    fullSeconds: round(t[LENGTH] / rate, 1),
    peak: round(peak),
    crest: round(peak - rms),
    corr: round(corr(t[3], t[1], t[2]), 2),
    lowCorr: round(corr(t[7], t[5], t[6]), 2),
    width: {
      lo: width(t[15], t[16]),
      mid: width(t[17], t[18]),
      hi: width(t[19], t[20]),
    },
    absBands: abs,
    bands: rel,
    ...side,
    tilt: round(tilt(bandPow)),
    clipped: t[21],
    // Percent of samples above each level, -3 dBFS first.
    above: t.slice(BINS, BINS + BIN_COUNT).map((c) => round((100 * c) / n, 3)),
  };
}

// Each band's left and right level (dBFS) and their correlation. Left is mid +
// side and right is mid - side, so L = M + S + 2X and R = M + S - 2X, with X
// the band's mid x side sum.
function sideBands(t, n) {
  const db = (p) => (p > 0 ? 10 * Math.log10(p) : -200);
  const round = (x, d = 1) => Math.round(x * 10 ** d) / 10 ** d;
  const bandsL = {};
  const bandsR = {};
  const bandCorr = {};

  BANDS.forEach(([name], i) => {
    const m = t[BAND_MID + i];
    const s = t[BAND_SIDE + i];
    const x = t[BAND_CROSS + i];
    const l = m + s + 2 * x;
    const r = m + s - 2 * x;

    bandsL[name] = round(db(l / n));
    bandsR[name] = round(db(r / n));
    bandCorr[name] = l * r > 0 ? round((m - s) / Math.sqrt(l * r), 2) : 1;
  });

  return { bandsL, bandsR, bandCorr };
}

// Slope of band power per octave, dB per octave. Pink noise is 0.
function tilt(bandPow) {
  const xs = [];
  const ys = [];

  BANDS.forEach(([, lo, hi], i) => {
    if (!(bandPow[i] > 0)) return;
    xs.push(Math.log2(Math.sqrt(lo * hi)));
    ys.push(10 * Math.log10(bandPow[i] / Math.log2(hi / lo)));
  });

  if (xs.length < 2) return 0;

  const mx = xs.reduce((a, b) => a + b, 0) / xs.length;
  const my = ys.reduce((a, b) => a + b, 0) / ys.length;
  let num = 0;
  let den = 0;

  xs.forEach((x, i) => {
    num += (x - mx) * (ys[i] - my);
    den += (x - mx) ** 2;
  });

  return num / den;
}

function ranges(bars) {
  const out = [];

  for (const bar of bars) {
    const lastRange = out[out.length - 1];

    if (lastRange && lastRange[1] === bar - 1) lastRange[1] = bar;
    else out.push([bar, bar]);
  }

  return out.map(([a, b]) => (a === b ? `${a}` : `${a}-${b}`)).join(", ");
}
