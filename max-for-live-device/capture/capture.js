// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

autowatch = 0;
inlets = 1;
outlets = 2;

let ownId, setId, owner, job;
let engineOn = true;
let clock = {},
  expires = 0,
  capacity = 0,
  sampleRate = 0;
let draining = false;

function bang() {
  if (ownId) return;
  scoped(() => {
    ownId = Number(live("this_device").id);
    setId =
      Date.now() + "-" + ownId + "-" + Math.random().toString(36).slice(2);
  });
}

function reply(id, data) {
  messnamed(
    "ppal-plugin-host-res",
    "plugin_host_response",
    id,
    JSON.stringify({ success: !data.error, ...data }),
  );
}

function request(id, json) {
  let m;
  try {
    m = JSON.parse(json);
  } catch {
    return;
  }
  if (!ownId || String(m?.deviceId) !== String(ownId)) return;
  if (m.op === "capture_info") {
    reply(id, { capture: true });
    return;
  }
  if (m.op !== "capture") return;
  scoped(() => {
    try {
      dispatch(id, m);
    } catch (e) {
      if (job?.id === id) fail(e.message);
      else reply(id, { error: e.message });
    }
  });
}

function dispatch(id, m) {
  if (!m.owner) throw Error("Missing capture owner");
  const closing = pendingReturn?.cancel;
  const holder = owner ?? closing?.owner;
  if (m.action === "status") {
    reply(id, {
      ...snapshot(),
      active: !!(job || pendingReturn),
      owned: holder === m.owner,
    });
    return;
  }
  if (m.setId !== setId) throw Error("The Live Set or capture device changed");
  if (holder && holder !== m.owner)
    throw Error("Another client owns the capture device");
  if (m.action === "cancel" || m.action === "end") {
    if (closing) {
      closing.ids.push(id);
      return;
    }
    const cancel = {
      owner: m.owner,
      ids: [id],
      interrupted: job?.id,
      warnings: release(),
    };
    if (pendingReturn) pendingReturn.cancel = cancel;
    else replyRelease(cancel);
    return;
  }
  if (!Number.isFinite(m.deadline) || m.deadline <= Date.now())
    throw Error("Capture timed out");
  if (m.action === "arm") {
    arm(id, m);
  } else if (m.action === "start") {
    if (!job?.ready || job.playAt || job.armId !== m.armId)
      throw Error("Capture was not armed");
    job.id = id;
    job.deadline = m.deadline;
    startPlayback();
  } else {
    throw Error("Unknown capture action");
  }
}

function arm(id, m) {
  if (job || pendingReturn || draining) throw Error("Capture in progress");
  const env = snapshot();
  requireStopped();
  if (
    !/\/ppal-capture-[a-zA-Z0-9]{6}\/[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}\.wav$/.test(
      m.wavPath,
    )
  )
    throw Error("Invalid capture destination");
  if (
    !Number.isInteger(m.bar) ||
    m.bar < 1 ||
    m.bar > 200000 ||
    !Number.isInteger(m.bars) ||
    m.bars < 0 ||
    m.bars > 128 ||
    !Number.isFinite(m.tail) ||
    m.tail < 0 ||
    m.tail > 60
  )
    throw Error("Invalid capture range");
  owner = m.owner;
  const started = Date.now();
  job = {
    id,
    armId: String(id),
    env,
    started,
    deadline: m.deadline,
    idleMs: m.idleMs || 300000,
    wavPath: m.wavPath,
  };
  job.inputs = route(m.sources);
  job.routeMs = Date.now() - started;
  job.seek = locateRange(m, env);
}

function prepare(range) {
  const seconds = ((range.end - range.from) * 60) / range.tempo + range.tail;
  if (!(seconds > 0 && seconds <= 90))
    throw Error("Choose up to 90 seconds including preroll and tail");
  const size = Math.ceil(1.5 * seconds + 3) * 1000;
  if (capacity < size || capacity > size * 3) {
    capacity = size;
    outlet(1, "size", capacity);
  }
  outlet(1, "clear");
  job.range = range;
  job.readyAt = Date.now() + 80;
}

