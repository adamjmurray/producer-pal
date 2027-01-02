// restore-clips.mjs - putting a track's saved clips back.
//
// A clip that is still there is corrected, not re-created, because re-creating
// one loses what Producer Pal can't read: fades, hand-placed warp markers, MPE
// and muted notes. A clip that is gone is built anew.
//
// Clips that aren't in the snapshot are deleted last, once every saved clip is
// back: one of them may be a saved clip that was moved. Muted ones are kept.

import { compareClips } from "./compare.mjs";
import { fix, fixable, nameOf, needsRoom } from "./fix-clip.mjs";
import { ppal, touches } from "./live.mjs";
import {
  MAX_FIXES,
  MAX_REBUILDS,
  TEMP_NAME,
  attempt,
  readNow,
  saidKey,
  stageStart,
  stopIfInterrupted,
  swapIn,
} from "./past-the-end.mjs";

const MAX_ROUNDS = 12;

/**
 * Put one track's section back. Each round reads the track again: fixing one
 * clip can cut into another, and Live may not land exactly where asked.
 * @param {{saved: object, live: object, sameId: boolean}} pair - The track.
 * @param {object} run - The restore: meter, range, liveScale, stageBar,
 *   sampleFor(clip), signal, said (what Live said, by saidKey), recreated[],
 *   problems[], leftBehind[].
 * @returns {Promise<void>} Resolves when nothing is left that it can fix.
 */
export async function restoreTrack(pair, run) {
  const { saved, live: track, sameId } = pair;
  const tries = new Map(
    saved.clips.map((clip) => [clip, { fixes: 0, rebuilds: 0 }]),
  );
  for (let round = 0; round < MAX_ROUNDS; round++) {
    const clips = await readNow(track, run, run.range);
    // Nothing was out there before, so this restore left it.
    const left = clips.filter((c) => c.from > stageStart(run) - 0.001);
    if (await clear(left.filter(isTemp), run.range)) {
      continue;
    }
    const found = compareClips(saved.clips, clips, run.range, sameId);
    const unfinished = [
      ...found.changed.filter(({ fields }) => fixable(fields)),
      ...found.missing.map((clip) => ({ saved: clip })),
    ];
    const work = unfinished
      .map((item) => ({ ...item, track, tried: tries.get(item.saved) }))
      .map((item) => ({ ...item, step: nextStep(item) }))
      .filter(({ step }) => step != null);
    const inPlace = work.filter(({ step }) => step === "fix");
    if (inPlace.length > 0) {
      for (const item of inPlace) {
        stopIfInterrupted(run);
        await attempt(item, run, () => fixInPlace(item, run));
      }
    } else if (work.length > 0) {
      const covered = work.length === unfinished.length;
      await swapIn(work, notInPlace(clips, found, run), covered, run);
    } else {
      const going = notSaved(clips, found, run).filter(
        (c) => unfinished.length === 0 || isTemp(c),
      );
      if (await clear(going, run.range)) {
        continue;
      }
      run.problems.push(...cantMute(track, found));
      run.leftBehind.push(
        ...left.map((c) => ({ track: track.name, at: c.at })),
      );
      return;
    }
  }
}

/**
 * What to try next on a clip: "fix" it where it is, "lift" it past the end of
 * the song and back, or "build" a new one. Null when nothing is left to try.
 */
function nextStep({ saved, live, fields, tried }) {
  if (tried.rebuilds >= MAX_REBUILDS) {
    return null;
  }
  if (live != null && tried.fixes < MAX_FIXES) {
    return needsRoom(saved, fields) ? "lift" : "fix";
  }
  // No tool mutes a clip: the new one would play, and a muted one it replaced
  // would be lost.
  return saved.muted || live?.muted ? null : "build";
}

async function fixInPlace({ live, saved, fields, track, tried }, run) {
  tried.fixes++;
  const said = await fix({ id: live.id }, saved, fields);
  run.said.set(saidKey(track, saved), said);
}

/** Why saved clips that were muted aren't back, and what stays because of it. */
function cantMute(track, { missing, extra }) {
  const stays = extra.some((c) => !c.muted)
    ? ". Clips that aren't in the snapshot stay, since one may be it"
    : "";
  return missing
    .filter((clip) => clip.muted)
    .map(
      (clip) =>
        `"${track.name}" at ${clip.at}: "${nameOf(clip)}" can't be put back, ` +
        `because it was muted and nothing can mute a new one${stays}`,
    );
}

/** Every clip on the track but those in their saved places. */
function notInPlace(clips, { changed, extra }, { range }) {
  const moved = changed
    .filter(({ fields }) => "at" in fields || "arrangementLength" in fields)
    .map(({ live }) => live);
  const loose = new Set([...extra, ...moved]);
  return clips.filter((c) => loose.has(c) || !touches(c, range));
}

/** Clips that aren't in the snapshot, and what a killed restore left. */
function notSaved(clips, { extra }, { range }) {
  return [...extra, ...clips.filter((c) => isTemp(c) && !touches(c, range))];
}

function isTemp({ name }) {
  return name === TEMP_NAME;
}

/**
 * Take clips out of the section, except muted ones. One that reaches past an
 * edge is split there first, so the part outside stays.
 * @param {object[]} clips - Clips that aren't in the snapshot.
 * @param {{from: number, to: number, start: string, end: string}} range - The
 *   section.
 * @returns {Promise<boolean>} Whether anything changed.
 */
export async function clear(clips, range) {
  const outside = (c) =>
    !isTemp(c) && (c.from < range.from - 0.001 || c.to > range.to + 0.001);
  const going = clips.filter((c) => !c.muted);
  const crossing = going.filter(outside);
  const whole = going.filter((c) => !outside(c));
  if (whole.length > 0) {
    await ppal("ppal-delete", { type: "clip", id: ids(whole) });
  }
  if (crossing.length > 0) {
    await ppal("ppal-update-clip", {
      id: ids(crossing),
      arrangementSplit: `${range.start}, ${range.end}`,
    });
  }
  return going.length > 0;
}

function ids(clips) {
  return clips.map((c) => c.id).join(",");
}
