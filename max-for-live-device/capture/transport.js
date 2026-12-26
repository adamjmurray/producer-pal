// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

function recording() {
  return !!(prop("record_mode") || prop("session_record"));
}

function snapshot() {
  checkDevice();
  return {
    setId,
    sampleRate,
    clock,
    tempo: prop("tempo"),
    numerator: prop("signature_numerator"),
    denominator: prop("signature_denominator"),
    position: prop("current_song_time"),
    startPosition: prop("start_time"),
    loop: !!prop("loop"),
    transport: !!prop("is_playing"),
    recording: recording(),
    active: !!job,
  };
}

function near(a, b) {
  return Math.abs(a - b) < 0.001;
}

function requireStopped() {
  if (recording() || prop("is_playing"))
    throw Error("Stop playback and recording before capture");
  if (prop("back_to_arranger"))
    throw Error("Return to Arrangement before capture");
}

function* seek(q) {
  live("live_set").set("current_song_time", q);
  job.seekPosition = q;
  for (let i = 0; i < 12; i++) {
    if (near(prop("current_song_time"), q)) return;
    yield;
  }
  throw Error("Live rejected seek");
}

// Correct a guessed bar using Live's meter map, including signature changes.
function* locate(bar, guess) {
  const seen = new Set();
  let q = guess;
  for (let i = 0; i < 18 && !seen.has(q); i++) {
    seen.add(q);
    yield* seek(q);
    const bbt = String(
      live("live_set").call("get_current_beats_song_time"),
    ).match(/\d+/g);
    if (bbt?.length !== 4) throw Error("Invalid Live beat time");
    const [actual, beat, sub, tick] = bbt.map(Number);
    const width = 4 / prop("signature_denominator");
    const length = width * prop("signature_numerator");
    if (actual === bar && beat === 1 && sub === 1 && tick === 1)
      return { q, width, length };
    const correction =
      (bar - actual) * length -
      (beat - 1) * width -
      (sub - 1) / 4 -
      (tick - 1) / 240;
    q = Math.max(0, Math.round((q + correction) * 32) / 32);
  }
  throw Error("Cannot verify bar " + bar + " in Live's meter map");
}

function* locateRange(m, env) {
  const nominal = (env.numerator * 4) / env.denominator;
  const first = yield* locate(m.bar, (m.bar - 1) * nominal);
  const off = (m.beat - 1) * first.width;
  if (!(off >= 0 && off < first.length))
    throw Error("Invalid beat for requested meter");
  const begin = first.q + off;
  let from = begin - (m.preQ || 0);
  if (m.preBars) {
    const pre = m.bar - m.preBars;
    from =
      pre > 0
        ? (yield* locate(pre, Math.max(0, first.q - first.length * m.preBars)))
            .q + off
        : 0;
  }
  const bars = [begin];
  let last = first;
  for (let i = 1; i <= m.bars; i++) {
    last = yield* locate(m.bar + i, last.q + last.length);
    bars.push(last.q + off);
  }
  const end = bars[bars.length - 1] + m.lengthQ;
  if (!(end > begin && end - begin <= 1024))
    throw Error("Invalid capture duration");
  yield* seek(begin);
  const tempo = prop("tempo");
  const numerator = prop("signature_numerator");
  const denominator = prop("signature_denominator");
  if (m.preSec) from = begin - (m.preSec * tempo) / 60;
  from = Math.max(0, Math.floor(from * 4) / 4);
  yield* seek(from);
  return {
    begin,
    end,
    from,
    bars,
    tempo,
    numerator,
    denominator,
    tail: m.tail,
  };
}

function startPlayback() {
  requireStopped();
  if (
    !near(prop("current_song_time"), job.range.from) ||
    // A stopped seek can move both markers in Live.
    (!near(prop("start_time"), job.env.startPosition) &&
      !near(prop("start_time"), job.seekPosition)) ||
    !!prop("loop") !== job.env.loop
  )
    throw Error("Transport changed while arming");
  verifyInputs();
  const song = live("live_set");
  if (job.env.loop) {
    song.set("loop", 0);
    job.disabledLoop = true;
  }
  song.set("start_time", job.range.from);
  song.call("start_playing");
  job.playAt = Date.now();
  job.owns = true;
}

function moved(s, now, q, bpm) {
  const expected =
    ((now - (s.prevAt ?? s.playAt)) * Math.max(s.bpm || bpm, bpm)) / 60000;
  const prev = s.prev ?? s.range.from;
  return q < prev - 0.05 || q - prev > expected + 0.3;
}

function playedThroughTail(now) {
  if (recording()) throw Error("Recording started during capture");
  if (!prop("is_playing")) {
    if (!job.firstClock && now - job.playAt < 250) return false;
    job.owns = false;
    throw Error("Playback interrupted");
  }
  const q = prop("current_song_time");
  const bpm = prop("tempo");
  if (moved(job, now, q, bpm)) {
    job.owns = false;
    throw Error("Playhead moved during capture");
  }
  job.bpm = bpm;
  job.prev = q;
  job.prevAt = now;
  if (
    clock.running &&
    (clock.flags & 18) === 18 &&
    Number.isFinite(clock.ppq)
  ) {
    job.firstClock ??= clock;
    job.lastClock = clock;
  } else if (job.firstClock || now - job.playAt > 250) {
    throw Error("Lost host clock");
  }
  if (q < job.range.end) return false;
  job.endAt ??= now;
  if (now - job.endAt < 250 + job.range.tail * 1000) return false;
  if (!job.lastClock || job.lastClock.ppq < job.range.end)
    throw Error("Incomplete host clock");
  return true;
}

// Live can stop after stop_playing returns. Wait before restoring the markers.
let pendingReturn;
function settle() {
  const s = pendingReturn;
  if (!s) return;
  if (recording() || prop("is_playing")) {
    if (recording() || Date.now() > s.until) {
      pendingReturn = null;
      throw Error("Transport still busy, check loop and markers");
    }
    return;
  }
  pendingReturn = null;
  const song = live("live_set");
  if (s.disabledLoop && !prop("loop")) song.set("loop", 1);
  const start = prop("start_time");
  const startOurs = near(start, s.seekPosition) || near(start, s.env.startPosition);
  const position = prop("current_song_time");
  const ownPosition = s.owns
    ? position >= s.stoppedAt - 0.001 && position - s.stoppedAt < 0.3
    : !s.playAt && near(position, s.seekPosition);
  if (ownPosition) song.set("current_song_time", s.env.position);
  if (startOurs || ownPosition) song.set("start_time", startOurs ? s.env.startPosition : start);
}

function restoreTransport() {
  if (job.returned) return;
  job.returned = true;
  if (recording()) throw Error("Recording active, check loop and markers");
  if (prop("is_playing")) {
    const q = prop("current_song_time");
    if (!job.owns || moved(job, Date.now(), q, prop("tempo")))
      throw Error("Playback changed, check loop and markers");
    job.stoppedAt = q;
    live("live_set").call("stop_playing");
  }
  pendingReturn = job;
  job.until = Date.now() + 500;
  settle();
}
