// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

// Telling whether a delete landed, without looking up the id that just died.
// Live prints "invalid id" in the Max Console for every lookup of an id that no
// longer exists, so code that expects an id to be dead reads the list that held
// the object instead.

import { targetLabel } from "#src/tools/shared/validation/object-path-for-api.ts";

/** An object's own place in the list that holds it: its parent, and which list. */
const LISTED_IN =
  /^(.+) (tracks|return_tracks|scenes|devices|return_chains|chains|arrangement_clips) \d+$|^(.+ clip_slots \d+) (clip)$/;

/**
 * Starts a delete's confirmation. Call it just before the delete, then call the
 * result once the delete has run.
 *
 * Live refuses some deletes without saying so — the call returns the same thing
 * either way — so whether the object is still there is the only signal. Ask
 * the list that held it, not the object the delete ran through: measured on
 * 12.4.3, that one still reports its old id and path afterward.
 * @param type - The tool-level type, for the reason
 * @param id - The object ID
 * @param object - The object about to be deleted
 * @returns A check that gives null if the object is gone, else why it survived
 */
export function confirmDeletion(
  type: string,
  id: string,
  object: LiveAPI,
): () => string | null {
  const stillThere = watchObject(object, id);

  return () =>
    stillThere()
      ? `${type} ${targetLabel(LiveAPI.from(id))} still exists, so Live did not delete it`
      : null;
}

/**
 * Starts watching one object, before something that may remove it.
 *
 * Reads the list the object sits in (its parent's tracks, devices, chains…),
 * which stays quiet when the object is gone. A lookup of the dead id would
 * not. When the object isn't in a list now, falls back to the lookup: right
 * and loud beats quiet and wrong.
 * @param object - The object, while it still exists
 * @param id - Its ID
 * @returns A check, read after the fact, for whether the object is still there
 */
export function watchObject(object: LiveAPI, id: string): () => boolean {
  const [, parent, list, slot, slotList] = LISTED_IN.exec(object.path) ?? [];
  const parentPath = parent ?? slot;
  const listName = list ?? slotList;

  if (parentPath != null && listName != null) {
    // Held only until the delete is confirmed, never past the request.
    const parentApi = LiveAPI.from(parentPath);
    const isListed = (): boolean => listedIn(parentApi, listName, id);

    if (isListed()) {
      return isListed;
    }
  }

  return () => LiveAPI.from(id).exists();
}

/**
 * Whether a list in the Live Set holds an id, read without looking the id up.
 * @param parentPath - Path of the object that owns the list
 * @param listName - The list, e.g. `tracks`
 * @param id - The object ID
 * @returns True when the id is in the list
 */
export function listsId(
  parentPath: string,
  listName: string,
  id: string,
): boolean {
  return listedIn(LiveAPI.from(parentPath), listName, id);
}

function listedIn(parent: LiveAPI, listName: string, id: string): boolean {
  return parent.getChildIds(listName).includes(`id ${id.replace(/^id /, "")}`);
}
