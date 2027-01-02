#!/usr/bin/env node

// record-audio.mjs — record a passage of one track (or the Main mix) to an
// audio file, in real time, and print the path.
//
// One run, all through Producer Pal's REST API (port 3350, PPAL_PORT to
// override): add an audio track fed from the source track, arm only that track,
// record the range with ppal-playback's play-arrangement (record, startTime,
// endTime), check and read the take, then put back the arm states, the loop
// and the start position and delete the track. Every armed track records, so
// the user's armed tracks are disarmed for the run.
//
// The file stays where Live wrote it (the project's Samples/Recorded, or a Temp
// Project for an unsaved Set), in Live's Record file type and bit depth, which
// is why the path is read off the clip.
//
// Usage:
//   node record-audio.mjs --track "Bass" --start "1|1" --end "5|1"
//   node record-audio.mjs --track Main --start "9|1" --end "17|1"
//   node record-audio.mjs --track "Bass" --start "1|1" --end "5|1" --tap pre-fx
//
// Prints JSON on stdout: {"audio":"<path>","track":...,"tap":...,
// "start":...,"end":...}. Progress → stderr.

import { randomBytes } from "node:crypto";
import { realpathSync } from "node:fs";
import { fileURLToPath } from "node:url";

const PPAL_API = `http://localhost:${process.env.PPAL_PORT ?? 3350}/api/tools`;
// play-arrangement and wait-for-stop hold for the stop up to ~30 s inside this,
// and a cleanup call can queue behind such a hold, so cleanup calls get it too.
// Kept under 60 s so a Producer Pal older than 2.7.0 accepts it too.
const HOLD_TIMEOUT_MS = 55_000;
const TEMP_PREFIX = "PPAL-RECORD-TEMP-";
const TEMP_TRACK_RE = /^PPAL-RECORD-TEMP-[0-9a-f]{6}$/;
const TAPS = {
  "pre-fx": "Pre FX",
  "post-fx": "Post FX",
  "post-mixer": "Post Mixer",
};
const MAIN = "Main";
const PLAYBACK = "ppal-playback";
const READ_LIVE_SET = "ppal-read-live-set";
const READ_TRACK = "ppal-read-track";
const UPDATE_TRACK = "ppal-update-track";
// In quarter notes: how far the take's start may sit off --start, and how much
// shorter than the range it may be.
const TAKE_TOLERANCE = 0.05;
// Cleanup checks the stop up to this many times, this far apart (2 s in all).
const STOP_CHECKS = 20;
const STOP_CHECK_MS = 100;
const EXIT_CODES = { SIGINT: 130, SIGTERM: 143, SIGHUP: 129 };

const USAGE = `Usage: node record-audio.mjs --track <name> --start <bar|beat> --end <bar|beat> [options]

  --track <name>     track to record, or Main for the whole mix
  --start <bar|beat> where the recording starts, quoted: "1|1"
  --end <bar|beat>   where it stops, e.g. "5|1"
  --tap <where>      post-fx (default: after the track's devices, before its
                     fader), pre-fx (before its audio effects), or
                     post-mixer (after its fader and mute)
  --help, -h         show this help

Records in real time: it takes as long as the passage plus a few seconds.
Don't kill it mid-run. Prints {"audio": "<path>", ...} on stdout. Needs
Producer Pal running in Live.`;

/**
 * Read the command line.
 * @param {string[]} argv - Arguments after the script path.
 * @returns {{help: true} | {track: string, start: string, end: string, tap: string, tapGiven: boolean}}
 *   What to record.
 */
export function parseArgs(argv) {
  if (argv.includes("--help") || argv.includes("-h")) {
    return { help: true };
  }
  const known = new Set(["--track", "--start", "--end", "--tap"]);
  const values = {};
  for (let i = 0; i < argv.length; i++) {
    const name = argv[i];
    if (!known.has(name)) {
      throw new Error(`Unknown argument "${name}". Run with --help.`);
    }
    const value = argv[++i];
    if (value == null || value.startsWith("--")) {
      throw new Error(`Missing value for ${name}`);
    }
    values[name.slice(2)] = value;
  }
  for (const name of ["track", "start", "end"]) {
    if (values[name] == null) {
      throw new Error(`--${name} is required. Run with --help.`);
    }
  }
  const tap = values.tap ?? "post-fx";
  if (TAPS[tap] == null) {
    throw new Error(
      `--tap must be ${Object.keys(TAPS).join(", ")}; got "${tap}"`,
    );
  }
  const { track, start, end } = values;
  return { track, start, end, tap, tapGiven: values.tap != null };
}

