#!/usr/bin/env node
// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

// Run after `npm run tag`, once the tag is pushed. Drafts the GitHub release and
// attaches its files; publishing stays a manual step. See dev/process/releasing.md.
//
// --dry-run does every check and builds the files, then prints the gh command
// instead of running it.

import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import {
  CODEX_ZIP_FILENAME,
  writeCodexPluginZip,
} from "../../../desktop-extension/codex-plugin-zip.ts";
import { fail } from "../fail.ts";
import {
  planRelease,
  readExistingRelease,
  type ReleasePlan,
} from "./existing-release.ts";
import { createReleaseArgs, uploadReleaseArgs } from "./gh-release-args.ts";
import { releaseDownloadUrl, tarballFilename } from "./release-downloads.ts";
import { releaseNotes } from "./release-notes.ts";
import { checkRemoteTag } from "./remote-tag.ts";
import { gitIn, readCheckout } from "../build-info.ts";
import {
  assertDeviceCopies,
  checkFrozenDevice,
  FROZEN_DEVICE_FILENAME,
} from "../frozen-device.ts";
import { MCPB_FILENAME } from "../packaged/packaged-mcpb.ts";
import { checkPackagedRelease } from "../packaged/packaged-release.ts";
import { releaseTag } from "../../version/release-tag.ts";
import { npmCommand } from "../../../../npm/npm-run-command.ts";
import { errorMessage } from "#src/shared/error-message.ts";
import pkg from "../../../../../package.json" with { type: "json" };

const rootDir = join(import.meta.dirname, "../../../../..");
const releaseDir = join(rootDir, "release");
const notesFile = "release/release-notes.md";

const { version } = pkg;
const tag = releaseTag(version);

createGithubRelease();

/** Check everything, build the files, then draft the release. */
function createGithubRelease(): void {
  const dryRun = readDryRun();

  checkReady();

  // Before building, so a refusal leaves the files in release/ alone.
  const plan = planRelease(findRelease(), version);

  if (plan.action === "refuse") {
    fail(...plan.lines);
  }

  const assets = buildAssets();
  const args = ghArgs(plan, assets);

  if (dryRun) {
    printDryRun(plan, args);

    return;
  }

  const output = gh(args);
  const url = plan.action === "create" ? output : plan.url;

  console.log(
    plan.action === "create"
      ? `\n✅ Drafted the GitHub release for ${tag}`
      : `\n✅ Replaced the files in the ${tag} draft (its notes are unchanged)`,
  );
  console.log("\nNothing is public yet. Review it and publish it by hand:");
  console.log(`   ${url}\n`);
}

/**
 * Read the command line.
 *
 * @returns Whether this is a dry run
 */
function readDryRun(): boolean {
  const args = process.argv.slice(2);
  const unknown = args.find((arg) => arg !== "--dry-run");

  if (unknown != null) {
    fail(
      `Unknown argument: ${unknown}`,
      "Usage: npm run release:github [-- --dry-run]",
    );
  }

  // npm keeps the flag for itself when the `--` is left out.
  return args.length > 0 || process.env.npm_config_dry_run === "true";
}

/** Refuse unless release/ is this checkout's package and its tag is pushed. */
function checkReady(): void {
  const git = gitIn(rootDir);
  const checkout = readCheckout(git);
  const refusal =
    checkPackagedRelease({ rootDir, version, checkout }) ??
    checkFrozenDevice({ releaseDir, version })?.split("\n");

  if (refusal != null) {
    fail(...refusal);
  }

  let lsRemote: string;

  try {
    const ref = `refs/tags/${tag}`;

    lsRemote = git("ls-remote", "--tags", "origin", ref, `${ref}^{}`);
  } catch (error) {
    fail(`Could not check origin for ${tag}.`, errorMessage(error));
  }

  const tagRefusal = checkRemoteTag(lsRemote, version, checkout.head);

  if (tagRefusal != null) {
    fail(...tagRefusal);
  }
}

