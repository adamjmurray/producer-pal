// fix-clip.mjs - writing what differs to one live clip.

import { ppal } from "./live.mjs";
import { quartersAsLength } from "./time.mjs";

/** Writing one of these can make a clip land on another. */
const NEEDS_ROOM = [
  "at",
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

/**
 * Whether anything can be done about these differences. No tool mutes or
 * unmutes a clip or a note. No tool clears a name either, and that isn't worth
 * a rebuild, which loses more.
 * @param {Record<string, [unknown, unknown]>} fields - From clipDiff.
 * @returns {boolean} True when it's worth trying.
 */
export function fixable(fields) {
  return Object.keys(fields).some(
    (f) =>
      f !== "mutedNotes" &&
      f !== "muted" &&
      (f !== "name" || nameOf({ name: fields.name[0] }) !== ""),
  );
}

/**
 * @param {object} want - The saved clip.
 * @param {Record<string, unknown>} fields - What differs, from clipDiff.
 * @returns {boolean} Whether fixing that can make the clip land on another.
 */
export function needsRoom(want, fields) {
  // Pitch changes how long an unwarped clip is.
  return (
    NEEDS_ROOM.some((field) => field in fields) ||
    ("pitchShift" in fields && !want.warping)
  );
}

/**
 * @param {{name?: string}} clip - A clip.
 * @returns {string} Its name, or "" for none. Live ignores a write of "".
 */
export function nameOf({ name }) {
  return (name ?? "").trim();
}

/**
 * @param {string} name - A clip's name.
 * @returns {string} How to write it: a comma would read as a list of names.
 */
export function escaped(name) {
  return name.replaceAll(",", "\\,");
}

/**
 * Write the fields that differ, in the order that keeps each write intact:
 * warping resets the region, pitch changes how long an unwarped clip is, and
 * the region decides how far the clip can reach. It doesn't move the clip.
 * @param {{id: string}} ref - The live clip; its id is kept current.
 * @param {object} want - The saved clip.
 * @param {Record<string, unknown>} fields - What differs, from clipDiff.
 * @returns {Promise<string[]>} What Live said about the writes, as when it
 *   refused one.
 */
export async function fix(ref, want, fields) {
  const said = [];
  const write = async (args) => said.push(await update(ref, args));
  const has = (...names) => names.some((name) => name in fields);

  if (has("warping")) {
    await write({ warping: want.warping });
  }
  const settings = Object.keys(SETTINGS).filter((field) => has(field));
  if (settings.length > 0) {
    const args = settings.map((f) => [f, want[f] ?? SETTINGS[f]]);
    await write({
      ...Object.fromEntries(args),
      ...(has("name") && { name: escaped(want.name ?? "") }),
    });
  }
  if (has("start", "length", "looping", "firstStart", "warping")) {
    await write({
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
    await write({ arrangementLength: quartersAsLength(want.to - want.from) });
  }
  if (has("notes")) {
    await write({
      preTransforms: "delete",
      ...(want.notes && { notes: want.notes }),
    });
  }
  return said.filter((detail) => detail != null);
}

/**
 * @param {{id: string}} ref - The live clip; its id is kept current.
 * @param {string} at - Where to, as bar|beat.
 * @param {object} [more] - Other settings to write with it.
 */
export async function move(ref, at, more) {
  const was = ref.id;
  const detail = await update(ref, { ...more, toPath: `[${at}]` });
  // A move re-creates the clip, so the same id means it stayed put.
  if (ref.id === was) {
    throw new Error(detail ?? `Live didn't move the clip to ${at}`);
  }
}

/**
 * Update a clip, following the new id it gets when it is re-created. Returns
 * what Live said about it, if anything; the next read shows the difference.
 */
async function update(ref, args) {
  const [result] = [
    await ppal("ppal-update-clip", { id: ref.id, ...args }),
  ].flat();
  ref.id = String(result?.id ?? ref.id);
  return result?.detail;
}