/**
 * Record a range of one track and clean up after it, whatever happens.
 * @param {{track: string, start: string, end: string, tap: string, tapGiven: boolean}} opts -
 *   From parseArgs.
 * @param {{signal?: AbortSignal}} [options] - Abort to stop early (Ctrl-C);
 *   cleanup still runs.
 * @returns {Promise<{result: object, cleanupErrors: string[]}>} The JSON to
 *   print, and any cleanup step that failed.
 */
export async function recordAudio(opts, { signal } = {}) {
  const call = (tool, args, extra) => ppal(tool, args, { signal, ...extra });
  const before = await call(READ_LIVE_SET, {
    include: ["tracks", "recording"],
  }).catch((err) => {
    // An older Producer Pal rejects the `recording` include.
    if (err.message.includes("HTTP 400")) {
      throw new Error(
        "This Producer Pal can't report Arrangement Record. Update it to 2.7.0 or later.",
        { cause: err },
      );
    }
    throw err;
  });
  const existing = allTracks(before).filter((t) => TEMP_TRACK_RE.test(t.name));
  if (existing.length > 0) {
    throw new Error(
      `Another run may be using ${names(existing)}: wait for it to finish. ` +
        "If no run is active, it is a leftover: ask the user to check it and delete it, then run this again.",
    );
  }
  if (before.recordMode !== false) {
    throw new Error(
      before.recordMode === true
        ? "Arrangement Record is on. Let the take finish, or turn it off, then run this again."
        : "Can't read Arrangement Record, so can't tell whether a take is running.",
    );
  }
  refuseSessionClips(before);
  const source = resolveSource(opts.track, before);
  // Read before the first write: if it can't be read, it couldn't be put back.
  const startPosition = await readStartPosition(call);
  const run = {
    armed: allTracks(before).filter((t) => t.isArmed),
    startPosition,
    transportMayRun: false,
    restoreArms: false,
    loopTurnedOff: false,
    captureName: TEMP_PREFIX + randomBytes(3).toString("hex"),
    capture: null,
  };

  let result;
  let failure;
  try {
    run.capture = await call("ppal-create-track", {
      type: "audio",
      name: run.captureName,
    });
    result = await captureRange(call, opts, source, run, meterOf(before));
  } catch (err) {
    failure = err;
  }
  const cleanupErrors = await cleanUp(run);
  if (failure) {
    const also = cleanupErrors.map((e) => `\nCleanup also failed: ${e}`);
    throw new Error(failure.message + also.join(""), { cause: failure });
  }
  return { result, cleanupErrors };
}

/**
 * Route, arm, record and read the take. Everything here runs after the capture
 * track exists, so the caller cleans up after it.
 * @param {Function} call - ppal() bound to the run's abort signal.
 * @param {object} opts - From parseArgs.
 * @param {string} source - Input routing type: the track name, or Main.
 * @param {object} run - The run's state, which cleanup reads.
 * @param {{num: number, den: number}} meter - The song's time signature.
 * @returns {Promise<object>} The JSON to print.
 */
async function captureRange(call, opts, source, run, meter) {
  const { id } = run.capture;
  const tap = await routeFrom(call, id, source, opts);

  if (run.armed.length > 0) {
    process.stderr.write(`Disarming ${names(run.armed)} for the run…\n`);
    run.restoreArms = true;
    await call(UPDATE_TRACK, { id: ids(run.armed), arm: false });
  }
  await call(UPDATE_TRACK, { id, arm: true });
  const nowArmed = allTracks(await readSet(call)).filter((t) => t.isArmed);
  if (nowArmed.length !== 1 || String(nowArmed[0].id) !== String(id)) {
    throw new Error(
      `Expected only the capture track armed, but armed: ${names(nowArmed) || "none"}`,
    );
  }

  process.stderr.write(
    `Recording "${opts.track}" (${tap}) from ${opts.start} to ${opts.end}…\n`,
  );
  const { played, stoppedAt } = await recordRange(call, opts, run);
  const armed = played.armed ?? [];
  if (armed.length !== 1 || String(armed[0].id) !== String(id)) {
    throw new Error(
      `The recording ran on other armed tracks too: ${JSON.stringify(armed)}. ` +
        "Check them for new clips in the range (Undo in Live removes them).",
    );
  }

  const audio = await readTake(call, id, { opts, stoppedAt, meter });
  return { audio, track: opts.track, tap, start: opts.start, end: opts.end };
}

