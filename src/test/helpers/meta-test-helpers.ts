// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { type ExpectStatic } from "vitest";
import { isTestFile, TEST_DIR_NAMES } from "./test-file-classification.ts";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

/** Project root directory */
export const projectRoot: string = path.resolve(__dirname, "../../..");

/**
 * @param file - An absolute path
 * @param from - The directory to measure from
 * @returns The path from `from`, with `/` separators on every OS
 */
export function repoPath(file: string, from: string = projectRoot): string {
  return path.relative(from, file).split(path.sep).join("/");
}

/** Where the test Live Sets and presets live, relative to the project root */
export const TEST_LIVE_SET_DIRS = ["e2e/live-sets", "evals/live-sets"];

interface OversizedFolder {
  path: string;
  count: number;
}

/**
 * Recursively find folders exceeding an item limit
 * @param dirPath - Directory to scan
 * @param excludeDirs - Folders not to descend into, each a bare name or a project-relative path
 * @param maxItems - Maximum items allowed per folder
 * @param ignoreItems - Items to ignore in count
 * @returns Folders over limit
 */
export function findOversizedFolders(
  dirPath: string,
  excludeDirs: string[],
  maxItems: number,
  ignoreItems: Set<string> = new Set([".DS_Store"]),
): OversizedFolder[] {
  const results: OversizedFolder[] = [];
  const items = fs.readdirSync(dirPath).filter(
    (item) =>
      !ignoreItems.has(item) &&
      // Live writes a .asd analysis cache beside every sample it loads
      !item.endsWith(".asd") &&
      !isGitIgnored(dirPath, item),
  );

  if (items.length > maxItems) {
    results.push({
      path: repoPath(dirPath),
      count: items.length,
    });
  }

  for (const item of items) {
    const fullPath = path.join(dirPath, item);

    if (
      excludeDirs.includes(item) ||
      excludeDirs.includes(repoPath(fullPath))
    ) {
      continue;
    }

    if (fs.statSync(fullPath).isDirectory()) {
      results.push(
        ...findOversizedFolders(fullPath, excludeDirs, maxItems, ignoreItems),
      );
    }
  }

  return results;
}

