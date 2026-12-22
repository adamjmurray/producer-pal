// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

/**
 * Counts of candidate files. Read-only: SELECT statements only.
 */

import { type DatabaseSync } from "node:sqlite";
import { CANDIDATE_FROM, type CandidateWhere } from "./candidate-query.ts";

/**
 * Count the distinct files a candidate WHERE matches.
 *
 * @param db - Open database handle
 * @param candidates - The conditions and params from buildCandidateWhere
 * @param join - Extra JOIN clause on the candidate files, if any
 * @returns How many files match
 */
export function countCandidates(
  db: DatabaseSync,
  candidates: CandidateWhere,
  join = "",
): number {
  const { where, params } = candidates;
  const row = db
    .prepare(
      `SELECT COUNT(DISTINCT f.file_id) AS n
       FROM ${CANDIDATE_FROM} ${join}
       WHERE ${where.join(" AND ")}`,
    )
    .get(...params) as { n: number };

  return row.n;
}
