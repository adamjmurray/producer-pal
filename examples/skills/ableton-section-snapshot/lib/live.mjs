// live.mjs - reading tracks and clips from Live through Producer Pal's REST API.

import { lengthInQuarters, positionInQuarters } from "./time.mjs";

const PPAL_API = `http://localhost:${process.env.PPAL_PORT ?? 3350}/api/tools`;
// A call waits its turn while Live is busy, so a few big reads beat many small.
const TRACKS_PER_READ = 12;
const CLIPS_PER_READ = 40;

// The mixer code matches these exact words in ppal-read-live-set. The tests use
// a fake Live, so they still pass if Producer Pal rewords one:
// - automation: "gainDb", "pan" and "send <return>", each with " (overridden)"
//   after it when overridden
// - detail: "automation unknown", on a track playing from Session
// - state: the three in MUTED. "muted-via-solo" is left out: the track's own
//   mute is off
// - panningMode: "split"
// - gainDb: "-inf" at the bottom of a fader or send
const MUTED = new Set(["muted", "muted-also-via-solo", "muted-and-soloed"]);

/** Producer Pal can't be reached, so no later call would work either. */
export class UnreachableError extends Error {}

/**
 * Call a Producer Pal tool over its REST API.
 * @param {string} tool - Tool name.
 * @param {object} args - Tool arguments.
 * @returns {Promise<any>} The tool's result.
 */
