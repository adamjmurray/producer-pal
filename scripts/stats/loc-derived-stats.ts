// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

/**
 * Derived statistics printers for the LOC report.
 */

import { styleText } from "node:util";
import { type Styler, makeCliRow, makeCliSep } from "./loc-printers.ts";
import { type GroupStats, CODE_GROUPS } from "./loc.ts";
import { mdRow, printCliTitle } from "./stats-tables.ts";

interface DerivedRow {
  tree: string;
  linesPerFunc: number;
  linesPerFile: number;
  commentPct: number;
}

/**
 * Compute derived stats for code trees from group stats.
 * @param groups - All group stats
 * @returns Derived stats per code tree plus an overall row
 */
function computeDerivedStats(groups: GroupStats[]): DerivedRow[] {
  const codeGroups = groups.filter((g) => CODE_GROUPS.has(g.group as never));
  const trees = [...new Set(codeGroups.map((g) => g.group))];

  const rows: DerivedRow[] = trees.map((tree) => {
    const src = codeGroups.find(
      (g) => g.group === tree && g.category === "source",
    );
    const srcCode = src?.code ?? 0;
    const srcFuncs = src?.functions ?? 0;
    const srcFiles = src?.files ?? 0;
    const srcComment = src?.comment ?? 0;

    return {
      tree,
      linesPerFunc: srcFuncs > 0 ? srcCode / srcFuncs : 0,
      linesPerFile: srcFiles > 0 ? srcCode / srcFiles : 0,
      commentPct:
        srcCode + srcComment > 0
          ? (srcComment / (srcComment + srcCode)) * 100
          : 0,
    };
  });

  // Overall row
  const allSrc = codeGroups.filter((g) => g.category === "source");
  const totalSrcCode = allSrc.reduce((s, g) => s + g.code, 0);
  const totalSrcFuncs = allSrc.reduce((s, g) => s + g.functions, 0);
  const totalSrcFiles = allSrc.reduce((s, g) => s + g.files, 0);
  const totalSrcComment = allSrc.reduce((s, g) => s + g.comment, 0);

  rows.push({
    tree: "Overall",
    linesPerFunc: totalSrcFuncs > 0 ? totalSrcCode / totalSrcFuncs : 0,
    linesPerFile: totalSrcFiles > 0 ? totalSrcCode / totalSrcFiles : 0,
    commentPct:
      totalSrcCode + totalSrcComment > 0
        ? (totalSrcComment / (totalSrcComment + totalSrcCode)) * 100
        : 0,
  });

  return rows;
}

/**
 * Format a row's values as strings.
 * @param r - Derived row
 * @returns Array of formatted values
 */
function fmtRow(r: DerivedRow): string[] {
  return [r.tree, d(r.linesPerFunc), d(r.linesPerFile), `${d(r.commentPct)}%`];
}

/**
 * Format to 1 decimal place.
 * @param n - Number to format
 * @returns Formatted string
 */
function d(n: number): string {
  return n.toFixed(1);
}

/**
 * Print CLI-formatted derived stats table.
 * @param groups - All group stats
 */
export function printCliDerivedStats(groups: GroupStats[]): void {
  const rows = computeDerivedStats(groups);

  const widths = [
    Math.max("Tree".length, ...rows.map((r) => r.tree.length)),
    Math.max("Avg Lines/Func".length, 6),
    Math.max("Avg Lines/File".length, 6),
    Math.max("Comment%".length, 6),
  ];

  const row = makeCliRow(widths);
  const sep = makeCliSep(widths);

  printCliTitle("General Stats");
  console.log(row(["Tree", "Avg Lines/Func", "Avg Lines/File", "Comment%"]));
  console.log(sep);

  const lastIdx = rows.length - 1;

  for (let i = 0; i < rows.length; i++) {
    const r = rows[i] as DerivedRow;
    const isOverall = i === lastIdx;
    const color: Styler = isOverall
      ? (s) => styleText(["yellow", "bold"], s)
      : (s) => styleText("green", s);

    if (isOverall) {
      console.log(sep);
    }

    console.log(row(fmtRow(r), color));
  }
}

/**
 * Print markdown-formatted derived stats table.
 * @param groups - All group stats
 */
export function printMarkdownDerivedStats(groups: GroupStats[]): void {
  const rows = computeDerivedStats(groups);

  console.log("\n## General Stats\n");
  console.log(mdRow(["Tree", "Avg Lines/Func", "Avg Lines/File", "Comment %"]));
  console.log("| :-- | --: | --: | --: |");

  const lastIdx = rows.length - 1;

  for (let i = 0; i < rows.length; i++) {
    const r = rows[i] as DerivedRow;
    const isOverall = i === lastIdx;
    const vals = fmtRow(r);
    const wrapped = isOverall ? vals.map((s) => `**${s}**`) : vals;

    console.log(mdRow(wrapped));
  }

  console.log();
}