/**
 * Feed the capture track from the source, at the tap, with monitoring off so
 * the source isn't doubled on the main out.
 * @param {Function} call - ppal() for this run.
 * @param {string} id - Capture track id.
 * @param {string} source - Input routing type name.
 * @param {object} opts - From parseArgs.
 * @returns {Promise<string>} The input channel the take records from.
 */
async function routeFrom(call, id, source, opts) {
  const fresh = await call(READ_TRACK, {
    id,
    include: ["available-routings"],
  });
  const types = (fresh.availableInputRoutingTypes ?? []).map((t) => t.name);
  if (!types.includes(source)) {
    throw new Error(
      `"${source}" isn't an input an audio track can record from. Inputs: ${types.join(", ")}`,
    );
  }
  // ppal-update-track matches a routing name ignoring case and takes the
  // first, so a name that differs from another input only by case can't be
  // picked.
  const alike = types.filter((type) => sameName(type, source));
  if (alike.length > 1) {
    throw new Error(
      `Inputs ${JSON.stringify(alike)} differ only by case. ` +
        "Recording routes by name, so rename one to make it unique.",
    );
  }
  // Routing names are comma-separated per target, so a comma is escaped.
  await call(UPDATE_TRACK, {
    id,
    inputRoutingType: source.replaceAll(",", "\\,"),
  });

  const routed = await call(READ_TRACK, {
    id,
    include: ["routings", "available-routings"],
  });
  if (routed.inputRoutingType?.name !== source) {
    throw new Error(
      `The capture track records from "${routed.inputRoutingType?.name ?? "unknown"}", not "${source}"`,
    );
  }
  if (!Array.isArray(routed.availableInputRoutingChannels)) {
    throw new Error(`Cannot read input channels for "${source}"`);
  }
  const channels = routed.availableInputRoutingChannels.map((c) => c.name);
  const wanted = TAPS[opts.tap];
  const offered = channels.includes(wanted);
  if (!offered && opts.tapGiven) {
    throw new Error(
      `"${source}" has no ${wanted} input. Channels: ${channels.join(", ")}`,
    );
  }
  await call(UPDATE_TRACK, {
    id,
    ...(offered && { inputRoutingChannel: wanted }),
    monitoringState: "off",
  });
  const actual = await call(READ_TRACK, { id, include: ["routings"] });
  const kept = verifiedChannel(actual, source, offered ? wanted : null);
  if (offered) {
    return kept;
  }
  process.stderr.write(
    `Note: "${source}" offers no ${wanted}, so this records Live's own ` +
      `choice, ${kept}. Its mixer (fader, mute, solo) may apply.\n`,
  );
  return `${kept} (Live's choice: no ${wanted})`;
}

/**
 * @param {object} actual - Capture track after both routing writes.
 * @param {string} source - Expected input.
 * @param {string | null} wanted - Expected channel, or null for Live's choice.
 * @returns {string} The verified input channel.
 */
function verifiedChannel(actual, source, wanted) {
  const kept = actual.inputRoutingChannel?.name;
  if (
    actual.inputRoutingType?.name !== source ||
    typeof kept !== "string" ||
    !kept.trim() ||
    (wanted != null && kept !== wanted) ||
    actual.monitoringState !== "off"
  ) {
    throw new Error(
      `Expected capture track input "${source}" (${wanted ?? "Live's choice"}), monitoring off. ` +
        `Got "${actual.inputRoutingType?.name ?? "unknown"}" (${kept || "unknown"}), monitoring ${actual.monitoringState ?? "unknown"}.`,
    );
  }
  return kept;
}

/**
 * Record from start to end, and hold until the transport has stopped there.
 * @param {Function} call - ppal() for this run.
 * @param {object} opts - From parseArgs.
 * @param {object} run - The run's state; says whether cleanup must stop the
 *   transport or turn the loop back on.
 * @returns {Promise<{played: object, stoppedAt: string}>} The
 *   play-arrangement result, and where the stop landed, to the beat.
 */
