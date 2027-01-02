// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

// Analyzer device script, embedded in the device's v8.codebox. gen~ cuts its
// sums into pieces at the song's beats and says where in the song each was heard;
// this adds the pieces up into bars.
// Producer Pal reads a bar range over the plug-in host bus with op
// `listener_read`, and asks for the Keep Last setting with `listener_info`.
// Only the addressed device answers those. Every analyzer answers
// `listener_status`, which names no device. It ignores every other op, so
// nothing mistakes it for a plug-in host wrapper. The ops and the reply's
// `listener` keep the device's old name: 2.7.0 devices in saved Sets speak them.
//
// With Keep Last on, the device moves itself to the end of its chain whenever a
// device is added after it, so it hears the whole chain.

autowatch = 0;
inlets = 1;
outlets = 1;

const REPLY_CHANNEL = "ppal-plugin-host-res";
// One piece in the gen~ stats buffer: see the layout in analyzer.genexpr.
const STATS = 46;
const PEAK = 4;
const SAMPLE_RATE = 22;
// Eight counts of samples above -3, -6, ... -24 dBFS: 3 dB steps down to where
// a limiter or clipper ceiling is likely to sit. Counts add across bars.
const BINS = 38;
const BIN_COUNT = 8;
// How many loudness slices of about 100 ms the piece has; a gating window is
// four. The slices' peaks come after room for MAX_SLICES of them.
const SLICE_COUNT = 23;
const SLICES_AT = 64;
const MAX_SLICES = 64;
// Where in the song a piece starts and ends (beats), whether that is certain,
// whether the transport ran, which start of it, and the sample counter at its end.
const START = 46;
const END = 47;
const CERTAIN = 48;
const HEARD = 49;
const TRANSPORT_RUN = 50;
const ENDED_AT = 51;
// The buffer's header: how many pieces gen~ has written, its running sample
// counter (it wraps), and whether it hears the transport run.
const WRITTEN = 0;
const COUNTER = 1;
const RUNNING = 2;
const COUNTER_WRAP = 1048576;
// Where the pieces are: the last PIECES of them, each in its own stretch.
const PIECES_AT = 8;
const PIECE_SIZE = 192;
const PIECES = 64;
// Long enough for them all down to a 32 kHz sample rate.
const BUFFER_MS = 400;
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
// After a stop, look this often for gen~ to have heard it too. A buffer of audio
// can take 46 ms, plus any latency ahead of the device.
const SETTLE_MS = 8;
// With the counter standing still for this many looks, no audio runs (the device
// is off), so there is nothing to wait for.
const STILL_LOOKS = 15;
// Pieces further apart than this (beats) aren't one stretch: a loop wrapped, or
// the playhead was moved. A tempo change shifts the ramp by less.
const JOIN_BEATS = 0.1;
// A play with an end can run past it by up to 30 ms with a large audio buffer. A
// last piece this short (seconds), and under half a beat, isn't the bar's.
const SCRAP = 0.1;
// K-weighting boosts nothing by more than this (its shelf's 4 dB, as power).
const K_GAIN = 2.52;
// The most latency (samples) gen~ has room to allow for.
const MAX_LATE = 96000;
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
// Where the mid and side power below 150 Hz, up to 5 kHz and above start.
const WIDTHS = [15, 17, 19];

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
let playing = false;
// The bar Live last reported, which can be a moment behind the audio.
let currentBar = null;
// The song time (beats) at the last update; a jump back is a loop wrap.
let lastBeats = 0;
// A jump back under this is jitter, not a loop wrap: no loop is that short.
const MIN_WRAP_BEATS = 0.1;
// What Live said of the bars that ended, until they are filed: { bar, slot, chain,
// old }, `old` when it was in a play before this one. Live's report of a bar comes
// a moment before or after gen~'s last piece of it.
let reports = [];
// Whether the bar Live is still in is filed already, its report to come.
let filedAhead = false;
// The transport start the last piece was heard in, as gen~ counts them, on top of
// those from before gen~ last started over.
let lastRun = 0;
let runsBefore = 0;
// The last start before this play.
let runBeforePlay = 0;
// A start with pieces still to come that can't be told apart into bars: the meter
// has changed since.
let staleRun = null;
// How many of gen~'s pieces are read, and the bar they are adding up to.
let piecesRead = 0;
let open = null;
// Where the last piece ended, to tell whether the next carries on from it.
let lastEnd = null;
// The next piece spans a gap in the audio, or a change of meter: it isn't filed.
let skipNext = false;
// The bar being heard lacks a moment that nothing would show: it isn't filed.
let dropBar = false;
// The wait for gen~ to hear a stop, held while it lasts: Max never runs a Task
// that is garbage collected first.
let settling = null;
let sent = {};
let flushes = 0;
// The meter bars are counted in: the Set's, except from a stop until the last bar
// is filed. A stop can put the playhead back under another meter.
let meter = { numerator: 4, denominator: 4 };
// When Live last reported the song time (ms), to tell when it was stuck; null until
// it does in this play.
let lastTimeAt = null;
const STUCK_MS = 250;
// Whether there is more latency ahead than gen~ can allow for.
let tooLate = false;
let songApi = null;
let timeApi = null;
let playApi = null;
let meterApis = [];
let activeApi = null;
// Every observing LiveAPI stays referenced here: Max stops calling back once
// one is garbage collected.
let slotApi = null;
let slotTrack = null;
let slot = NO_SLOT;
let barSlot = NO_SLOT;
// Keep Last: the toggle's varname on the device face, and a Global shared by
// every analyzer holding their device ids, so each can tell the others from
// other devices even after a rename.
const KEEP_LAST = "keeplast";
// The old name stays, or this device and a 2.7.0 one in a chain miss each other.
const REGISTRY = "ppal-listener-ids";
const MAX_AUDIO_EFFECT = "MxDeviceAudioEffect";
let devicesApi = null;
// The id of the chain being watched. An id, not a path: a path changes when
// tracks shift, which would restart the watch and drop the next add.
let devicesParent = null;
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
  meterApis = ["signature_numerator", "signature_denominator"].map((name) => {
    const api = new LiveAPI(onMeter, "live_set");

    api.property = name;

    return api;
  });
  activeApi = new LiveAPI(onActive, "this_device");
  activeApi.property = "is_active";
  watchSlot();
  register();
  readMeter();
  tuneAudio();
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

  // What isn't filed yet was heard on the old chain, or maybe was.
  if (playing) dropHeard();

  devicesParent = parent;
  deviceCount = null;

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
  tuneAudio();

  if (!rose || !keepLast() || !deviceAfter(ids)) return;

  // Live refuses changes made inside an observer callback.
  moveTask = new Task(moveToEnd);
  moveTask.schedule(0);
}