/**
 * Look up the tag's GitHub release.
 *
 * @returns The release, or null when there is none
 */
function findRelease(): ReturnType<typeof readExistingRelease> {
  const result = spawnSync(
    "gh",
    ["release", "view", tag, "--json", "isDraft,url"],
    { cwd: rootDir, encoding: "utf8" },
  );

  if (result.error != null) {
    fail(
      `Could not run gh: ${result.error.message}`,
      "Install the GitHub CLI (https://cli.github.com), then run `gh auth login`.",
    );
  }

  try {
    return readExistingRelease(result);
  } catch (error) {
    return fail(
      `Could not check GitHub for a ${tag} release.`,
      errorMessage(error),
      "If you are signed out, run `gh auth login`.",
    );
  }
}

/**
 * Pack the npm tarball and the ChatGPT plugin that runs it.
 *
 * @returns Every file to attach, relative to the repo root
 */
function buildAssets(): string[] {
  const tarball = tarballFilename(version);

  try {
    assertDeviceCopies(join(releaseDir, FROZEN_DEVICE_FILENAME), [
      join(rootDir, "npm"),
    ]);
  } catch (error) {
    fail(
      "npm/ doesn't hold the release's device.",
      errorMessage(error),
      "Run `npm run release:mcpb` again.",
    );
  }

  rmSync(join(releaseDir, tarball), { force: true });

  // --dry-run=false: an npm-level --dry-run is inherited, and would pack nothing.
  const [command, args] = npmCommand([
    "pack",
    "--dry-run=false",
    "--pack-destination",
    releaseDir,
  ]);

  try {
    execFileSync(command, args, {
      cwd: join(rootDir, "npm"),
      stdio: "inherit",
    });
  } catch (error) {
    fail("npm pack failed.", errorMessage(error));
  }

  if (!existsSync(join(releaseDir, tarball))) {
    fail(
      `npm pack did not write release/${tarball}.`,
      "npm/package.json may carry a different version. Fix with:",
      `   npm run version:bump:to -- ${version}`,
    );
  }

  writeCodexPluginZip(
    join(releaseDir, CODEX_ZIP_FILENAME),
    releaseDownloadUrl(version, tarball),
  );

  return [
    FROZEN_DEVICE_FILENAME,
    MCPB_FILENAME,
    tarball,
    CODEX_ZIP_FILENAME,
  ].map((file) => `release/${file}`);
}

/**
 * Build the gh arguments for a plan, writing the notes file if it needs one.
 *
 * @param plan - Create the release, or replace a draft's files
 * @param assets - Files to attach
 * @returns Arguments for `gh`
 */
function ghArgs(plan: ReleasePlan, assets: string[]): string[] {
  if (plan.action !== "create") {
    return uploadReleaseArgs(version, assets);
  }

  writeFileSync(join(rootDir, notesFile), releaseNotes(version));

  return createReleaseArgs({ version, notesFile, assets });
}

/**
 * Show what a real run would do.
 *
 * @param plan - Create the release, or replace a draft's files
 * @param args - Arguments for `gh`
 */
function printDryRun(plan: ReleasePlan, args: string[]): void {
  console.log("\nDry run: GitHub was not changed. A real run would do:\n");
  console.log(`   gh ${args.join(" ")}\n`);

  if (plan.action === "create") {
    console.log(`With these notes:\n\n${releaseNotes(version)}`);
  } else {
    console.log("The draft's notes would stay as they are.\n");
  }
}

/**
 * Run gh, showing its progress and errors.
 *
 * @param args - Arguments for `gh`
 * @returns Its trimmed stdout
 */
function gh(args: string[]): string {
  try {
    return execFileSync("gh", args, {
      cwd: rootDir,
      encoding: "utf8",
      stdio: ["inherit", "pipe", "inherit"],
    }).trim();
  } catch (error) {
    return fail(
      "gh failed, so the release may be missing files.",
      errorMessage(error),
      "Fix the cause and run `npm run release:github` again.",
    );
  }
}
