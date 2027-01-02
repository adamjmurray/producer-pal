// past-the-end.mjs - getting clips ready past the end of the song, and moving
// them in.
//
// A clip that gets longer wipes out what follows it, and Live gives a new audio
// clip its whole sample, so a clip is made or resized out there.
//
// A clip that moves in wipes out what it lands on. Any clip on the track may be
// a saved one that was moved, so none is landed on until every saved clip is in
// place or ready. A muted clip never is: no tool mutes a clip, so a rebuilt one
// would play, even after an undo.

import { clipDiff } from "./compare.mjs";
import { escaped, fix, fixable, move, nameOf } from "./fix-clip.mjs";
import {
  UnreachableError,
  ppal,
  readClips,
  touches,
  withScale,
} from "./live.mjs";
import { barsAt, positionInQuarters } from "./time.mjs";

/** Restoring deletes every clip with this name, so nobody would choose it. */
export const TEMP_NAME = "PPAL-SNAPSHOT-TEMP";
// Per clip. Once these run out it is left as it is and reported.
export const MAX_FIXES = 3;
export const MAX_REBUILDS = 2;
const DELETE = "ppal-delete";

/** Clips are stuck past the end of the song, so the restore stops. */
class StrandedError extends Error {
  constructor(left, cause) {
    super(`${left.join("; ")}. ${cause.message}`, { cause });
    this.left = left;
  }
}

/**
 * Call before starting on a clip, not once clips are landing: by then some of
 * what they replace may be gone.
 * @param {{signal: AbortSignal}} run - The restore.
 */
export function stopIfInterrupted({ signal }) {
  if (signal.aborted) {
    throw new Error("Interrupted");
  }
}

/**
 * Work on one clip. A failure is noted, so one clip Live refuses doesn't stop
 * the rest.
 * @param {{saved: object, track: object}} item - The clip and its track.
 * @param {object} run - The restore.
 * @param {() => Promise<void>} action - What to do.
 * @returns {Promise<boolean>} Whether it worked.
 */
export async function attempt({ saved, track }, run, action) {
  try {
    await action();
    return true;
  } catch (err) {
    if (err instanceof UnreachableError || err instanceof StrandedError) {
      throw err;
    }
    const problem = `"${track.name}" at ${saved.at}: ${err.message}`;
    if (!run.problems.includes(problem)) {
      run.problems.push(problem);
    }
    return false;
  }
}

/**
 * Get clips ready and move them in. One whose place is free goes straight in.
 * One that would land on another clip waits until all are ready, and is backed
 * out if they can't all be.
 * @param {object[]} work - Each with saved, live (if it still exists), track,
 *   tried, and step: "build" a new one or "lift" the live one out and back.
 * @param {object[]} others - Clips on the track a saved one could land on.
 * @param {boolean} covered - Whether work has every saved clip that isn't in
 *   place.
 * @param {object} run - The restore.
 */
export async function swapIn(work, others, covered, run) {
  const swap = {
    run,
    others,
    // These get out of the way, unless they fail.
    leaving: new Set(work.map(({ live }) => live)),
    // Whether every saved clip is in place or ready.
    ready: covered,
    waiting: [],
    landedOn: new Set(),
  };
  const step = async (item, action) => {
    if (!(await attempt(item, run, action))) {
      swap.ready = false;
      swap.leaving.delete(item.live);
    }
  };
  // New ones first: if one fails, what it may replace hasn't been touched yet.
  const builds = work.filter((item) => item.step === "build");
  const lifts = work.filter((item) => item.step === "lift");
  try {
    for (const item of [...builds, ...lifts]) {
      stopIfInterrupted(run);
      await step(item, () => prepare(item, swap));
    }
    while (swap.waiting.length > 0) {
      const next =
        swap.waiting.find(({ item }) => blocking(item, swap).length > 0) ??
        swap.waiting[0];
      swap.waiting.splice(swap.waiting.indexOf(next), 1);
      await step(next.item, () => land(next, swap));
    }
  } catch (err) {
    await abandon(swap, err);
  }
}

function inTheWay({ live, saved }, { others }) {
  return others.filter((c) => c !== live && touches(c, saved));
}