async function recordRange(call, opts, run) {
  const args = {
    action: "play-arrangement",
    startTime: opts.start,
    endTime: opts.end,
    record: true,
  };
  const hold = { timeoutMs: HOLD_TIMEOUT_MS };
  let played;
  run.transportMayRun = true;
  try {
    played = await call(PLAYBACK, args, hold);
  } catch (err) {
    // Refused up front, nothing started: the loop would wrap before the end.
    if (!wouldLoopBack(err.message)) {
      throw err;
    }
    run.loopTurnedOff = true;
    played = await call(PLAYBACK, { ...args, loop: false }, hold);
  }

  let line = played.autoStop;
  while (typeof line === "string" && line.startsWith("playing")) {
    process.stderr.write(`Still recording: ${line}\n`);
    const waited = await call(PLAYBACK, { action: "wait-for-stop" }, hold);
    line = waited.autoStop;
  }
  const stoppedAt = /^stopped at (\S+)/.exec(line ?? "")?.[1];
  if (stoppedAt == null) {
    throw new Error(`The recording didn't stop at ${opts.end}: ${line}`);
  }
  run.transportMayRun = false;
  return { played, stoppedAt };
}

/**
 * Check the take covers the range, and read its file. Live writes the clip
 * just after the stop, so an empty read is retried briefly.
 * @param {Function} call - ppal() for this run.
 * @param {string} id - Capture track id.
 * @param {object} range - What was recorded.
 * @param {object} range.opts - From parseArgs.
 * @param {string} range.stoppedAt - Where the stop landed, to the beat.
 * @param {{num: number, den: number}} range.meter - The song's time signature.
 * @returns {Promise<string>} Absolute path of the recorded file.
 */
async function readTake(call, id, { opts, stoppedAt, meter }) {
  for (let attempt = 0; attempt < 20; attempt++) {
    const track = await call(READ_TRACK, {
      id,
      include: ["arrangement-clips"],
    });
    const clips = track.arrangementClips ?? [];
    if (clips.length > 1) {
      throw new Error(
        `Expected one take, but the recording made ${clips.length}`,
      );
    }
    const clip =
      clips.length === 1
        ? await call("ppal-read-clip", { id: clips[0].id, include: ["sample"] })
        : null;
    if (clip?.sampleFile) {
      await checkTakeSpan(call, clip, { opts, stoppedAt, meter });
      return clip.sampleFile;
    }
    await sleep(250);
  }
  throw new Error("The recording made no clip with a sample file");
}

/**
 * Fail unless the take starts at the start position and isn't shorter than
 * the range.
 * @param {Function} call - ppal() for this run.
 * @param {{path: string, arrangementLength: string}} clip - The take.
 * @param {object} range - As readTake's.
 * @param {object} range.opts - From parseArgs.
 * @param {string} range.stoppedAt - Where the stop landed, to the beat.
 * @param {{num: number, den: number}} range.meter - The song's time signature.
 */
async function checkTakeSpan(call, clip, { opts, stoppedAt, meter }) {
  // The run left the start position where the take began, spelled as Live
  // spells the clip's own position.
  const start = await readStartPosition(call);
  const clipStart = /\[([^\]]+)\]$/.exec(clip.path ?? "")?.[1];
  const from = positionInQuarters(start, meter);
  const at = positionInQuarters(clipStart, meter);
  const sameStart =
    from == null || at == null
      ? clipStart === start
      : Math.abs(at - from) <= TAKE_TOLERANCE;
  if (!sameStart) {
    throw new Error(`The take starts at ${clipStart}, not at ${start}`);
  }
  // --end may be a locator; the stop line is the end to the beat, or less.
  const to =
    positionInQuarters(opts.end, meter) ?? positionInQuarters(stoppedAt, meter);
  const length = lengthInQuarters(clip.arrangementLength, meter);
  if (from == null || to == null || length == null) {
    process.stderr.write(
      `Note: couldn't check the take's length (${clip.arrangementLength}).\n`,
    );
    return;
  }
  if (length < to - from - TAKE_TOLERANCE) {
    throw new Error(
      `The take is ${clip.arrangementLength} long, shorter than ${opts.start} to ${opts.end}`,
    );
  }
}

/**
 * Undo what the run changed, each step on its own so one failure doesn't skip
 * the rest. Never uses the run's abort signal: cleanup must run after Ctrl-C.
 * @param {object} run - The run's state.
 * @returns {Promise<string[]>} One line per step that failed.
 */