export async function ppal(tool, args) {
  let res;
  try {
    res = await fetch(`${PPAL_API}/${tool}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        // Notes are saved as text and parsed by notes.mjs, so pin the notation.
        "x-producer-pal-notation": "barbeat",
      },
      body: JSON.stringify(args),
    });
  } catch (err) {
    throw new UnreachableError(
      `Can't reach Producer Pal at ${PPAL_API}. Is the device loaded in Live?`,
      { cause: err },
    );
  }
  if (!res.ok) {
    throw new Error(`${tool} failed: HTTP ${res.status} ${await res.text()}`);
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

/**
 * Read the Live Set: its tracks with their mixers, and what the song is in.
 * @returns {Promise<object>} name, tempo, timeSignature, scale, meter, tracks,
 *   and buses (the returns and the main track).
 */
export async function readSet() {
  const set = await ppal("ppal-read-live-set", {
    include: ["tracks", "mixer"],
  });
  const [num, den] = set.timeSignature.split("/").map(Number);
  return {
    name: set.name,
    tempo: set.tempo,
    timeSignature: set.timeSignature,
    scale: set.scale ?? "",
    meter: { num, den },
    tracks: set.tracks.map(trackOf),
    buses: [...(set.returnTracks ?? []), set.mainTrack].map(trackOf),
  };
}

/**
 * @param {object} raw - A track from ppal-read-live-set.
 * @returns {object} The parts a snapshot keeps.
 */
function trackOf(raw) {
  const mixer = {};
  for (const field of ["gainDb", "pan"]) {
    if (raw[field] != null) {
      mixer[field] = raw[field];
    }
  }
  if (raw.path !== "mt") {
    mixer.mute = MUTED.has(raw.state);
  }
  mixer.sends = (raw.sends ?? []).map(({ return: name, returnId, gainDb }) => ({
    return: name,
    returnId,
    gainDb,
  }));
  // An automated control reads wherever the playhead left it, so it says
  // nothing. An "(overridden)" one holds still, and counts.
  mixer.automated = (raw.automation ?? []).filter(
    (name) => !name.endsWith(" (overridden)"),
  );
  // A track playing from Session can't say which controls are automated.
  if (raw.detail?.includes("automation unknown")) {
    mixer.fromSession = true;
  }
  if (raw.panningMode === "split") {
    mixer.splitPan = [raw.leftPan, raw.rightPan];
  }
  return {
    id: String(raw.id),
    path: raw.path,
    name: raw.name,
    type: raw.type ?? "bus",
    ...(raw.isGroup && { isGroup: true }),
    ...(raw.isFrozen && { isFrozen: true }),
    hasClips: raw.arrangementClipCount > 0,
    mixer,
  };
}

/**
 * Whether this Live gives clips their own scale (12.4.15 and later). Where it
 * doesn't, a read never shows one and a write is ignored.
 * @returns {Promise<boolean>} True when clips have scales.
 */
export async function clipsHaveScales() {
  const { abletonLiveVersion } = await ppal("ppal-connect", {
    versionCheck: true,
  });
  const [, major, minor, patch = "0", beta] =
    /^(\d+)\.(\d+)(?:\.(\d+))?(.*)$/.exec(abletonLiveVersion) ?? [];
  const version = major * 1e6 + minor * 1e3 + Number(patch);
  return version > 12_004_015 || (version === 12_004_015 && beta === "");
}

/**
 * A read leaves out a clip's scale when it matches the Set's, which can change
 * later, so fill it in.
 * @param {object[]} clips - Clips as read.
 * @param {string | null} setScale - The Set's scale then ("" for off), or null
 *   where clips have none.
 * @returns {object[]} The clips, each MIDI one with its scale.
 */
export function withScale(clips, setScale) {
  return clips.map(({ scale, ...clip }) =>
    clip.type === "midi" && setScale != null
      ? { ...clip, scale: scale ?? setScale }
      : clip,
  );
}

/**
 * Read a track's arrangement clips on its main lane.
 * @param {string} trackId - The track.
 * @param {{num: number, den: number}} meter - The song's time signature.
 * @param {{from: number, to: number}} range - The section, in quarter notes.
 * @returns {Promise<object[]>} The clips, each with from and to in quarters.
 */
export async function readClips(trackId, meter, range) {
  const all = await readAllClips(
    [{ id: trackId, hasClips: true }],
    meter,
    range,
  );
  return all.get(trackId);
}

/**
 * Read the main-lane arrangement clips of many tracks. Notes are read only for
 * the clips that touch the range: they are most of the cost.
 * @param {object[]} tracks - Tracks from readSet.
 * @param {{num: number, den: number}} meter - The song's time signature.
 * @param {{from: number, to: number}} range - The section, in quarter notes.
 * @returns {Promise<Map<string, object[]>>} Each track's clips, by track id.
 */
export async function readAllClips(tracks, meter, range) {
  const all = new Map(tracks.map((t) => [t.id, []]));
  const read = await readMany(
    "ppal-read-track",
    tracks.filter((t) => t.hasClips),
    TRACKS_PER_READ,
    ["arrangement-clips", "timing", "sample", "warp", "color"],
  );
  for (const track of read) {
    const clips = (track.arrangementClips ?? []).map((clip) =>
      withSpan({ type: track.type, ...clip }, meter),
    );
    all.set(String(track.id), clips);
  }
  const midi = [...all.values()]
    .flat()
    .filter((c) => c.type === "midi" && touches(c, range));
  const notes = await readMany("ppal-read-clip", midi, CLIPS_PER_READ, [
    "notes",
    "timing",
    "color",
  ]);
  for (const [i, clip] of midi.entries()) {
    Object.assign(clip, notes[i], { id: clip.id });
  }
  return all;
}

/**
 * Read objects by id, several per call.
 * @param {string} tool - The read tool.
 * @param {Array<{id: string}>} targets - What to read.
 * @param {number} size - How many per call.
 * @param {string[]} include - The detail to ask for.
 * @returns {Promise<object[]>} One result per target, in order.
 */
async function readMany(tool, targets, size, include) {
  const results = [];
  for (let i = 0; i < targets.length; i += size) {
    const batch = targets.slice(i, i + size);
    const id = batch.map((t) => t.id).join(",");
    const read = [await ppal(tool, { id, include })].flat();
    // A target that went away, or didn't fit in the time limit, is skipped.
    const skipped = read.find((r) => r.ok === false);
    if (skipped != null || read.length !== batch.length) {
      throw new Error(`${tool} read too little: ${JSON.stringify(skipped)}`);
    }
    results.push(...read);
  }
  return results;
}

/**
 * @param {object} clip - A clip as Producer Pal reports it.
 * @param {{num: number, den: number}} meter - The song's time signature.
 * @returns {object} The clip with its id as text, its position (at), and its
 *   span in quarter notes.
 */
function withSpan(clip, meter) {
  const at = /\[(.+)\]$/.exec(clip.path)?.[1];
  const from = positionInQuarters(at, meter);
  const length = lengthInQuarters(clip.arrangementLength, meter);
  if (from == null || length == null) {
    throw new Error(
      `Can't place the clip at ${clip.path} (${clip.arrangementLength})`,
    );
  }
  return { ...clip, id: String(clip.id), at, from, to: from + length };
}

/**
 * @param {{from: number, to: number}} clip - A clip.
 * @param {{from: number, to: number}} range - The section.
 * @returns {boolean} Whether any of the clip is inside the section.
 */
export function touches(clip, range) {
  // A hair of overlap is rounding, not a clip that reaches in.
  return clip.from < range.to - 0.001 && clip.to > range.from + 0.001;
}
