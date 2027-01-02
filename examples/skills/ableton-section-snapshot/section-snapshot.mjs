#!/usr/bin/env node

// section-snapshot.mjs - save a bar range of the arrangement, see what changed
// since, and put it back. Everything goes through Producer Pal's REST API (port
// 3350, PPAL_PORT to override).
//
// Usage:
//   node section-snapshot.mjs save --start "33|1" --end "49|1"
//   node section-snapshot.mjs diff <snapshot folder>
//   node section-snapshot.mjs restore <snapshot folder>
//
// Prints JSON on stdout. Progress -> stderr.

import {
  existsSync,
  mkdirSync,
  readFileSync,
  realpathSync,
  writeFileSync,
} from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
  compareClips,
  matchTracks,
  mixerDiff,
  sameSample,
} from "./lib/compare.mjs";
import {
  clipsHaveScales,
  ppal,
  readAllClips,
  readClips,
  readSet,
  touches,
  withScale,
} from "./lib/live.mjs";
import { saidKey } from "./lib/past-the-end.mjs";
import { clear, restoreTrack } from "./lib/restore-clips.mjs";
import { findSample } from "./lib/samples.mjs";
import { barsAt, positionInQuarters } from "./lib/time.mjs";

const FORMAT = "ableton-section-snapshot";
const VERSION = 1;
const FILE = "section.json";
const SIGNALS = { SIGINT: 130, SIGTERM: 143, SIGHUP: 129 };

const USAGE = `Usage:
  node section-snapshot.mjs save --start <bar|beat> --end <bar|beat> [options]
  node section-snapshot.mjs diff <snapshot folder> [options]
  node section-snapshot.mjs restore <snapshot folder> [options]

save
  --start, --end      the section, quoted: --start "33|1" --end "49|1"
  --out <folder>      where to save (default: a new folder in
                      ./section-snapshots)

diff                  show what changed since. Changes nothing in Live.

restore               put the section's clips back. Saves the section as it is
                      now first, so a restore can be undone.
  --mixer             put volume, pan, mute and sends back too. They apply to
                      the whole song, not just the section.
  --set-renamed       restore even though the Set's name changed (Save As)
  --clear-new-tracks  also empty the section on tracks added since the save

diff and restore
  --tracks <a,b>      only these saved tracks (write a comma in a name as \\,)

Needs Producer Pal running in Live.`;

const OPTIONS = {
  save: { values: ["start", "end", "out"], flags: [] },
  diff: { values: ["tracks"], flags: [] },
  restore: {
    values: ["tracks"],
    flags: ["mixer", "clear-new-tracks", "set-renamed"],
  },
};

/**
 * Read the command line.
 * @param {string[]} argv - Arguments after the script path.
 * @returns {object} help, or the command with its folder and options.
 */
export function parseArgs(argv) {
  if (argv.length === 0 || argv.includes("--help") || argv.includes("-h")) {
    return { help: true };
  }
  const [command, ...rest] = argv;
  const known = OPTIONS[command];
  if (known == null) {
    throw new Error(`Unknown command "${command}". Run with --help.`);
  }
  const opts = { command };
  for (let i = 0; i < rest.length; i++) {
    const arg = rest[i];
    const name = arg.startsWith("--") ? arg.slice(2) : null;
    if (known.flags.includes(name)) {
      opts[name] = true;
    } else if (known.values.includes(name)) {
      const value = rest[++i];
      if (value == null || value.startsWith("--")) {
        throw new Error(`Missing value for ${arg}`);
      }
      opts[name] = value;
    } else if (name == null && command !== "save" && opts.folder == null) {
      opts.folder = arg;
    } else {
      throw new Error(`Unknown argument "${arg}". Run with --help.`);
    }
  }
  requireArgs(opts);
  if (opts.tracks != null) {
    opts.tracks = opts.tracks
      .split(/(?<!\\),/)
      .map((name) => name.replaceAll("\\,", ",").trim());
  }
  return opts;
}

function requireArgs(opts) {
  const required = opts.command === "save" ? ["start", "end"] : ["folder"];
  const missing = required.find((name) => opts[name] == null);
  if (missing != null) {
    const what = missing === "folder" ? "A snapshot folder" : `--${missing}`;
    throw new Error(`${what} is required. Run with --help.`);
  }
}

