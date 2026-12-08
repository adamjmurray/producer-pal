// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

// Listener device script, embedded in the device's v8.codebox. Whenever the
// transport runs, it files the gen~ sums under the bar they were measured in.
// Producer Pal reads a bar range over the plug-in host bus with op
// `listener_read`. Only the addressed device answers, and it ignores every
// other op, so nothing mistakes it for a plug-in host wrapper.

autowatch = 0;
inlets = 1;
outlets = 1;

const REPLY_CHANNEL = "ppal-plugin-host-res";
// The gen~ stats buffer: see the layout in listener.genexpr.
const STATS = 23;
const PEAK = 4;
const SAMPLE_RATE = 22;
// The gen~ copies its sums on the next audio block; read after that.
const READ_DELAY_MS = 30;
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

const host = this.patcher;
const buckets = new Map(); // bar index (0-based) -> sums
let bufferName = null;
let buffer = null;
let ownId = null;
let snapCount = 0;
let playing = false;
let currentBar = null;
let songApi = null;
let timeApi = null;
let playApi = null;

function bang() {
  if (bufferName != null) return;

  bufferName = `ppal-listener-${Math.floor(Math.random() * 1e9)}`;
  host.newdefault(400, 20, "buffer~", bufferName, 2, 1);
  host.getnamed("dsp").message("stats", bufferName);
  buffer = new Buffer(bufferName);
  ownId = String(new LiveAPI("this_device").id);
  songApi = new LiveAPI("live_set");
  playApi = new LiveAPI(onPlaying, "live_set");
  playApi.property = "is_playing";
  timeApi = new LiveAPI(onTime, "live_set");
  timeApi.property = "current_song_time";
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
    snapshot(null);
    currentBar = barAt(Number(songApi.get("current_song_time")[0]));
  } else if (!now && playing) {
    snapshot(currentBar);
    currentBar = null;
  }

  playing = now;
}

function onTime(args) {
  if (args[0] !== "current_song_time" || !playing) return;

  const bar = barAt(Number(args[1]));

  if (currentBar == null) {
    snapshot(null);
    currentBar = bar;
  } else if (bar !== currentBar) {
    snapshot(currentBar);
    currentBar = bar;
  }
}

// Close the running sums. A null bar discards them (audio from before the
// transport started, or from no known bar).
function snapshot(bar) {
  snapCount++;
  host.getnamed("dsp").message("snap", snapCount);

  const task = new Task(() => store(bar));

  task.schedule(READ_DELAY_MS);
}

// A bar heard for less than this share of it (a stop, start or jump just past
// a bar line) isn't filed, and a replay this short doesn't replace one.
const MIN_SHARE = 0.25;

function store(bar) {
  if (bar == null || buffer == null) return;

  const sums = buffer.peek(1, 0, STATS);
  const tempo = Number(songApi.get("tempo")[0]) || 120;
  const barSamples = ((beatsPerBar() * 60) / tempo) * sums[SAMPLE_RATE];
  const old = buckets.get(bar);

  if (!(sums[0] >= barSamples * MIN_SHARE)) return;
  // The bar's full length and when it was heard ride along, so a read can
  // tell a partial bar and one heard before the mix changed.
  if (old == null || sums[0] > old[0] * MIN_SHARE) {
    buckets.set(bar, [...sums, barSamples, Date.now()]);
  }
}

function request(id, json) {
  let req;

  try {
    req = JSON.parse(json);
  } catch {
    return;
  }

  if (req.op !== "listener_read") return;

  bang();

  if (String(req.deviceId) !== ownId) return;

  reply(id, read(req));
}

function reply(id, payload) {
  messnamed(REPLY_CHANNEL, "plugin_host_response", id, JSON.stringify(payload));
}

// Bars are 1-based like Live's display, and `to` is inclusive. With no `to`,
// it reads through the last measured bar.
function read({ from, to }) {
  const all = [...buckets.keys()].sort((a, b) => a - b).map((b) => b + 1);
  const first = Math.max(1, Math.floor(Number(from) || 1));
  const last =
    to == null
      ? Math.max(first, all.at(-1) ?? first)
      : Math.floor(Number(to) || first);
  const measured = all.filter((bar) => bar >= first && bar <= last);
  const total = new Array(STATS + 1).fill(0);
  const times = [];

  for (const bar of measured) {
    const sums = buckets.get(bar - 1);

    times.push(sums[STATS + 1]);

    for (let i = 0; i <= STATS; i++) {
      total[i] =
        i === PEAK || i === SAMPLE_RATE
          ? Math.max(total[i], sums[i])
          : total[i] + sums[i];
    }
  }

  const base = {
    success: true,
    listener: true,
    range: [first, last],
    measuredBars: ranges(measured),
    allBars: ranges(all),
  };

  if (measured.length === 0) return base;

  return {
    ...base,
    ...metrics(total),
    firstHeardAt: Math.min(...times),
    lastHeardAt: Math.max(...times),
  };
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
  const bandPow = t.slice(8, 15);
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
    fullSeconds: round(t[STATS] / rate, 1),
    peak: round(peak),
    rms: round(rms),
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
    tilt: round(tilt(bandPow)),
    clipped: t[21],
  };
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