/** .gitignore entries, slashes trimmed off both ends */
const GITIGNORE_ENTRIES: string[] = fs
  .readFileSync(path.join(projectRoot, ".gitignore"), "utf8")
  .split("\n")
  .map((line) => line.trim())
  .filter((line) => line && !line.startsWith("#"))
  .map((line) => line.replace(/^\//, "").replace(/\/$/, ""));

/** Gitignored directory names parsed from .gitignore (simple name-only entries) */
const GITIGNORED_DIRS: Set<string> = new Set(
  GITIGNORE_ENTRIES.filter(
    (line) => !line.includes("*") && !line.includes("!"),
  ),
);

/** Folders whose contents are ignored (`.claude/*`), so session worktrees aren't scanned */
const IGNORED_CONTENTS: Set<string> = new Set(
  GITIGNORE_ENTRIES.filter((line) => /^[^*!]+\/\*$/.test(line)).map((line) =>
    line.slice(0, -2),
  ),
);

/** Paths kept back from an ignore (`!.claude/skills`) */
const KEPT_PATHS: Set<string> = new Set(
  GITIGNORE_ENTRIES.filter((line) => line.startsWith("!")).map((line) =>
    line.slice(1).replace(/^\//, ""),
  ),
);

/**
 * Check if an item is gitignored (simple name match against .gitignore entries)
 *
 * @param dirPath - Parent directory
 * @param item - File or directory name
 * @returns True if the item is gitignored
 */
function isGitIgnored(dirPath: string, item: string): boolean {
  const relativePath = repoPath(path.join(dirPath, item));

  return (
    GITIGNORED_DIRS.has(item) ||
    GITIGNORED_DIRS.has(relativePath) ||
    (IGNORED_CONTENTS.has(repoPath(dirPath)) && !KEPT_PATHS.has(relativePath))
  );
}

/**
 * Folders the size limit doesn't apply to. The limit keeps code folders
 * navigable; test-fixture media is content, where the file count is the point
 * and the Live Sets reference the paths, so splitting it would break them.
 */
const SIZE_LIMIT_EXCLUDED_DIRS: string[] = [
  "node_modules",
  path.join("e2e", "live-sets", "samples"),
];

/**
 * Assert that no folders exceed the item limit, with a detailed failure message
 * @param dirPath - Directory to check
 * @param maxItems - Maximum items allowed
 * @param expect - Vitest expect function
 */
export function assertFolderSizeLimit(
  dirPath: string,
  maxItems: number,
  expect: ExpectStatic,
): void {
  if (!fs.existsSync(dirPath)) {
    return;
  }

  const oversized = findOversizedFolders(
    dirPath,
    SIZE_LIMIT_EXCLUDED_DIRS,
    maxItems,
  );

  if (oversized.length > 0) {
    const details = oversized
      .map((f) => `  - ${f.path}: ${f.count} items`)
      .join("\n");

    expect.fail(
      `Found ${oversized.length} folder(s) exceeding ${maxItems} items:\n${details}\n\n` +
        `Consider splitting these folders into subdirectories.`,
    );
  }
}

interface TestHeavyFolder {
  path: string;
  testCount: number;
  sourceCount: number;
}

/** Directories that are expected to contain mostly test files */
const TEST_HEAVY_SKIP_DIRS: Set<string> = new Set([
  "node_modules",
  ...TEST_DIR_NAMES,
]);

/**
 * Recursively find folders where test files outnumber source files
 * @param dirPath - Directory to scan
 * @param minTestFiles - Minimum test files to trigger (default 3)
 * @returns Folders where testFiles >= 2 * sourceFiles
 */
export function findTestHeavyFolders(
  dirPath: string,
  minTestFiles: number = 3,
): TestHeavyFolder[] {
  const results: TestHeavyFolder[] = [];

  if (!fs.existsSync(dirPath)) {
    return results;
  }

  const items = fs.readdirSync(dirPath);
  let testCount = 0;
  let sourceCount = 0;

  for (const item of items) {
    const fullPath = path.join(dirPath, item);
    const stat = fs.statSync(fullPath);

    if (stat.isDirectory()) {
      if (!TEST_HEAVY_SKIP_DIRS.has(item)) {
        results.push(...findTestHeavyFolders(fullPath, minTestFiles));
      }
    } else if (SOURCE_EXTENSIONS.has(path.extname(item))) {
      if (isTestFile(repoPath(fullPath))) {
        testCount++;
      } else {
        sourceCount++;
      }
    }
  }

  if (
    testCount >= minTestFiles &&
    sourceCount > 0 &&
    testCount >= 2 * sourceCount
  ) {
    results.push({
      path: repoPath(dirPath),
      testCount,
      sourceCount,
    });
  }

  return results;
}

/**
 * Assert that no folders have test files outnumbering source files
 * @param dirPath - Directory to check
 * @param expect - Vitest expect function
 */
export function assertTestFileRatio(
  dirPath: string,
  expect: ExpectStatic,
): void {
  if (!fs.existsSync(dirPath)) {
    return;
  }

  const violations = findTestHeavyFolders(dirPath);

  if (violations.length > 0) {
    const details = violations
      .map(
        (f) =>
          `  - ${f.path}: ${f.testCount} test files, ${f.sourceCount} source files`,
      )
      .join("\n");

    expect.fail(
      `Found ${violations.length} folder(s) where test files outnumber source files:\n${details}\n\n` +
        `Move test files to a tests/ subdirectory.`,
    );
  }
}

interface PatternMatch {
  file: string;
  line: number;
  match: string;
}

/**
 * Count pattern occurrences in files and return matches
 * @param files - Files to search
 * @param pattern - Pattern to match
 * @returns Matches found
 */
export function countPatternOccurrences(
  files: string[],
  pattern: RegExp,
): PatternMatch[] {
  const matches: PatternMatch[] = [];
  const wholeFile = wholeFilePattern(pattern);

  for (const file of files) {
    const content = fs.readFileSync(file, "utf8");

    if (wholeFile != null && !wholeFile.test(content)) {
      continue;
    }

    const lines = content.split("\n");

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];

      if (line && pattern.test(line)) {
        matches.push({
          file: repoPath(file),
          line: i + 1,
          match: line.trim(),
        });
      }
    }
  }

  return matches;
}

/**
 * A line pattern run over a whole file, to skip files with no matching line.
 * Multiline mode keeps `^`/`$` at line edges, so any line match is also a
 * whole-file match. A negative lookaround breaks that (it can see past the
 * line's edge), so those get no shortcut.
 * @param pattern - Pattern matched against single lines
 * @returns The whole-file pattern, or null when there is no safe one
 */
function wholeFilePattern(pattern: RegExp): RegExp | null {
  if (/\(\?<?!/.test(pattern.source)) {
    return null;
  }

  return new RegExp(
    pattern.source,
    `${pattern.flags.replaceAll(/[gmy]/g, "")}m`,
  );
}

/** Source file extensions */
const SOURCE_EXTENSIONS: Set<string> = new Set([".js", ".mjs", ".ts", ".tsx"]);

/** Text file extensions scanned by whole-repo content checks */
const TEXT_EXTENSIONS: Set<string> = new Set([
  ".ts",
  ".tsx",
  ".js",
  ".mjs",
  ".cjs",
  ".jsx",
  ".md",
  ".mdx",
  ".json",
  ".peggy",
  ".yml",
  ".yaml",
  ".html",
  ".css",
]);

/**
 * Recursively find every tracked text file in the repo, skipping node_modules,
 * .git, and gitignored entries. Used by whole-repo content guards.
 * @param rootDir - Directory to start from (defaults to the project root)
 * @returns Array of absolute file paths with text-like extensions
 */
export function findRepoTextFiles(rootDir: string = projectRoot): string[] {
  const results: string[] = [];

  for (const entry of fs.readdirSync(rootDir, { withFileTypes: true })) {
    const item = entry.name;

    if (item === "node_modules" || item === ".git") {
      continue;
    }

    if (isGitIgnored(rootDir, item)) {
      continue;
    }

    const fullPath = path.join(rootDir, item);

    if (isDirectory(entry, fullPath)) {
      results.push(...findRepoTextFiles(fullPath));
    } else if (TEXT_EXTENSIONS.has(path.extname(item))) {
      results.push(fullPath);
    }
  }

  return results;
}

/**
 * @param entry - A directory entry
 * @param fullPath - Its absolute path
 * @returns True for a directory, or a symlink to one
 */
function isDirectory(entry: fs.Dirent, fullPath: string): boolean {
  return (
    entry.isDirectory() ||
    (entry.isSymbolicLink() && fs.statSync(fullPath).isDirectory())
  );
}

/**
 * Recursively find files in a directory matching a filter
 * @param dirPath - Directory to scan
 * @param filter - Given a repo-relative path, returns true to include the file
 * @returns Array of absolute file paths
 */
function findFilesRecursive(
  dirPath: string,
  filter: (relPath: string) => boolean,
): string[] {
  let files = filesUnder.get(dirPath);

  if (files == null) {
    files = listFiles(dirPath).map((file) => [file, repoPath(file)]);
    filesUnder.set(dirPath, files);
  }

  return files.filter(([, relPath]) => filter(relPath)).map(([file]) => file);
}

/**
 * Each directory's files as [absolute, repo-relative] pairs. The scan tests
 * walk the same trees many times, and the tree doesn't change during a run.
 */
const filesUnder = new Map<string, [string, string][]>();

/**
 * Every file under a directory, outside node_modules
 * @param dirPath - Directory to scan
 * @returns Absolute paths, in directory order
 */
function listFiles(dirPath: string): string[] {
  const results: string[] = [];

  if (!fs.existsSync(dirPath)) {
    return results;
  }

  for (const entry of fs.readdirSync(dirPath, { withFileTypes: true })) {
    if (entry.name === "node_modules") {
      continue;
    }

    const fullPath = path.join(dirPath, entry.name);

    if (isDirectory(entry, fullPath)) {
      results.push(...listFiles(fullPath));
    } else {
      results.push(fullPath);
    }
  }

  return results;
}

/**
 * Recursively find all source files in a directory
 * @param dirPath - Directory to scan
 * @param excludeTests - Whether to exclude test files
 * @returns Array of file paths
 */
export function findSourceFiles(
  dirPath: string,
  excludeTests: boolean = false,
): string[] {
  return findFilesRecursive(dirPath, (relPath) => {
    if (!SOURCE_EXTENSIONS.has(path.extname(relPath))) {
      return false;
    }

    return !excludeTests || !isTestFile(relPath);
  });
}

/**
 * Visit every source file under some trees, except one
 * @param trees - Project-relative directories to scan
 * @param skip - Project-relative path to leave out (the calling test)
 * @param visit - Called with each file's absolute path, project-relative path and lines
 */
export function forEachSourceFile(
  trees: string[],
  skip: string,
  visit: (file: string, rel: string, lines: string[]) => void,
): void {
  for (const tree of trees) {
    for (const file of findSourceFiles(path.join(projectRoot, tree))) {
      const rel = repoPath(file);

      if (rel !== skip) {
        visit(file, rel, fs.readFileSync(file, "utf8").split("\n"));
      }
    }
  }
}

/**
 * Source files under a directory whose text matches a pattern. For the content
 * guards: a concept with one home should match in exactly one file.
 * @param dir - Project-relative directory, e.g. "src/tools"
 * @param pattern - What a copy of the concept looks like
 * @returns The matching files, as project-relative paths, sorted
 */
export function filesContaining(dir: string, pattern: RegExp): string[] {
  return findSourceFiles(path.join(projectRoot, dir), true)
    .filter((file) => pattern.test(fs.readFileSync(file, "utf8")))
    .map((file) => repoPath(file))
    .toSorted();
}

/**
 * Test files under a directory whose text matches a pattern, for a content
 * guard over test support rather than shipped source.
 * @param dir - Project-relative directory, e.g. "src/tools"
 * @param pattern - What a copy of the concept looks like
 * @returns The matching files, as project-relative paths, sorted
 */
export function testFilesContaining(dir: string, pattern: RegExp): string[] {
  return findTestFiles(path.join(projectRoot, dir))
    .filter((file) => pattern.test(fs.readFileSync(file, "utf8")))
    .map((file) => repoPath(file))
    .toSorted();
}

/**
 * Recursively find all test files in a directory
 * @param dirPath - Directory to scan
 * @returns Array of test file paths
 */
export function findTestFiles(dirPath: string): string[] {
  return findFilesRecursive(
    dirPath,
    (relPath) =>
      SOURCE_EXTENSIONS.has(path.extname(relPath)) && isTestFile(relPath),
  );
}

interface FileViolation {
  file: string;
  reason: string;
}

/**
 * Format file violations as a message string and throw if any exist
 * @param violations - Array of file violations
 * @param errorHeader - Error message header
 * @param errorFooter - Optional additional instructions appended after violations
 */
export function throwOnFileViolations(
  violations: FileViolation[],
  errorHeader: string,
  errorFooter?: string,
): void {
  if (violations.length > 0) {
    const message = violations
      .map((v) => `  ${v.file}: ${v.reason}`)
      .join("\n");
    const suffix = errorFooter ? `\n\n${errorFooter}` : "";

    throw new Error(`${errorHeader}:\n${message}${suffix}`);
  }
}

/**
 * Assert that pattern occurrences don't exceed limits
 * @param tree - Tree name (e.g., "src", "srcTests", "webui")
 * @param pattern - Pattern to match
 * @param limit - Maximum allowed occurrences
 * @param errorSuffix - Message suffix for failures
 * @param expect - Vitest expect function
 */
export function assertPatternLimit(
  tree: string,
  pattern: RegExp,
  limit: number,
  errorSuffix: string,
  expect: ExpectStatic,
): void {
  // "srcTests" checks only test files in src/
  const isTestTree = tree.endsWith("Tests");
  const dirName = isTestTree ? tree.slice(0, -5) : tree;
  const treePath = path.join(projectRoot, dirName);
  const files = isTestTree
    ? findTestFiles(treePath)
    : findSourceFiles(treePath, true); // excludeTests=true for source trees
  const matches = countPatternOccurrences(files, pattern);

  if (matches.length > limit) {
    const details = matches.map((m) => `  - ${m.file}:${m.line}`).join("\n");

    expect.fail(
      `Found ${matches.length} ${pattern.source} in ${tree} (max: ${limit}):\n${details}\n\n${errorSuffix}`,
    );
  }
}