function tick(now) {
  if (now >= job.deadline) throw Error("Capture timed out");
  if (job.writing) {
    if (job.saved && !pendingReturn) complete();
    return;
  }
  if (!job.playAt) requireStopped();
  else checkDevice();
  if (job.seek) {
    const next = job.seek.next();
    if (!next.done) return;
    job.seek = null;
    prepare(next.value);
  }
  if (!job.ready && now >= job.readyAt) {
    verifyInputs();
    job.ready = true;
    outlet(0, 1);
    job.recordAt = Date.now();
    const id = job.id;
    job.id = null;
    reply(id, {
      ready: true,
      armId: job.armId,
      sampleRate,
      range: job.range,
      routeMs: job.routeMs,
      armMs: job.recordAt - job.started - job.routeMs,
      inputs: job.inputs.map(({ localId, ...entry }) => entry),
    });
    return;
  }
  if (!job.ready) return;
  if (now - job.recordAt >= capacity - 120)
    throw Error("Buffer full. Shorten the passage");
  if (!job.playAt || !playedThroughTail(now)) return;
  outlet(0, 0);
  verifyInputs();
  restoreTransport();
  job.writing = now;
  outlet(1, "writewave", job.wavPath);
}

function poll(unused, running, ppq, flags) {
  clock = { running, ppq, flags };
  if (!job && !pendingReturn && (!owner || Date.now() <= expires)) return;
  scoped(() => {
    const closing = pendingReturn?.cancel;
    try {
      settle();
      if (closing && !pendingReturn) replyRelease(closing);
      if (job) tick(Date.now());
      else if (owner && Date.now() > expires) report(release());
    } catch (e) {
      if (!closing) return fail(e.message);
      pendingReturn = null;
      closing.warnings.push(e.message);
      replyRelease(closing);
    }
  });
}

function replyRelease({ ids, interrupted, warnings }) {
  if (interrupted != null)
    reply(interrupted, { error: ["Capture cancelled", ...warnings].join(". ") });
  for (const id of ids) reply(id, { released: !warnings.length, warnings });
}

function flushed() {
  draining = false;
  if (job?.writing) job.saved = true;
}

function complete() {
  const done = job;
  job = null;
  expires = Date.now() + done.idleMs;
  reply(done.id, {
    complete: true,
    firstClock: done.firstClock,
    lastClock: done.lastClock,
    hostClock: clock,
    playMs: done.writing - done.playAt,
    writeMs: Date.now() - done.writing,
  });
}

function engineRate(rate) {
  if (rate === sampleRate) return;
  sampleRate = rate;
  if (job) scoped(() => fail("Audio sample rate changed"));
  if (rate) {
    // buffer~ retains its creation rate across DSP changes.
    outlet(1, "sr", rate);
    outlet(1, "size", 100);
    capacity = 0;
  }
}

function engineState(on) {
  engineOn = !!on;
  if (!engineOn && job) scoped(() => fail("Audio engine stopped"));
}

function release() {
  const warnings = [];
  if (job) {
    outlet(0, 0);
    try {
      restoreTransport();
    } catch (e) {
      warnings.push(e.message);
    }
    if (job.writing && !job.saved) draining = true;
    job = null;
  }
  releaseRoutes(warnings);
  owner = null;
  if (capacity && !draining) {
    outlet(1, "size", 100);
    capacity = 0;
  }
  return warnings;
}

function report(warnings) {
  for (const message of warnings) error("PPal Capture: " + message + "\n");
}

function fail(message) {
  const id = job?.id;
  const warnings = [message, ...release()];
  if (id != null) reply(id, { error: warnings.join(". ") });
  else report(warnings);
}
