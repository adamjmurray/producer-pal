// compare.mjs - what changed between a saved section and the Live Set now.

import { sameNotes } from "./notes.mjs";
import { basename } from "./samples.mjs";
import { lengthInQuarters, meterOf, positionInQuarters } from "./time.mjs";
import { touches } from "./live.mjs";

// Quarter notes. Positions print to about a thousandth of a beat.
const TIME_TOLERANCE = 0.01;
// Live's fader and clip gain curves don't land on every tenth of a dB.
const GAIN_TOLERANCE = 0.1;

/**
 * Pair each saved track with one in the Set. Ids only hold until the Set is
 * reopened, so they count only while the name still matches. After that it
 * goes by name; tracks that share one are paired in order, if there are as
 * many as there were.
 * @param {object[]} saved - Tracks from the snapshot.
 * @param {object[]} live - Tracks in the Set.
 * @returns {{pairs: Array<{saved: object, live: object, sameId: boolean}>, missing: object[], added: object[]}}
 *   The pairs, saved tracks the Set lacks, and Set tracks the snapshot lacks.
 */
export function matchTracks(saved, live) {
  const byId = new Map();
  for (const track of saved) {
    const same = live.find((t) => t.id === track.id && sameKind(t, track));
    if (same != null) {
      byId.set(track, same);
    }
  }
  const taken = new Set(byId.values());
  const pairs = [];
  const missing = [];
  for (const track of saved) {
    const twins = saved.filter((t) => !byId.has(t) && sameKind(t, track));
    const candidates = live.filter((t) => !taken.has(t) && sameKind(t, track));
    const match =
      byId.get(track) ??
      (candidates.length === twins.length
        ? candidates[twins.indexOf(track)]
        : undefined);
    if (match == null) {
      missing.push(track);
    } else {
      pairs.push({ saved: track, live: match, sameId: byId.has(track) });
    }
  }
  const paired = new Set(pairs.map((p) => p.live));
  return { pairs, missing, added: live.filter((t) => !paired.has(t)) };
}

/**
 * Compare one track's saved clips with the ones in the section now. A clip that
 * was moved out counts as gone, so a restore never takes clips from elsewhere.
 * @param {object[]} saved - The saved clips.
 * @param {object[]} live - Every main-lane clip on the track now.
 * @param {{from: number, to: number}} range - The section, in quarter notes.
 * @param {boolean} sameId - Whether clip ids still mean what they did.
 * @returns {{changed: Array<{saved: object, live: object, fields: object}>, missing: object[], extra: object[]}}
 *   Clips that differ, saved clips that are gone, and clips that weren't there.
 */
export function compareClips(saved, live, range, sameId) {
  const pairs = new Map();
  const left = new Set(live.filter((c) => touches(c, range)));
  const pair = (test) => {
    for (const want of saved) {
      const now = pairs.has(want) ? null : [...left].find((c) => test(want, c));
      if (now != null) {
        pairs.set(want, now);
        left.delete(now);
      }
    }
  };
  pair((a, b) => Object.keys(clipDiff(a, b)).length === 0);
  if (sameId) {
    pair((a, b) => a.id === b.id && sameSource(a, b));
  }
  pair((a, b) => near(a.from, b.from, TIME_TOLERANCE) && sameSource(a, b));

  const changed = [];
  for (const [want, now] of pairs) {
    const fields = clipDiff(want, now);
    if (Object.keys(fields).length > 0) {
      changed.push({ saved: want, live: now, fields });
    }
  }
  return {
    changed,
    missing: saved.filter((c) => !pairs.has(c)),
    extra: [...left],
  };
}

function sameKind(a, b) {
  return a.name === b.name && a.type === b.type;
}

/**
 * @param {object} a - A clip.
 * @param {object} b - Another.
 * @returns {boolean} Whether both are MIDI, or both play the same sample.
 */
function sameSource(a, b) {
  return a.type === b.type && (a.type !== "audio" || sameSample(a, b));
}

/**
 * Whether two clips play the same sample. Collect All and Save moves samples to
 * another folder, so the file name, exact length and rate stand in for the path.
 * @param {object} a - An audio clip.
 * @param {object} b - Another.
 * @returns {boolean} True for the same sample.
 */
export function sameSample(a, b) {
  return (
    a.sampleFile === b.sampleFile ||
    (a.sampleFile != null &&
      b.sampleFile != null &&
      basename(a.sampleFile) === basename(b.sampleFile) &&
      a.sampleLength === b.sampleLength &&
      a.sampleRate === b.sampleRate)
  );
}

/**
 * List the fields that differ between a saved clip and a live one.
 * @param {object} saved - The saved clip.
 * @param {object} live - The clip now.
 * @returns {Record<string, [unknown, unknown]>} Each field's saved and current
 *   value.
 */
