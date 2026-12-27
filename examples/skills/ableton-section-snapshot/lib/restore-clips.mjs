// restore-clips.mjs - putting a track's saved clips back.
//
// A clip that is still there is corrected, not re-created, because re-creating
// one loses what Producer Pal can't read: fades, hand-placed warp markers, MPE
// and muted notes. A clip that is gone is built anew.
//
// A clip that gets longer wipes out what follows it, and Live gives a new audio
// clip its whole sample. So anything that can change a clip's length is done
// past the end of the song, and the clip is moved in once it fits.

import { clipDiff, compareClips } from "./compare.mjs";
import { UnreachableError, ppal, readClips, withScale } from "./live.mjs";
import { positionInQuarters, quartersAsLength } from "./time.mjs";

/** Restoring deletes every clip with this name, so nobody would choose it. */
const TEMP_NAME = "PPAL-SNAPSHOT-TEMP";
// Per clip. Once these run out it is left as it is and reported.
const MAX_FIXES = 3;
const MAX_REBUILDS = 2;
const MAX_ROUNDS = 12;
const UPDATE_CLIP = "ppal-update-clip";
const DELETE = "ppal-delete";
/** Writing one of these can lengthen a clip. */
const RESIZING = [
  "arrangementLength",
  "warping",
  "start",
  "length",
  "looping",
  "firstStart",
];
/** Clip settings that don't affect each other, with what a read leaves out. */
const SETTINGS = {
  name: "",
  color: undefined,
  timeSignature: undefined,
  scale: "",
  gainDb: 0,
  pitchShift: 0,
  warpMode: undefined,
};

/** A clip is stuck past the end of the song, so the restore stops. */
class StrandedError extends Error {}

/**
 * Put one track's section back. Each round reads the track again: fixing one
 * clip can cut into another, and Live may not land exactly where asked.
 * @param {{saved: object, live: object, sameId: boolean}} pair - The track.
 * @param {object} run - The restore: meter, range, liveScale, stageBar,
 *   sampleFor(clip), signal, kept (ids to leave be), placed (ids rebuilt this
 *   run), recreated[], problems[].
 * @returns {Promise<void>} Resolves when nothing is left that it can fix.
 */
export async function restoreTrack(pair, run) {
  const { saved, live, sameId } = pair;
  const tries = new Map(
    saved.clips.map((clip) => [clip, { fixes: 0, rebuilds: 0 }]),
  );
  for (let round = 0; round < MAX_ROUNDS; round++) {
    const clips = await readNow(live.id, run, run.range);
    const { changed, missing, extra } = compareClips(
      saved.clips,
      clips,
      run.range,
      sameId,
    );
    // A rebuilt clip is known by id. An empty name is ignored, so a temp name
    // can't be cleared and must not be the only leftover mark.
    const mine = clips.filter(
      (c) => c.name === TEMP_NAME && !run.placed.has(c.id),
    );
    const unwanted = extra.filter((c) => !run.kept.has(c.id));
    if (await clear([...new Set([...unwanted, ...mine])], run.range)) {
      continue;
    }
    const work = [
      ...changed.filter(({ fields }) => fixable(fields)),
      ...missing.filter((clip) => !clip.muted).map((clip) => ({ saved: clip })),
    ].filter(({ saved: want }) => tries.get(want).rebuilds < MAX_REBUILDS);
    if (work.length === 0) {
      return;
    }
    for (const item of work) {
      if (run.signal.aborted) {
        throw new Error("Interrupted");
      }
      await attempt(item, live, tries.get(item.saved), run);
    }
  }
}

/**
 * Take clips out of the section. One that reaches past an edge is split there
 * first, so the part outside stays.
 * @param {object[]} clips - Clips that aren't in the snapshot.
 * @param {{from: number, to: number, start: string, end: string}} range - The
 *   section.
 * @returns {Promise<boolean>} Whether anything changed.
 */
export async function clear(clips, range) {
  const outside = (c) =>
    c.name !== TEMP_NAME &&
    (c.from < range.from - 0.001 || c.to > range.to + 0.001);
  const crossing = clips.filter(outside);
  const whole = clips.filter((c) => !outside(c));
  if (whole.length > 0) {
    await ppal(DELETE, { type: "clip", id: ids(whole) });
  }
  if (crossing.length > 0) {
    await ppal(UPDATE_CLIP, {
      id: ids(crossing),
      arrangementSplit: `${range.start}, ${range.end}`,
    });
  }
  return clips.length > 0;
}