async function cleanUp(run) {
  const errors = [];
  const step = async (what, fn) => {
    try {
      await fn();
    } catch (err) {
      errors.push(`${what}: ${err.message}`);
    }
  };
  if (run.transportMayRun) {
    await step("stop the transport", async () => {
      await cleanupCall(PLAYBACK, { action: "stop" });
      await confirmStopped();
      run.transportMayRun = false;
    });
  }
  if (run.restoreArms) {
    await step(`re-arm ${names(run.armed)}`, async () => {
      if (run.transportMayRun) {
        throw new Error(
          "stop unconfirmed; check the transport before arming by hand",
        );
      }
      await rearm(cleanupCall, run.armed);
    });
  }
  if (run.loopTurnedOff) {
    await step("turn the arrangement loop back on", () =>
      cleanupCall(PLAYBACK, { action: "update-arrangement", loop: true }),
    );
  }
  await step(`move the start position back to ${run.startPosition}`, () =>
    cleanupCall(PLAYBACK, {
      action: "update-arrangement",
      startTime: run.startPosition,
    }),
  );
  // Last: until it is gone, another run refuses to start.
  await step(`delete the capture track "${run.captureName}"`, async () => {
    // A create that failed or was cut off may still have made the track.
    const id =
      run.capture?.id ??
      allTracks(await readSet(cleanupCall)).find(
        (t) => t.name === run.captureName,
      )?.id;
    if (id != null) {
      await cleanupCall("ppal-delete", { type: "track", id });
    }
  });
  return errors;
}

/**
 * Wait until Live reports the transport stopped and Arrangement Record off.
 * The stop reply only predicts the state, and a read right after it can still
 * show Live playing or recording for a few tens of ms, so this retries.
 * @returns {Promise<void>} Resolves once both read as stopped.
 */
async function confirmStopped() {
  let set;
  for (let attempt = 0; attempt < STOP_CHECKS; attempt++) {
    set = await cleanupCall(READ_LIVE_SET, { include: ["recording"] });
    if (!set.isPlaying && set.recordMode === false) {
      return;
    }
    // Missing means it can't be read, and waiting won't change that.
    if (set.recordMode == null) {
      break;
    }
    await sleep(STOP_CHECK_MS);
  }
  throw new Error(
    set.isPlaying
      ? "still playing"
      : "cannot confirm Arrangement Record is off",
  );
}

/**
 * A call for cleanup: no abort signal, and time to wait behind a hold.
 * @param {string} tool - Tool name.
 * @param {object} args - Tool arguments.
 * @returns {Promise<any>} The tool's result.
 */
function cleanupCall(tool, args) {
  return ppal(tool, args, { timeoutMs: HOLD_TIMEOUT_MS });
}

/**
 * Arm the tracks again and check they stayed armed: with Live's exclusive arm,
 * arming one can disarm another.
 * @param {Function} call - ppal() for cleanup.
 * @param {object[]} tracks - Tracks armed before the run.
 * @returns {Promise<void>} Resolves when all are armed again.
 */
async function rearm(call, tracks) {
  await call(UPDATE_TRACK, { id: ids(tracks), arm: true });
  const armedNow = new Set(
    allTracks(await readSet(call))
      .filter((t) => t.isArmed)
      .map((t) => String(t.id)),
  );
  const missed = tracks.filter((t) => !armedNow.has(String(t.id)));
  if (missed.length > 0) {
    throw new Error(`still disarmed: ${names(missed)}; arm them by hand`);
  }
}

/**
 * Read where the next play starts. No tool reports it without playing, but an
 * end at 1|1 is always refused up front, and the refusal names the position.
 * @param {Function} call - ppal() for this run.
 * @returns {Promise<string>} The start position, as bar|beat.
 */
async function readStartPosition(call) {
  let message;
  try {
    await call(PLAYBACK, { action: "play-arrangement", endTime: "1|1" });
  } catch (err) {
    message = err.message;
  }
  if (message == null) {
    // Not refused, so it played: stop it rather than go on from unknown state.
    await call(PLAYBACK, { action: "stop" });
  }
  const position = message == null ? null : startPositionFrom(message);
  if (position == null) {
    throw new Error(
      "Couldn't read the arrangement start position, so the run couldn't " +
        `put it back afterwards. Producer Pal answered: ${message ?? "it played"}`,
    );
  }
  return position;
}