// Whether a device other than an analyzer sits after this one.
function deviceAfter(ids) {
  const at = ids.indexOf(ownId);

  if (at < 0) return false;

  const analyzers = analyzerIds();

  return ids.slice(at + 1).some((id) => !analyzers.includes(id));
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

// The device ids of the analyzers that still exist. A saved Set's ids can
// come back as other devices, so each must be a Max audio effect.
function analyzerIds() {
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
  writeIds([...new Set([...analyzerIds(), ownId])]);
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
  return (meter.numerator * 4) / meter.denominator;
}

function readMeter() {
  const was = beatsPerBar();

  meter = {
    numerator: Number(songApi.get("signature_numerator")[0]) || 4,
    denominator: Number(songApi.get("signature_denominator")[0]) || 4,
  };

  // Nothing of this play is heard yet: what comes next can be the end of the last.
  if (lastRun === runBeforePlay && beatsPerBar() !== was) staleRun = lastRun;
}

function barAt(beats) {
  return Math.floor(beats / beatsPerBar() + 1e-9);
}

function onPlaying(args) {
  if (args[0] !== "is_playing") return;

  const now = Number(args[1]) === 1;

  if (now && !playing) {
    const unsettledFrom = settling == null ? null : runBeforePlay;

    // What the last play still had to file, by its own meter.
    readPieces(true);
    for (const report of reports) report.old = true;
    runBeforePlay = lastRun;
    readMeter();
    watchSlot();
    watchDevices();
    playing = true;
    lastTimeAt = null;
    lastBeats = Number(songApi.get("current_song_time")[0]);
    currentBar = barAt(lastBeats);
    filedAhead = false;
    barSlot = slot;
    dropBar = false;

    // Its last bars may have been split in the wrong places too.
    if (tuneAudio() && unsettledFrom != null) forgetSince(unsettledFrom);
  } else if (!now && playing) {
    reportBar();
    playing = false;
    currentBar = null;
    settle();
  }
}

function onTime(args) {
  if (args[0] !== "current_song_time" || !playing) return;

  const beats = Number(args[1]);
  const bar = barAt(beats);
  // A jump back inside the bar is a loop wrap: the end of that pass.
  const wrapped = bar === currentBar && beats < lastBeats - MIN_WRAP_BEATS;

  lastBeats = beats;
  lastTimeAt = Date.now();

  if (currentBar != null && (bar !== currentBar || wrapped)) {
    // One lookup for both watches.
    const parent = readParent();

    reportBar(parent);
    currentBar = bar;
    watchSlot(parent);
    barSlot = slot;
  }

  readPieces();
}

// The bars are counted differently from here. What was heard before is filed by the
// old meter: this comes right after the change, unless Live was stuck, and then
// there is no telling what was heard under which.
function onMeter(args) {
  if (!String(args[0]).startsWith("signature_") || buffer == null) return;

  // The stop itself can change it: the last bar is still to be filed.
  if (settling != null && !playing) return;

  if (playing) {
    if (Number(songApi.get("is_playing")[0]) !== 1) return;

    // With no song time yet, it is the meter this play started in.
    if (lastTimeAt != null) {
      if (Date.now() - lastTimeAt > STUCK_MS) dropHeard();
      else readPieces();

      open = null;
    }
  }

  readMeter();
  sendDivision();

  if (playing) currentBar = barAt(lastBeats);
}

// Off, gen~ stands still. Back on, its delays still hold the song of before.
function onActive(args) {
  if (args[0] !== "is_active" || Number(args[1]) !== 1) return;

  if (playing) dropHeard();

  send("flush", ++flushes);
}

// Forget what isn't filed yet, and the piece gen~ is hearing.
function dropHeard() {
  piecesRead = piecesWritten();
  open = null;
  reports = [];
  skipNext = true;
}

// Tell gen~ how many pieces to cut a quarter note into, so that every bar ends on
// one.
function sendDivision() {
  send("div", Math.max(1, meter.denominator / 4));
}

// Tell gen~ that, and how late the audio reaches this device. Returns whether that
// changed.
//
// Live doesn't say when latency elsewhere in the Set does. If it did since a play
// started, there is no telling which of its bars were split right, so none is kept.
// Found just as one starts, only its first bar is lost: gen~ misses a moment of it,
// too little to show, but it can be the downbeat.
function tuneAudio() {
  const late = latencyAhead();

  tooLate = late > MAX_LATE;
  sendDivision();

  if (!send("late", Math.min(late, MAX_LATE))) return false;

  send("flush", ++flushes);

  if (!playing && settling == null) return true;

  // No older reading stands in for a bar that is lost here.
  for (const { bar } of [...reports, open ?? {}]) buckets.delete(bar);

  dropHeard();
  forgetSince(runBeforePlay);

  if (playing) {
    dropBar = true;
    buckets.delete(currentBar);
  }

  return true;
}

// Forget the bars heard after this start of the transport.
function forgetSince(run) {
  for (const [bar, sums] of buckets) {
    if (sums[RUN] > run) buckets.delete(bar);
  }
}

// How many samples late the audio reaches this device. Live doesn't hold back the
// ramp or the song position to match. It is the latency of the devices before it,
// in its chain and before each rack it is in, and on a track that others feed,
// the longest delay among those.
function latencyAhead() {
  const path = lookUp("this_device", (api) => String(api.unquotedpath));
  let total = 0;

  for (const { 1: at, index } of path.matchAll(/ devices (\d+)/g)) {
    total += chainLatency(path.slice(0, index), Number(at));
  }

  return total + feedLatency(path.split(" devices ")[0]);
}

// The latency of a chain's first devices, or of all of them.
function chainLatency(path, count = childCount(path, "devices")) {
  let total = 0;

  for (let i = 0; i < count; i++) {
    total += deviceLatency(`${path} devices ${i}`);
  }

  return total;
}

// A rack says 0 whatever is in it. Live holds its other chains back to the slowest.
function deviceLatency(path) {
  const { own, chains } = lookUp(path, (api) => ({
    own: Number(api.get("latency_in_samples")?.[0]) || 0,
    chains:
      Number(api.get("can_have_chains")?.[0]) === 1
        ? Number(api.getcount("chains")) || 0
        : 0,
  }));
  let slowest = own;

  for (let i = 0; i < chains; i++) {
    slowest = Math.max(slowest, chainLatency(`${path} chains ${i}`));
  }

  return slowest;
}

// The longest delay among the tracks that feed one: a group's own tracks, every
// track for a return, and returns too for main.
function feedLatency(track) {
  const main = track === "live_set master_track";
  const isReturn = track.startsWith("live_set return_tracks");

  if (!main && !isReturn && !isGroup(track)) return 0;

  // A large Set has many devices: look up each once, and only those that count.
  const tracks = trackList("tracks").map((path) => ({
    path,
    ...lookUp(path, (api) => ({
      id: String(api.id),
      group: String(api.get("group_track")[1]),
      devices: Number(api.getcount("devices")) || 0,
    })),
  }));
  const longest = (some) => Math.max(0, ...some.map(delay));
  const inGroup = (id) => tracks.filter(({ group }) => group === id);
  const delay = ({ id, path, devices }) =>
    chainLatency(path, devices) + longest(inGroup(id));

  if (!main && !isReturn) {
    return longest(inGroup(tracks.find(({ path }) => path === track)?.id));
  }

  const all = longest(tracks.filter(({ group }) => group === "0"));

  if (isReturn) return all;

  return all + Math.max(0, ...trackList("return_tracks").map((path) => chainLatency(path)));
}

function trackList(list) {
  const count = childCount("live_set", list);

  return Array.from({ length: count }, (_, i) => `live_set ${list} ${i}`);
}

function isGroup(track) {
  return lookUp(track, (api) => Number(api.get("is_foldable")[0]) === 1);
}

function childCount(path, list) {
  return lookUp(path, (api) => Number(api.getcount(list)) || 0);
}

function send(name, value) {
  if (sent[name] === value) return false;

  sent[name] = value;
  host.getnamed("dsp").message(name, value);

  return true;
}

// Note what Live says of the bar that just ended. Which slot played and which
// chain the device was in are known only from Live's reports.
function reportBar(parent) {
  watchDevices(parent);

  // Filed already, with what was known then.
  if (!filedAhead) {
    reports.push({ bar: currentBar, slot: barSlot, chain: devicesParent });
  }

  filedAhead = false;
}

// What Live said of a bar, or what holds now if it hasn't reported it yet.
function takeReport(bar) {
  const at = reports.findIndex((report) => report.bar === bar);

  if (at >= 0) return reports.splice(0, at + 1).at(-1);

  filedAhead = bar === currentBar;

  // A bar Live never reported: it was stuck, and any slot may have played.
  return { slot: filedAhead ? barSlot : MIXED, chain: devicesParent };
}

// Look until gen~ has heard the transport stop, then file the bar it stopped in.
function settle() {
  const from = peek(COUNTER, 1)[0];
  let counter = null;
  let still = 0;

  settling = new Task(() => {
    const now = peek(COUNTER, 1)[0];

    still = now === counter ? still + 1 : 0;
    counter = now;

    const off = still >= STILL_LOOKS;

    // Playing again: the pieces show where one play ends and the next starts.
    if (playing) {
      settling = null;
      return;
    }

    // Behind latency, it may not even have heard the start yet.
    const heardAll =
      peek(RUNNING, 1)[0] !== 1 &&
      (now - from + COUNTER_WRAP) % COUNTER_WRAP >= sent.late;

    if (!off && !heardAll) {
      settling.schedule(SETTLE_MS);
      return;
    }

    try {
      readPieces();

      // Never heard to its end: gen~ will add whatever it hears next to it.
      if (off) {
        open = null;
        skipNext = true;
      }

      fileBar(true);
      readMeter();
      tuneAudio();
    } finally {
      settling = null;
    }
  });
  settling.schedule(SETTLE_MS);
}

// How many pieces gen~ has written. It counts from 0 again when it starts over.
function piecesWritten() {
  const written = peek(WRITTEN, 1)[0];

  if (written < piecesRead) {
    piecesRead = 0;
    runsBefore = lastRun;
  }

  return written;
}

// Read the pieces gen~ has finished since the last time, or only those of the play
// that has stopped: gen~ writes one for the silence before each start.
function readPieces(stopped = false) {
  if (buffer == null) return;

  const written = piecesWritten();

  // Too far behind, the oldest are overwritten.
  piecesRead = Math.max(piecesRead, written - PIECES + 1);

  while (piecesRead < written) {
    const at = PIECES_AT + (piecesRead % PIECES) * PIECE_SIZE;
    const piece = peek(at, PIECE_SIZE);

    if (stopped && piece[HEARD] !== 1) {
      fileBar(true);
      return;
    }

    // Count it first: filing a bar can find the device moved, which skips to the
    // last piece written. One more would look like gen~ had started over.
    piecesRead++;
    addPiece(piece);
  }
}

// Add one piece to the bar it was heard in.
function addPiece(piece) {
  const run = piece[TRANSPORT_RUN] + runsBefore;

  // From before a start of the transport.
  if (piece[HEARD] !== 1) {
    skipNext = false;
    fileBar(true);
    return;
  }

  if (run !== lastRun) {
    lastRun = run;
    reports = reports.filter(({ old }) => !old);
  }

  const skip = skipNext || run === staleRun;

  skipNext = false;

  const samples = piece[0];
  const scrap = samples < SCRAP * piece[SAMPLE_RATE];

  const [start, end] = [piece[START], piece[END]];
  // Cut by the division of another meter, before gen~ was told of this one.
  const crosses = barAt(start + 0.01) !== barAt(end - 0.01);

  if (skip || crosses || piece[CERTAIN] !== 1) {
    // A piece cut by another meter leaves a hole in its bar, unless it is a
    // sliver next to a jump. One with no certain position ends the bar like a
    // jump: a loop whole beats long, between beats, wraps inside such a piece,
    // and the beats before it were heard right.
    if (skip || (crosses && !scrap)) open = null;
    fileBar(true);
    return;
  }

  const bar = barAt((start + end) / 2);
  const joined = lastEnd != null && Math.abs(start - lastEnd) < JOIN_BEATS;

  if (open != null && (!joined || open.bar !== bar)) fileBar(!joined);

  open ??= { bar, pieces: [], run };
  open.pieces.push(limitRinging(piece));
  open.endedAt = Date.now() - msSince(piece[ENDED_AT], piece[SAMPLE_RATE]);
  open.scrap = scrap && (end - start) * sent.div < 0.5;
  lastEnd = end;

  // The bar's last line: don't wait for the next piece to file it.
  if (end > (bar + 1) * beatsPerBar() - JOIN_BEATS / 10) fileBar(false);
}

// The filters ring on for a moment after a loud bar, into a quiet one. What one
// holds can't be more than the piece's own samples allow, so cut it down to that.
// Each on its own: a band that rings must not pull down the ones that don't.
function limitRinging(piece) {
  // Mid and side power add up to half of left plus right.
  const most = (piece[1] + piece[2]) / 2;

  BANDS.forEach((_, i) => {
    limitSum(piece, [BAND_MID + i, BAND_SIDE + i], most, BAND_CROSS + i);
  });

  for (const at of WIDTHS) limitSum(piece, [at, at + 1], most);

  limitSum(piece, [5, 6], 2 * most, 7);

  for (let i = 0; i < piece[SLICE_COUNT]; i++) {
    const peak = piece[SLICES_AT + MAX_SLICES + i];

    piece[SLICES_AT + i] = Math.min(
      piece[SLICES_AT + i],
      2 * peak * peak * K_GAIN,
    );
  }

  return piece;
}

// Scale two powers down to add up to no more than this, and their product sum
// with them.
function limitSum(piece, [a, b], most, product) {
  const sum = piece[a] + piece[b];

  if (sum <= most) return;

  for (const i of [a, b, product]) {
    if (i != null) piece[i] *= most / sum;
  }
}

// File the open bar, if enough of it was heard. `cut` when it ended before its
// last line: at a stop, a jump or a loop's end.
function fileBar(cut) {
  const ended = open;

  open = null;
  if (cut) lastEnd = null;
  if (ended == null) return;

  if (dropBar) {
    dropBar = false;
    buckets.delete(ended.bar);
    return;
  }

  if (cut && ended.scrap && ended.pieces.length > 1) ended.pieces.pop();

  // The device may have moved since Live's last report.
  if (playing && watchDevices()) return;

  const report = takeReport(ended.bar);

  if (!tooLate) store(ended, report);
}

// How long ago gen~ was at a count of its counter, in ms.
function msSince(count, rate) {
  const now = peek(COUNTER, 1)[0];

  return (((now - count + COUNTER_WRAP) % COUNTER_WRAP) * 1000) / rate;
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
  return Math.max(
    MIN_HEARD,
    barSeconds * Math.min(0.125, 0.5 / meter.numerator),
  );
}

function store({ bar, pieces, run, endedAt }, { slot: heardSlot, chain }) {
  const sums = new Array(STATS).fill(0);
  const slices = [];
  const slicePeaks = [];
  let beats = 0;

  for (const piece of pieces) {
    beats += piece[END] - piece[START];

    for (let i = 0; i < STATS; i++) {
      sums[i] =
        i === PEAK || i === SAMPLE_RATE
          ? Math.max(sums[i], piece[i])
          : sums[i] + piece[i];
    }

    const count = Math.min(piece[SLICE_COUNT], MAX_SLICES);
    const peaksAt = SLICES_AT + MAX_SLICES;

    slices.push(...piece.slice(SLICES_AT, SLICES_AT + count));
    slicePeaks.push(...piece.slice(peaksAt, peaksAt + count));
  }

  const rate = sums[SAMPLE_RATE];
  // The bar's full length, at the pace of what was heard of it.
  const length = (beatsPerBar() * sums[0]) / beats;

  if (!(sums[0] >= minSeconds(length / rate) * rate)) return;

  // The bar's full length and when it was heard ride along, so a read can
  // tell a partial bar and one heard before the mix changed.
  buckets.set(bar, [
    ...sums,
    length,
    endedAt,
    heardSlot,
    slices,
    run,
    chain,
    slicePeaks,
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

  // Producer Pal asks right after placing an analyzer: the chance to follow it.
  const moved = watchDevices();

  // Before the next play, not at its start: gen~ then has it from the first beat.
  // Once a stop is settled a read needs nothing new: that looked it up.
  if (moved || playing || settling != null || req.op === "listener_info") {
    tuneAudio();
  }

  reply(
    id,
    req.op === "listener_info"
      ? { success: true, listener: true, keepLast: keepLast() }
      : read(req),
  );
}

// Whether this analyzer has heard the transport stop and filed the last bar, so
// a caller can wait for that instead of guessing how long it takes.
function status() {
  return {
    success: true,
    listener: true,
    playing,
    filing: settling != null,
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
