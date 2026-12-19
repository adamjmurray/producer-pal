// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

/**
 * The note an empty `kind: "preset"` search carries when racks match instead.
 * A drum kit or instrument rack is an .adg, which is kind device-group, so a
 * preset search for one finds nothing and the caller concludes it isn't
 * installed.
 *
 * Read-only: SELECT statements only.
 */

import { type DatabaseSync } from "node:sqlite";
import { type LibrarySearchArgs } from "../../library-types.ts";
import { buildCandidateWhere } from "../candidate-query.ts";
import { countCandidates } from "../count-candidates.ts";

/**
 * Say how many racks match when a preset search found nothing.
 *
 * @param db - Open database handle
 * @param args - The filters the answer was built from
 * @param parentId - Resolved inFolder parent, or undefined when no inFolder
 * @param found - How many items the search returned
 * @returns The note, or undefined when it doesn't apply or no rack matches
 */
export function rackKindNote(
  db: DatabaseSync,
  args: LibrarySearchArgs,
  parentId: number | undefined,
  found: number,
): string | undefined {
  if (args.kind !== "preset" || found > 0) {
    return undefined;
  }

  const count = countCandidates(
    db,
    buildCandidateWhere({ ...args, kind: "device-group" }, parentId),
  );

  if (count === 0) {
    return undefined;
  }

  const racks = count === 1 ? "rack (.adg) is" : "racks (.adg) are";

  return `${count} matching ${racks} kind device-group`;
}