/**
 * @param {string} message - The error from a play-arrangement whose endTime
 *   isn't after the start position.
 * @returns {string | undefined} The start position it names.
 */
export function startPositionFrom(message) {
  return /is not after the start position (\S+)/.exec(message)?.[1];
}

/**
 * @param {string} message - The error from a play-arrangement.
 * @returns {boolean} Whether it was refused because the loop would wrap first.
 */
export function wouldLoopBack(message) {
  return message.includes("send loop:false");
}

/**
 * Refuse when Session clips are playing or launching: recording stops them
 * and cancels queued launches, which the user may not want.
 * @param {object} set - ppal-read-live-set result with tracks.
 */
function refuseSessionClips(set) {
  const playing = allTracks(set).filter(
    (t) => t.playingSlotIndex != null || t.firedSlotIndex != null,
  );
  if (playing.length > 0) {
    throw new Error(
      `Session clips are playing on ${names(playing)}. Recording would stop ` +
        "them, and their sound wouldn't be in it. Stop them first " +
        "(ppal-playback stop-all-session-clips), then run this again.",
    );
  }
}

/**
 * Find the input routing name for the source. Routing goes by name, ignoring
 * case, so a name two tracks share can't be routed reliably.
 * @param {string} name - --track value.
 * @param {object} set - ppal-read-live-set result with tracks.
 * @returns {string} The input routing type to record from.
 */
function resolveSource(name, set) {
  const tracks = allTracks(set);
  const matches = tracks.filter((t) => sameName(t.name, name));
  const isMain = sameName(name, MAIN);
  if (isMain && matches.length === 0) {
    return MAIN;
  }
  if (matches.length === 1 && !isMain) {
    return matches[0].name;
  }
  if (matches.length === 0) {
    throw new Error(
      `No track named "${name}". Tracks: ${tracks.map((t) => t.name).join(", ")}, or Main for the whole mix`,
    );
  }
  const where = matches.map((t) => t.path).join(", ");
  throw new Error(
    `More than one track is named "${name}", ignoring case (${where}${isMain ? ", and the Main mix" : ""}). ` +
      "Recording routes by name, so rename one to make it unique.",
  );
}

/**
 * @param {string} a - A name.
 * @param {string} b - Another.
 * @returns {boolean} True when they match ignoring case, as routing names do.
 */
function sameName(a, b) {
  return String(a).toLowerCase() === String(b).toLowerCase();
}

/**
 * @param {object} set - ppal-read-live-set result.
 * @returns {{num: number, den: number}} Its time signature.
 */
function meterOf(set) {
  const [num, den] = String(set.timeSignature ?? "4/4")
    .split("/")
    .map(Number);
  return { num, den };
}

/**
 * @param {string | undefined} position - A plain bar|beat, e.g. "5|2.5".
 * @param {{num: number, den: number}} meter - The song's time signature.
 * @returns {number | null} Quarter notes from 1|1, or null for any other form.
 */
export function positionInQuarters(position, { num, den }) {
  const m = /^(\d+)\|(\d+(?:\.\d+)?)$/.exec(position ?? "");
  return m == null ? null : ((m[1] - 1) * num + (m[2] - 1)) * (4 / den);
}

/**
 * @param {string | undefined} length - A duration as the tools spell it:
 *   "2bar", "2bar+n/8", "n8.05/4", "n3/8d".
 * @param {{num: number, den: number}} meter - The song's time signature.
 * @returns {number | null} Quarter notes, or null for any other form.
 */
export function lengthInQuarters(length, { num, den }) {
  const m = /^(?:(\d+)bar)?(?:\+?n(\d*(?:\.\d+)?)\/(\d+)([dt])?)?$/.exec(
    length ?? "",
  );
  if (m == null || length === "") {
    return null;
  }
  const [, bars = 0, count, unit, modifier] = m;
  const mod = { d: 1.5, t: 2 / 3 }[modifier] ?? 1;
  const note = unit == null ? 0 : (Number(count || 1) * 4 * mod) / unit;
  return bars * num * (4 / den) + note;
}

/**
 * @param {Function} call - ppal() for this run.
 * @returns {Promise<object>} The Live Set with its tracks.
 */