function ids(clips) {
  return clips.map((c) => c.id).join(",");
}

/**
 * Whether anything can be done about these differences. No tool mutes a clip or
 * a note, but a clip that has been muted since can be rebuilt unmuted.
 * @param {Record<string, [unknown, unknown]>} fields - From clipDiff.
 * @returns {boolean} True when it's worth trying.
 */
function fixable(fields) {
  return Object.keys(fields).some(
    (f) => f !== "mutedNotes" && (f !== "muted" || needsUnmuting(fields)),
  );
}

function needsUnmuting({ muted }) {
  return muted != null && !muted[0];
}

/** Live and the tool leave a name alone when asked to write "". */
function clipName(clip) {
  return (clip?.name ?? "").trim();
}

function mustUnname(saved, live) {
  return live != null && clipName(saved) === "" && clipName(live) !== "";
}

/**
 * Fix or rebuild one clip. A failure is noted and counted, so one clip Live
 * refuses doesn't stop the rest.
 */
async function attempt({ saved, live, fields }, track, tried, run) {
  try {
    const canFix =
      tried.fixes < MAX_FIXES &&
      !needsUnmuting(fields ?? {}) &&
      !mustUnname(saved, live);
    // A muted clip is never rebuilt: nothing could mute it again, so it'd play.
    if (live != null && (canFix || saved.muted)) {
      tried.fixes++;
      tried.rebuilds += canFix ? 0 : MAX_REBUILDS;
      await (resizes(saved, fields)
        ? fixPastTheEnd({ clip: live, saved, track, tried }, run)
        : fix({ id: live.id }, saved, fields));
      return;
    }
    // A muted clip can't be rebuilt: nothing could mute it again, so it'd play.
    if (saved.muted) {
      return;
    }
    tried.rebuilds++;
    if (live != null) {
      await ppal(DELETE, { type: "clip", id: live.id });
    }
    await recreate(saved, track, run);
    run.recreated.push({ track: track.name, clip: saved.name, at: saved.at });
  } catch (err) {
    if (err instanceof UnreachableError || err instanceof StrandedError) {
      throw err;
    }
    run.problems.push(`"${track.name}" at ${saved.at}: ${err.message}`);
  }
}

function resizes(want, fields) {
  // Pitch changes how long an unwarped clip is.
  return (
    RESIZING.some((field) => field in fields) ||
    ("pitchShift" in fields && !want.warping)
  );
}

/**
 * Move a clip past the end of the song, fix it there, and move it into place.
 * If that fails it goes back where it was.
 */
async function fixPastTheEnd({ clip, saved, track, tried }, run) {
  const stage = `${run.stageBar}|1`;
  const ref = { id: clip.id };
  await move(ref, stage);
  try {
    await shape(ref, { ...saved, at: stage }, track, run);
    await move(ref, saved.at);
  } catch (err) {
    await putBack(ref, clip, track, run, err);
    // It's back as it was, under a new id. Rebuilding it, or clearing it as a
    // new clip, would lose what can't be read.
    tried.rebuilds = MAX_REBUILDS;
    run.kept.add(ref.id);
    throw err;
  }
}

async function putBack(ref, clip, track, run, cause) {
  try {
    if (longer(await readStaged(ref.id, track, run), clip)) {
      await update(ref, {
        arrangementLength: quartersAsLength(clip.to - clip.from),
      });
      if (longer(await readStaged(ref.id, track, run), clip)) {
        throw new Error("it couldn't be shortened");
      }
    }
    await move(ref, clip.at);
  } catch {
    throw new StrandedError(
      `"${clip.name ?? ""}" was left past the end of the song, at bar ` +
        `${run.stageBar}; it was at ${clip.at}. ${cause.message}`,
      { cause },
    );
  }
}

/**
 * Build a missing clip past the end of the song, then move it in.
 * @param {object} saved - The saved clip.
 * @param {object} track - The live track.
 * @param {object} run - The restore.
 */