/**
 * Save a section to a folder.
 * @param {{start: string, end: string, out?: string, only?: string[]}} opts -
 *   From parseArgs. Only is set for an undo: the ids of the tracks the restore
 *   may change. All are saved, since matching tracks by name needs them.
 * @returns {Promise<object>} What was saved, and where.
 */
export async function save(opts) {
  const set = await readSet();
  const range = rangeOf(opts, set.meter);
  const clips = await readAllClips(set.tracks, set.meter, range);
  const tracks = set.tracks.map((track) => ({
    ...track,
    clips: clips.get(track.id).filter((c) => touches(c, range)),
  }));
  const dir = newFolder(opts, set);
  const { name, tempo, timeSignature, scale, buses } = set;
  const snapshot = {
    format: FORMAT,
    version: VERSION,
    savedAt: new Date().toISOString(),
    set: { name, tempo, timeSignature, scale },
    start: opts.start,
    end: opts.end,
    ...(opts.only && { only: opts.only }),
    tracks,
    buses,
  };
  writeFileSync(join(dir, FILE), JSON.stringify(snapshot, null, 1));
  const blind = tracks.flatMap((t) =>
    t.clips
      .filter((c) => c.muted || c.mutedNotes)
      .map((c) => `"${t.name}" at ${c.at}`),
  );
  return {
    snapshot: dir,
    start: opts.start,
    end: opts.end,
    tracks: tracks.filter((t) => t.clips.length > 0).length,
    clips: tracks.reduce((sum, t) => sum + t.clips.length, 0),
    ...(blind.length > 0 && { mutedSoOnlyFixableInPlace: blind }),
  };
}

function newFolder({ out, start, end }, set) {
  const stamp = new Date().toISOString().slice(0, 19).replaceAll(/[:T]/g, "-");
  const label = `${set.name || "Untitled"} ${start}-${end} ${stamp}`;
  const wanted = resolve(
    out ??
      join("section-snapshots", label.replaceAll(/[^\p{L}\p{N} ._-]/gu, "_")),
  );
  let dir = wanted;
  for (let n = 2; existsSync(join(dir, FILE)); n++) {
    if (out != null) {
      throw new Error(`${dir} already holds a snapshot. Pick another --out.`);
    }
    dir = `${wanted} (${n})`;
  }
  mkdirSync(dir, { recursive: true });
  return dir;
}

function rangeOf({ start, end }, meter) {
  const from = positionInQuarters(start, meter);
  const to = positionInQuarters(end, meter);
  if (from == null || to == null || to <= from) {
    throw new Error(
      `--start and --end must be bar|beat, in order; got ${start} and ${end}`,
    );
  }
  return { from, to, start, end };
}

/**
 * Compare a snapshot with the Live Set.
 * @param {{folder: string, tracks?: string[]}} opts - From parseArgs.
 * @param {Map<string, string[]>} [said] - What Live said when a restore tried
 *   to fix each clip, by saidKey.
 * @returns {Promise<{report: Record<string, any>, plan: object}>} The report to
 *   print, and the plan restore uses.
 */
