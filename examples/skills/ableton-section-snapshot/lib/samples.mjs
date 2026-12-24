// samples.mjs - finding the audio files a snapshot's clips play.

import { existsSync } from "node:fs";

/**
 * @param {string} path - A path from macOS or Windows.
 * @returns {string} Its file name. node:path only splits on this machine's
 *   separator, and a snapshot can come from the other one.
 */
export function basename(path) {
  return path.split(/[/\\]/).pop();
}

/**
 * Find the file to make a clip from: where it was, else the same sample
 * already in this Set.
 * @param {object} clip - A saved audio clip.
 * @param {(clip: object) => string | undefined} inSet - Looks the sample up in
 *   the Set.
 * @returns {string | null} An absolute path, or null when it's nowhere.
 */
export function findSample(clip, inSet) {
  if (clip.sampleFile != null && existsSync(clip.sampleFile)) {
    return clip.sampleFile;
  }
  return inSet(clip) ?? null;
}