async function recreate(saved, track, run) {
  const stage = `${run.stageBar}|1`;
  const midi = saved.type === "midi";
  const named = clipName(saved) !== "";
  const created = await ppal("ppal-create-clip", {
    path: `${track.path}[${stage}]`,
    // Named clips get a temp name so a killed run can find leftovers. Unnamed
    // ones stay unnamed: writing "" would not clear a temp name.
    ...(named && { name: TEMP_NAME }),
    timeSignature: saved.timeSignature,
    ...(midi
      ? { length: saved.length, ...(saved.notes && { notes: saved.notes }) }
      : { sampleFile: run.sampleFor(saved), warping: saved.warping }),
  });
  const ref = { id: String(created.id) };
  try {
    const want = { ...saved, at: stage, ...(named && { name: TEMP_NAME }) };
    await shape(ref, want, track, run);
    await move(
      ref,
      saved.at,
      named ? { name: escaped(saved.name) } : undefined,
    );
    run.placed.add(ref.id);
  } catch (err) {
    // The next round, or the next restore, deletes a named leftover if this
    // can't. An unnamed leftover is deleted here by id.
    await ppal(DELETE, { type: "clip", id: ref.id }).catch(() => {});
    throw err;
  }
}

/** Write what differs until a clip past the end of the song reads as saved. */
async function shape(ref, want, track, run) {
  let now = await readStaged(ref.id, track, run);
  for (let i = 0; i < MAX_FIXES; i++) {
    // Placed against its own start, so only the clip itself is compared.
    const fields = clipDiff(
      { ...want, from: now.from, to: now.from + want.to - want.from },
      now,
    );
    if (!fixable(fields)) {
      break;
    }
    await fix(ref, want, fields);
    now = await readStaged(ref.id, track, run);
  }
  if (longer(now, want)) {
    throw new Error("the clip came out longer than the saved one");
  }
}

function longer(clip, than) {
  return clip.to - clip.from > than.to - than.from + 0.01;
}

async function readNow(trackId, run, range) {
  const clips = await readClips(trackId, run.meter, range);
  return withScale(clips, run.liveScale);
}

async function readStaged(id, track, run) {
  const from = positionInQuarters(`${run.stageBar}|1`, run.meter);
  const clips = await readNow(track.id, run, { from, to: Infinity });
  const clip = clips.find((c) => c.id === id);
  if (clip == null) {
    throw new Error("the clip past the end of the song went missing");
  }
  return clip;
}

/**
 * Update a clip, following the new id it gets when it is re-created. Returns
 * what Live said if it refused; the next read shows the difference.
 */
async function update(ref, args) {
  const [result] = [await ppal(UPDATE_CLIP, { id: ref.id, ...args })].flat();
  ref.id = String(result?.id ?? ref.id);
  return result?.ok === false ? result.detail : undefined;
}

async function move(ref, at, more) {
  const was = ref.id;
  const refused = await update(ref, { ...more, toPath: `[${at}]` });
  // A move re-creates the clip, so the same id means it stayed put.
  if (ref.id === was) {
    throw new Error(refused ?? `Live didn't move the clip to ${at}`);
  }
}

/**
 * Write the fields that differ, in the order that keeps each write intact:
 * warping resets the region, pitch changes how long an unwarped clip is, and
 * the region decides how far the clip can reach.
 * @param {{id: string}} ref - The live clip; its id is kept current.
 * @param {object} want - The saved clip.
 * @param {Record<string, unknown>} fields - What differs, from clipDiff.
 */
async function fix(ref, want, fields) {
  const has = (...names) => names.some((name) => name in fields);

  if (has("warping")) {
    await update(ref, { warping: want.warping });
  }
  const settings = Object.keys(SETTINGS).filter((field) => has(field));
  if (settings.length > 0) {
    const args = settings
      .filter((f) => f !== "name" || clipName(want) !== "")
      .map((f) => [f, want[f] ?? SETTINGS[f]]);
    if (args.length > 0) {
      await update(ref, {
        ...Object.fromEntries(args),
        ...(has("name") &&
          clipName(want) !== "" && { name: escaped(want.name) }),
      });
    }
  }
  if (has("start", "length", "looping", "firstStart", "warping")) {
    await update(ref, {
      start: want.start,
      // Unlooped, the clip plays what its arrangement length shows.
      length: want.looping
        ? want.length
        : quartersAsLength(want.to - want.from),
      ...(has("looping") && { looping: want.looping }),
      ...(want.looping && { firstStart: want.firstStart ?? want.start }),
    });
  }
  if (has("arrangementLength")) {
    await update(ref, {
      arrangementLength: quartersAsLength(want.to - want.from),
    });
  }
  if (has("notes")) {
    await update(ref, {
      preTransforms: "delete",
      ...(want.notes && { notes: want.notes }),
    });
  }
  if (has("at")) {
    await move(ref, want.at);
  }
}

/** A comma in a name would read as a list of names. */
function escaped(name) {
  return name.replaceAll(",", "\\,");
}