export async function diff(opts, said = new Map()) {
  const dir = resolve(opts.folder);
  const snapshot = load(dir);
  const set = await readSet();
  if (set.timeSignature !== snapshot.set.timeSignature) {
    throw new Error(
      `The snapshot is in ${snapshot.set.timeSignature} and the Set is in ` +
        `${set.timeSignature}, so its bars are in different places.`,
    );
  }
  const range = rangeOf(snapshot, set.meter);
  const wanted = selectTracks(snapshot, opts.tracks);
  const matched = matchTracks(snapshot.tracks, set.tracks);
  const pairs = matched.pairs.filter((p) => wanted.includes(p.saved));
  const missing = matched.missing.filter((t) => wanted.includes(t));
  const { added } = matched;
  const read = [...pairs.map((p) => p.live), ...added];
  const clips = await readAllClips(read, set.meter, range);

  const scaled = await clipsHaveScales();
  const liveScale = scaled ? set.scale : null;

  const changes = [];
  for (const pair of pairs) {
    const savedScale = scaled ? snapshot.set.scale : null;
    pair.saved = {
      ...pair.saved,
      clips: withScale(pair.saved.clips, savedScale),
    };
    const live = withScale(clips.get(pair.live.id), liveScale);
    pair.diff = compareClips(pair.saved.clips, live, range, pair.sameId);
    changes.push(...describe(pair, said));
  }
  const onlySome = (opts.tracks ?? snapshot.only) != null;
  const mixers = mixerChanges(pairs, snapshot, set, onlySome);
  const skipped = mixers
    .filter((m) => Object.keys(m.skipped).length > 0)
    .map((m) => ({ track: m.live.name, controls: m.skipped }));
  const plan = {
    dir,
    set,
    savedName: snapshot.set.name,
    liveScale,
    range,
    onlySome,
    pairs,
    inSet: [...clips.values()].flat(),
    newTracks: added
      .map((track) => ({
        ...track,
        clips: clips.get(track.id).filter((c) => touches(c, range)),
      }))
      .filter((t) => t.clips.length > 0),
    mixer: mixers.filter((m) => Object.keys(m.fields).length > 0),
    missing: missing.filter((t) => t.clips.length > 0),
  };

  const report = {
    snapshot: dir,
    savedAt: snapshot.savedAt,
    same: changes.length === 0 && plan.missing.length === 0,
    clips: changes,
    mixer: plan.mixer.map(({ live, fields }) => ({ track: live.name, fields })),
    ...(skipped.length > 0 && { mixerSkipped: skipped }),
    ...(set.name !== snapshot.set.name && {
      setName: [snapshot.set.name ?? null, set.name ?? null],
    }),
    ...(plan.newTracks.length > 0 && {
      newTracks: plan.newTracks.map((t) => ({
        track: t.name,
        clips: t.clips.length,
      })),
    }),
    ...(plan.missing.length > 0 && {
      missingTracks: plan.missing.map((t) => t.name),
    }),
    ...(set.tempo !== snapshot.set.tempo && {
      tempo: [snapshot.set.tempo, set.tempo],
    }),
  };
  return { report, plan };
}

function load(dir) {
  let snapshot;
  try {
    snapshot = JSON.parse(readFileSync(join(dir, FILE), "utf8"));
  } catch (err) {
    throw new Error(`No readable snapshot in ${dir}: ${err.message}`, {
      cause: err,
    });
  }
  if (snapshot.format !== FORMAT || snapshot.version !== VERSION) {
    throw new Error(
      `${dir} isn't a version ${VERSION} section snapshot. Update this skill?`,
    );
  }
  return snapshot;
}

function selectTracks({ tracks, only }, names) {
  if (names == null) {
    return only == null ? tracks : tracks.filter((t) => only.includes(t.id));
  }
  const unknown = names.filter((n) => !tracks.some((t) => t.name === n));
  if (unknown.length > 0) {
    throw new Error(
      `Not in the snapshot: ${unknown.join(", ")}. ` +
        `It has: ${tracks.map((t) => t.name).join(", ")}`,
    );
  }
  return tracks.filter((t) => names.includes(t.name));
}

function describe({ saved, live, diff: { changed, missing, extra } }, said) {
  const line = (change, clip, more) => ({
    track: live.name,
    at: clip.at,
    clip: clip.name ?? "",
    change,
    ...(change !== "changed" && clip.muted && { muted: true }),
    ...more,
  });
  const detail = (clip) => {
    const why = new Set(said.get(saidKey(live, clip)));
    return why.size > 0 && { detail: [...why].join("; ") };
  };
  const lines = [
    // Notes run to pages, so say only that they differ.
    ...changed.map(({ saved: clip, fields }) =>
      line("changed", clip, {
        fields: { ...fields, ...(fields.notes && { notes: "different" }) },
        ...detail(clip),
      }),
    ),
    ...missing.map((clip) => line("gone", clip)),
    ...extra.map((clip) => line("new", clip)),
  ];
  return live.isFrozen || saved.isFrozen
    ? lines.map((l) => ({ ...l, frozen: true }))
    : lines;
}

function mixerChanges(pairs, snapshot, set, onlyNamed) {
  const buses = onlyNamed ? [] : matchTracks(snapshot.buses, set.buses).pairs;
  return [...pairs, ...buses].map(({ saved, live }) => ({
    live,
    ...mixerDiff(saved.mixer, live.mixer),
  }));
}

/**
 * Put a section back, after saving it as it is now.
 * @param {object} opts - From parseArgs.
 * @param {{signal?: AbortSignal}} [options] - Abort to stop between clips.
 * @returns {Promise<Record<string, any>>} The report to print; `ok` is false
 *   when something is still different.
 */