/** Clips in the way that have to stay. */
function blocking(item, swap) {
  return inTheWay(item, swap).filter(
    (c) => !swap.leaving.has(c) && (c.muted || !swap.ready),
  );
}

function refuseIfBlocked(item, swap) {
  const clips = blocking(item, swap);
  const clip = clips.find((c) => c.muted) ?? clips[0];
  if (clip == null) {
    return;
  }
  const where = `"${nameOf(clip)}" at ${clip.at} is in its place, and it stays`;
  if (clip.muted) {
    item.tried.rebuilds = MAX_REBUILDS;
    throw new Error(`${where} because it is muted. Move or delete it in Live`);
  }
  throw new Error(`${where} until every saved clip on the track can go back`);
}

async function prepare(item, swap) {
  const building = item.step === "build";
  item.tried[building ? "rebuilds" : "fixes"]++;
  refuseIfBlocked(item, swap);
  const staged = await (building ? build : lift)(item, swap);
  swap.ready &&= staged.exact;
  if (inTheWay(item, swap).length > 0) {
    swap.waiting.push(staged);
  } else {
    await land(staged, swap);
  }
}

/** The first bar past the clips that are waiting. */
function freeBar({ waiting, run }) {
  return waiting.reduce((bar, { item: { saved }, bar: taken }) => {
    const bars = Math.ceil(barsAt(saved.to - saved.from, run.meter));
    return Math.max(bar, taken + bars + 1);
  }, run.stageBar);
}

/** Move a clip past the end of the song and correct it there. */
async function lift(item, swap) {
  const ref = { id: item.live.id };
  const bar = freeBar(swap);
  await move(ref, `${bar}|1`);
  return finish({ item, ref, bar }, item.saved, swap);
}

/** Make a clip past the end of the song. */
async function build(item, swap) {
  const { saved, track } = item;
  const bar = freeBar(swap);
  // The temp name lets a later restore find what a killed one left. It can't be
  // cleared again, so a clip saved without a name never gets it.
  const temp = nameOf(saved) !== "" && { name: TEMP_NAME };
  const created = await ppal("ppal-create-clip", {
    path: `${track.path}[${bar}|1]`,
    ...temp,
    timeSignature: saved.timeSignature,
    ...(saved.type === "midi"
      ? { length: saved.length, ...(saved.notes && { notes: saved.notes }) }
      : { sampleFile: swap.run.sampleFor(saved), warping: saved.warping }),
  });
  if (created.id == null) {
    throw new Error(created.detail ?? "Live didn't make the clip");
  }
  const ref = { id: String(created.id) };
  return finish({ item, ref, bar }, { ...saved, ...temp }, swap);
}

/** Correct a clip past the end of the song, or back it out if that fails. */
async function finish(staged, want, swap) {
  const { saved, live, track, step } = staged.item;
  try {
    const { exact, said } = await shape(staged.ref, want, track, swap.run);
    swap.run.said.set(saidKey(track, saved), said);
    if (!exact && step === "build" && live != null) {
      throw new Error(
        "a new clip didn't match the saved one, so the old stays",
      );
    }
    return { ...staged, exact };
  } catch (err) {
    await backOut(staged, swap, err);
    throw err;
  }
}

/** Move a finished clip into its place. */
async function land(staged, swap) {
  const { saved, live, track, step } = staged.item;
  const { run, landedOn } = swap;
  const building = step === "build";
  let replaced = false;
  try {
    refuseIfBlocked(staged.item, swap);
    if (building && live != null && !landedOn.has(live)) {
      await ppal(DELETE, { type: "clip", id: live.id });
      replaced = true;
    }
    for (const clip of inTheWay(staged.item, swap)) {
      landedOn.add(clip);
    }
    const named = building && nameOf(saved) !== "";
    await move(staged.ref, saved.at, named && { name: escaped(saved.name) });
  } catch (err) {
    await backOut(staged, swap, err, replaced);
    throw err;
  }
  swap.others = swap.others.filter((c) => c !== live);
  if (building) {
    run.recreated.push({
      track: track.name,
      clip: saved.name ?? "",
      at: saved.at,
    });
  }
}

/**
 * Clear a clip that can't go in from past the end of the song: a new one is
 * deleted, and one that was there before goes back.
 */