export function clipDiff(saved, live) {
  const diff = {};
  const check = (field, same) => {
    if (!same) {
      diff[field] = [saved[field] ?? null, live[field] ?? null];
    }
  };
  const equal = (field, fallback) =>
    check(field, (saved[field] ?? fallback) === (live[field] ?? fallback));

  check("at", Math.abs(saved.from - live.from) <= TIME_TOLERANCE);
  check(
    "arrangementLength",
    Math.abs(saved.to - saved.from - (live.to - live.from)) <= TIME_TOLERANCE,
  );
  // Live trims names, and so does the tool that writes them.
  check("name", (saved.name ?? "").trim() === (live.name ?? "").trim());
  equal("color");
  equal("muted", false);
  equal("timeSignature");
  equal("looping");
  check("start", samePosition(saved, live, "start"));
  // Lengthening an unwarped clip back can leave its end marker short.
  if (saved.looping || playsItsSpan(saved)) {
    check("length", sameLength(saved, live));
  }
  if (saved.looping) {
    check("firstStart", samePosition(saved, live, "firstStart"));
  }
  if (saved.type === "midi") {
    check("notes", sameNotes(saved, live));
    equal("mutedNotes", 0);
    equal("scale");
  } else {
    check("sampleFile", sameSample(saved, live));
    equal("warping");
    if (saved.warping) {
      equal("warpMode");
    }
    check("gainDb", near(saved.gainDb, live.gainDb, GAIN_TOLERANCE));
    check("pitchShift", near(saved.pitchShift, live.pitchShift, 0.005));
  }
  return diff;
}

/**
 * @param {object} saved - A track's saved mixer.
 * @param {object} live - Its mixer now.
 * @returns {{fields: Record<string, [unknown, unknown]>, returns: Record<string, string>, skipped: Record<string, string>}}
 *   Each setting that differs, with its saved and current value; the return each
 *   of those sends goes to; and why a setting can't be restored. Sends are keyed
 *   "send <return>".
 */
export function mixerDiff(saved, live) {
  const fields = {};
  const returns = {};
  const skipped = {};
  const automated = new Set([...(saved.automated ?? []), ...live.automated]);
  const skip = (key, control) => {
    if (saved.fromSession || live.fromSession) {
      skipped[key] = "automation unknown: playing from Session";
    } else if (automated.has(control)) {
      skipped[key] = "automated";
    }
    return key in skipped;
  };

  for (const [field, tolerance] of [
    ["gainDb", GAIN_TOLERANCE],
    ["pan", 0.01],
  ]) {
    if (skip(field, field)) {
      continue;
    }
    if (field === "pan" && (saved.splitPan ?? live.splitPan)) {
      if (String(saved.splitPan) !== String(live.splitPan)) {
        skipped.pan = "split stereo pan";
      }
    } else if (
      saved[field] != null &&
      live[field] != null &&
      !near(dB(saved[field]), dB(live[field]), tolerance)
    ) {
      fields[field] = [saved[field], live[field]];
    }
  }
  if (saved.mute !== live.mute) {
    fields.mute = [saved.mute, live.mute];
  }
  for (const { send, key, now } of matchSends(saved.sends, live.sends)) {
    if (skip(key, `send ${send.return}`)) {
      continue;
    }
    if (now == null) {
      skipped[key] = "no return track to match";
    } else if (!near(dB(send.gainDb), dB(now.gainDb), GAIN_TOLERANCE)) {
      fields[key] = [send.gainDb, now.gainDb];
      returns[key] = now.returnId ?? now.return;
    }
  }
  return { fields, returns, skipped };
}

// Returns can share a name. As with tracks, ids count while the names match;
// otherwise same-named ones pair in order, if there are as many as there were.
function matchSends(saved, live) {
  return saved.map((send, i) => {
    const sameName = (other) => other.return === send.return;
    const twins = saved.filter(sameName);
    const candidates = live.filter(sameName);
    const byId = twins.map((twin) =>
      candidates.find(
        (c) => twin.returnId != null && c.returnId === twin.returnId,
      ),
    );
    const inOrder = candidates.length === twins.length ? candidates : [];
    const nth = saved.slice(0, i).filter(sameName).length;
    return {
      send,
      key: nth > 0 ? `send ${send.return} (${nth + 1})` : `send ${send.return}`,
      now: (byId.every(Boolean) ? byId : inOrder)[nth],
    };
  });
}

// A read spells the bottom of a fader "-inf"; a write takes that as -70 dB.
function dB(level) {
  return level === "-inf" ? -70 : level;
}

function near(a = 0, b = 0, tolerance = 0) {
  return Math.abs(a - b) <= tolerance;
}

function samePosition(a, b, field) {
  // firstStart is left out of a read when it equals start.
  const [from, to] = [a, b].map((clip) =>
    positionInQuarters(clip[field] ?? clip.start, meterOf(clip.timeSignature)),
  );
  return sameTime(from, to, a[field] === b[field]);
}

function sameLength(a, b) {
  const [from, to] = [a, b].map((clip) =>
    lengthInQuarters(clip.length, meterOf(clip.timeSignature)),
  );
  return sameTime(from, to, a.length === b.length);
}

function playsItsSpan({ length, timeSignature, from, to }) {
  const quarters = lengthInQuarters(length, meterOf(timeSignature));
  return quarters != null && Math.abs(quarters - (to - from)) <= TIME_TOLERANCE;
}

function sameTime(a, b, sameText) {
  return a == null || b == null ? sameText : Math.abs(a - b) <= TIME_TOLERANCE;
}