export async function restore(opts, { signal } = {}) {
  const { report: before, plan } = await diff(opts);
  const clearing = opts["clear-new-tracks"] ? plan.newTracks : [];
  const mixer = opts.mixer ? plan.mixer : [];
  if (before.same && clearing.length === 0 && mixer.length === 0) {
    return { ok: true, restored: 0, ...leftovers(before, opts) };
  }
  refuseAnotherSet(plan, opts["set-renamed"]);
  const run = {
    ...plan,
    meter: plan.set.meter,
    signal: signal ?? new AbortController().signal,
    stageBar: stageBar(plan),
    samples: refuseIfBlocked(plan),
    said: new Map(),
    recreated: [],
    problems: [],
    leftBehind: [],
  };
  run.sampleFor = (clip) => run.samples.get(clip);

  // Undoing a restore of some tracks mustn't touch the others.
  const touched = [...plan.pairs.map((p) => p.live), ...clearing];
  const backup = await save({
    ...backupRange(plan),
    ...(plan.onlySome && { only: touched.map((t) => t.id) }),
  });
  process.stderr.write(`Saved the section as it is now: ${backup.snapshot}\n`);
  let failure;
  try {
    for (const pair of plan.pairs.filter(needsWork)) {
      process.stderr.write(`Restoring "${pair.live.name}"\n`);
      await restoreTrack(pair, run);
    }
    for (const track of clearing) {
      await clearTrack(track, run);
    }
    for (const change of mixer) {
      await restoreMixer(change);
    }
  } catch (err) {
    failure = err;
  }
  if (failure) {
    throw new Error(
      `${failure.message}. The section is partly restored. Run the same ` +
        `command again to finish, or restore ${backup.snapshot} to undo.`,
      { cause: failure },
    );
  }

  const { report: after } = await diff(opts, run.said);
  const left = after.clips.length;
  const unfinished = new Set(after.clips.map(place));
  return {
    ok: run.leftBehind.length === 0 && isDone(after, opts),
    undo: backup.snapshot,
    restored: before.clips.filter((c) => !unfinished.has(place(c))).length,
    ...(run.recreated.length > 0 && { recreated: run.recreated }),
    ...(left > 0 && { stillDifferent: after.clips }),
    ...(run.leftBehind.length > 0 && { leftPastTheEnd: run.leftBehind }),
    ...(run.problems.length > 0 && { problems: run.problems }),
    ...leftovers(after, opts),
  };
}

/** Whether a diff shows nothing left of what a restore was asked to do. */
function isDone({ clips, newTracks, mixer }, opts) {
  return (
    clips.length === 0 &&
    (!opts["clear-new-tracks"] || newTracks == null) &&
    (!opts.mixer || mixer.length === 0)
  );
}

/** A report line's track and position. */
function place({ track, at }) {
  return JSON.stringify([track, at]);
}

function leftovers({ mixer, mixerSkipped, newTracks, tempo }, opts) {
  return {
    ...(tempo && { tempo }),
    ...(opts.mixer && mixerSkipped && { mixerSkipped }),
    ...(mixer.length > 0 && {
      [opts.mixer ? "mixerStillDifferent" : "mixerNotRestored"]: mixer,
    }),
    ...(newTracks && { newTracksStillPlaying: newTracks }),
  };
}

function needsWork({ diff: { changed, missing, extra } }) {
  return changed.length + missing.length + extra.length > 0;
}

function called(setName) {
  return setName ? `"${setName}"` : "an unnamed Set";
}

/**
 * Another Set can have tracks with the saved names, and a restore would delete
 * its clips. The Set's name is all Producer Pal says about which one is open.
 */
function refuseAnotherSet({ savedName, set }, renamed) {
  if (renamed || (savedName != null && savedName === set.name)) {
    return;
  }
  throw new Error(
    `Nothing was changed: the open Set is ${called(set.name)} and the snapshot ` +
      `was saved from ${called(savedName)}, so it may be another Set. If you ` +
      "know it's the same one, for example after Save As, add --set-renamed.",
  );
}

/**
 * Refuse, before anything changes, what couldn't be finished.
 * @param {object} plan - From diff.
 * @returns {Map<object, string>} The file for each audio clip that may have to
 *   be made again.
 */