async function backOut(staged, swap, cause, replaced = false) {
  const { item, ref, bar } = staged;
  if (item.step === "build") {
    // What it stands in for may be gone by now, so it has to stay.
    if (replaced || swap.landedOn.size > 0) {
      throw stranded(item.saved, bar, cause);
    }
    // If this fails, the next round or the next restore finds it by its name.
    // One without a name ends up in leftBehind.
    await ppal(DELETE, { type: "clip", id: ref.id }).catch(() => {});
    return;
  }
  // It has a new id now, and a rebuild would lose what can't be read.
  item.tried.rebuilds = MAX_REBUILDS;
  if (swap.landedOn.has(item.live)) {
    throw stranded(item.live, bar, cause);
  }
  await putBack(staged, swap, cause);
}

/** Put a clip back as it was. */
async function putBack(staged, swap, cause) {
  const { item, ref } = staged;
  const { live, track } = item;
  const { run } = swap;
  try {
    // Changing it back can make it longer for a moment, so move it past others.
    const room = freeBar(swap);
    if (room > staged.bar) {
      await move(ref, `${room}|1`);
      staged.bar = room;
    }
    await shape(ref, live, track, run).catch(() => {});
    if (longer(await readStaged(ref.id, track, run), live)) {
      throw new Error("it couldn't be shortened");
    }
    await move(ref, live.at);
  } catch {
    throw stranded(live, staged.bar, cause);
  }
}

function stranded(clip, bar, cause) {
  const left =
    `"${clip.name ?? ""}" was left past the end of the song, at bar ${bar}; ` +
    `it was at ${clip.at}`;
  return new StrandedError([left], cause);
}

/** Back out everything that waits, then pass the error on. */
async function abandon(swap, err) {
  const isStranded = err instanceof StrandedError;
  const cause = isStranded ? err.cause : err;
  const left = isStranded ? [...err.left] : [];
  while (swap.waiting.length > 0) {
    try {
      await backOut(swap.waiting.pop(), swap, cause);
    } catch (stuck) {
      left.push(...stuck.left);
    }
  }
  throw left.length > 0 ? new StrandedError(left, cause) : err;
}

/**
 * Write what differs until a clip past the end of the song reads as wanted.
 * @returns {Promise<{exact: boolean, said: string[]}>} Whether it does, apart
 *   from what nothing can fix, and what Live said about the last writes.
 */
async function shape(ref, want, track, run) {
  let said = [];
  for (let tries = 0; ; tries++) {
    const now = await readStaged(ref.id, track, run);
    // Placed against its own start, so only the clip itself is compared.
    const fields = clipDiff(
      { ...want, from: now.from, to: now.from + want.to - want.from },
      now,
    );
    if (!fixable(fields)) {
      return { exact: true, said };
    }
    if (tries === MAX_FIXES) {
      if (longer(now, want)) {
        throw new Error("the clip came out longer than the saved one");
      }
      return { exact: false, said };
    }
    said = await fix(ref, want, fields);
  }
}

function longer(clip, than) {
  return clip.to - clip.from > than.to - than.from + 0.01;
}

/**
 * @param {object} track - The live track.
 * @param {object} run - The restore.
 * @param {{from: number, to: number}} range - The clips whose notes to read.
 * @returns {Promise<object[]>} Every main-lane clip on the track now.
 */
export async function readNow(track, run, range) {
  const clips = await readClips(track.id, run.meter, range);
  return withScale(clips, run.liveScale);
}

/**
 * @param {object} run - The restore.
 * @returns {number} Where clips are made, in quarter notes: nothing was past
 *   here when the restore began.
 */
export function stageStart(run) {
  return positionInQuarters(`${run.stageBar}|1`, run.meter);
}

async function readStaged(id, track, run) {
  const range = { from: stageStart(run), to: Infinity };
  const clips = await readNow(track, run, range);
  const clip = clips.find((c) => c.id === id);
  if (clip == null) {
    throw new Error("the clip past the end of the song went missing");
  }
  return clip;
}

/**
 * @param {object} track - The live track.
 * @param {object} saved - A saved clip.
 * @returns {string} Where run.said has what Live said when it was last fixed.
 */
export function saidKey(track, saved) {
  return `${track.id} ${saved.at}`;
}