function readSet(call) {
  return call(READ_LIVE_SET, { include: ["tracks"] });
}

/**
 * @param {object} set - ppal-read-live-set result with tracks.
 * @returns {object[]} Regular and return tracks.
 */
function allTracks(set) {
  return [...(set.tracks ?? []), ...(set.returnTracks ?? [])];
}

/**
 * @param {object[]} tracks - Tracks.
 * @returns {string} Their ids, comma-separated.
 */
function ids(tracks) {
  return tracks.map((t) => t.id).join(",");
}

/**
 * @param {object[]} tracks - Tracks.
 * @returns {string} Their names, quoted and comma-separated.
 */
function names(tracks) {
  return tracks.map((t) => `"${t.name}"`).join(", ");
}

/**
 * Call a Producer Pal tool over its REST API.
 * @param {string} tool - Tool name, e.g. READ_TRACK.
 * @param {object} args - Tool arguments.
 * @param {{signal?: AbortSignal, timeoutMs?: number}} [options] - Abort signal,
 *   and the server-side time limit for calls that hold or wait behind a hold.
 * @returns {Promise<any>} The tool's result.
 */
async function ppal(tool, args, { signal, timeoutMs } = {}) {
  const query = timeoutMs == null ? "" : `?timeoutMs=${timeoutMs}`;
  let res;
  try {
    res = await fetch(`${PPAL_API}/${tool}${query}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(args),
      signal,
    });
  } catch (err) {
    if (signal?.aborted) {
      throw new Error("Interrupted", { cause: err });
    }
    throw new Error(
      `Can't reach Producer Pal at ${PPAL_API} — is the device loaded in Live?`,
      { cause: err },
    );
  }
  if (!res.ok) {
    const body = await res.text();
    let error = body;
    try {
      error = JSON.parse(body).error ?? body;
    } catch {
      // Not JSON: keep the text.
    }
    throw new Error(`${tool} failed: HTTP ${res.status} ${error}`);
  }
  const { result, isError, warnings = [] } = await res.json();
  if (isError) {
    throw new Error(`${tool} failed: ${String(result)}`);
  }
  for (const w of warnings) {
    process.stderr.write(`${tool} warning: ${w}\n`);
  }
  return result;
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (opts.help) {
    console.log(USAGE);
    return;
  }
  // The first signal stops the run and cleans up; a second quits at once.
  const interrupt = new AbortController();
  const interrupted = { by: undefined };
  for (const signal of Object.keys(EXIT_CODES)) {
    process.on(signal, () => {
      if (interrupt.signal.aborted) {
        process.exit(EXIT_CODES[signal]);
      }
      interrupted.by = signal;
      process.stderr.write(
        "Interrupted: cleaning up, which can take up to 30 s. Interrupting " +
          "again skips it and leaves the Live Set changed.\n",
      );
      interrupt.abort();
    });
  }
  let run;
  try {
    run = await recordAudio(opts, { signal: interrupt.signal });
  } catch (err) {
    process.stderr.write(`Error: ${err.message ?? err}\n`);
    process.exit(failureExitCode(interrupted.by));
  }
  const { result, cleanupErrors } = run;
  process.stdout.write(JSON.stringify(result) + "\n");
  if (cleanupErrors.length > 0) {
    for (const e of cleanupErrors) {
      process.stderr.write(`Cleanup failed: ${e}\n`);
    }
    process.exitCode = 1;
  }
}

/**
 * The exit code for a failed run: the signal's own code when an interrupt
 * stopped it, so a caller can tell that from a failure.
 * @param {string} [interruptedBy] - The signal that stopped the run, if one did.
 * @returns {number} 130 for SIGINT, 143 for SIGTERM, 129 for SIGHUP, else 1.
 */
export function failureExitCode(interruptedBy) {
  return EXIT_CODES[interruptedBy] ?? 1;
}

if (isEntryPoint()) {
  try {
    await main();
  } catch (err) {
    process.stderr.write(`Error: ${err.message ?? err}\n`);
    process.exit(1);
  }
}

// Compare real paths: argv[1] may go through a symlink, and a file URL is
// percent-encoded (and /C:/... on Windows).
function isEntryPoint() {
  try {
    return (
      realpathSync(process.argv[1]) ===
      realpathSync(fileURLToPath(import.meta.url))
    );
  } catch {
    return false;
  }
}