function refuseIfBlocked(plan) {
  const reasons = [];
  if (plan.missing.length > 0) {
    reasons.push(
      `the Set has no track to match ${quoted(plan.missing)} (same name and ` +
        "type, and as many tracks sharing that name). Add or rename them",
    );
  }
  const work = plan.pairs.filter(needsWork);
  const frozen = work.filter((p) => p.live.isFrozen).map((p) => p.live);
  if (frozen.length > 0) {
    reasons.push(`${quoted(frozen)} must be unfrozen in Live first`);
  }
  const samples = new Map();
  const lost = new Set();
  const inSet = (clip) =>
    plan.inSet.find((c) => c.sampleFile && sameSample(clip, c))?.sampleFile;
  for (const clip of work.flatMap((p) => p.saved.clips)) {
    if (clip.type === "audio") {
      const file = findSample(clip, inSet);
      samples.set(clip, file);
      if (file == null) {
        lost.add(clip.sampleFile);
      }
    }
  }
  if (lost.size > 0) {
    reasons.push(
      `these samples can't be found: ${[...lost].join(", ")}. Put the files ` +
        "back where they were",
    );
  }
  if (reasons.length > 0) {
    throw new Error(
      `Nothing was changed: ${reasons.join("; ")}. ` +
        "--tracks restores only the tracks you name.",
    );
  }
  return samples;
}

function quoted(tracks) {
  return tracks.map((t) => `"${t.name}"`).join(", ");
}

/** Clips are built here: past every clip on the tracks, with room to spare. */
function stageBar({ inSet, set, range }) {
  const end = inSet.reduce((max, c) => Math.max(max, c.to), range.to);
  return Math.ceil(barsAt(end, set.meter)) + 5;
}

/**
 * The range to save before restoring. A clip that crosses an edge is put back
 * whole, so this covers whatever it can land on outside the section.
 */
function backupRange({ pairs, set, range }) {
  const clips = pairs.flatMap((p) => p.saved.clips);
  const from = clips.reduce((min, c) => Math.min(min, c.from), range.from);
  const to = clips.reduce((max, c) => Math.max(max, c.to), range.to);
  return {
    start:
      from < range.from
        ? `${Math.floor(barsAt(from, set.meter)) + 1}|1`
        : range.start,
    end:
      to > range.to ? `${Math.ceil(barsAt(to, set.meter)) + 1}|1` : range.end,
  };
}

async function clearTrack(track, run) {
  if (track.isFrozen) {
    run.problems.push(`"${track.name}" is frozen, so its clips stay`);
    return;
  }
  for (const clip of track.clips.filter((c) => c.muted)) {
    run.problems.push(
      `"${track.name}" at ${clip.at}: "${clip.name ?? ""}" is muted, so it stays`,
    );
  }
  // Twice: the first pass splits clips that cross an edge, the second deletes
  // the pieces inside.
  await clear(track.clips, run.range);
  const now = await readClips(track.id, run.meter, run.range);
  await clear(
    now.filter((c) => touches(c, run.range)),
    run.range,
  );
}

async function restoreMixer({ live: track, fields, returns }) {
  const args = {};
  const sends = [];
  for (const [field, [saved]] of Object.entries(fields)) {
    if (field.startsWith("send ")) {
      sends.push({ return: returns[field], gainDb: saved });
    } else {
      args[field] = saved;
    }
  }
  await ppal("ppal-update-track", {
    id: track.id,
    ...args,
    ...(sends.length > 0 && { sends }),
  });
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (opts.help) {
    console.log(USAGE);
    return;
  }
  const interrupt = new AbortController();
  const failed = { exitCode: 1 };
  for (const [signal, code] of Object.entries(SIGNALS)) {
    process.on(signal, () => {
      if (interrupt.signal.aborted || opts.command !== "restore") {
        process.exit(code);
      }
      failed.exitCode = code;
      process.stderr.write("Interrupted: finishing the clip in progress.\n");
      interrupt.abort();
    });
  }
  try {
    const commands = {
      save: () => save(opts),
      diff: () => diff(opts).then(({ report }) => report),
      restore: () => restore(opts, { signal: interrupt.signal }),
    };
    const report = await commands[opts.command]();
    process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
    process.exitCode = report.ok === false ? 1 : 0;
  } catch (err) {
    process.stderr.write(`Error: ${err.message ?? err}\n`);
    process.exit(failed.exitCode);
  }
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
