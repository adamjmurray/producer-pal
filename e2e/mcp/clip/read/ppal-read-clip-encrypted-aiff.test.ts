// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

/**
 * E2E test for sample-audio on Ableton's encrypted AIFF, which Live decodes and
 * Producer Pal sends as WAV. The sample comes from the packs installed on this
 * machine, since it can't be committed. Skipped when there is none.
 *
 * Run with: npm run e2e:mcp -- ppal-read-clip-encrypted-aiff
 */
import { type Dirent } from "node:fs";
import { open, readdir, readFile, stat } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";
import { type Client } from "@modelcontextprotocol/sdk/client/index.js";
import { beforeEach, describe, expect, it } from "vitest";
import {
  ABLETON_COMPRESSION,
  readAifcFormat,
} from "#src/mcp-server/rpc/audio-files/aiff/read-aifc-format.ts";
import { libraryCfgFiles } from "#src/mcp-server/live-library/query/user-library-path.ts";
import {
  callToolAndSettle,
  parseToolResult,
  setConfig,
  setupMcpTestContext,
} from "../../mcp-test-helpers.ts";
import {
  createSampleClip,
  expectOneWav,
  readSampleAudio,
} from "./sample-audio-test-helpers.ts";

/** Live's default packs folder: under Music on macOS, Documents on Windows. */
const DEFAULT_PACK_FOLDERS = ["Music", "Documents"].map((parent) =>
  join(homedir(), parent, "Ableton", "Factory Packs"),
);

/** The packs folder in Library.cfg, set when the user has moved it. */
const PACKS_PATH = /<PreferredFactoryPacksInstallationPath Value="([^"]+)"/;

/** Keeps the test quick, and well under the 10 MB limit. */
const MAX_SAMPLE_BYTES = 2_000_000;

/** Packs hold a few near-empty placeholder files, which decode to silence. */
const MIN_SAMPLE_BYTES = 20_000;

/** Two files, so one can be read with the other still showing in the drop. */
const SAMPLES_WANTED = 2;

const samples = await findInPackFolders();

describe.skipIf(samples.length < SAMPLES_WANTED)(
  "sample-audio on an encrypted AIFF",
  () => {
    const ctx = setupMcpTestContext();

    beforeEach(async () => {
      await setConfig({ liveApiEnabled: true });
    });

    it("attaches it as WAV, and leaves the undo history as it was", async () => {
      const client = ctx.client!;
      const path = await createSampleClip(client, samples[0]!);
      const edit = await editTempo(client);

      const wav = expectOneWav(await readSampleAudio(path));

      // Decoded, not silence.
      expect(wav.subarray(200).some((byte) => byte !== 0)).toBe(true);

      await expectUndoTakesBack(client, edit);
    });

    // The drop can still show the last file read: always on Windows, and on
    // macOS once a Redo has loaded it back.
    it.each([
      { what: "the same file", other: 0, redo: false },
      { what: "another file", other: 1, redo: false },
      { what: "the same file, after a Redo", other: 0, redo: true },
      { what: "another file, after a Redo", other: 1, redo: true },
    ])("leaves the undo history alone reading over $what", async (scenario) => {
      const client = ctx.client!;
      const first = await createSampleClip(client, samples[scenario.other]!);
      const path =
        scenario.other === 0
          ? first
          : await createSampleClip(client, samples[0]!);

      expectOneWav(await readSampleAudio(first));

      if (scenario.redo) {
        await callLiveSet(client, "redo");
      }

      const edit = await editTempo(client);

      expectOneWav(await readSampleAudio(path));
      await expectUndoTakesBack(client, edit);
    });
  },
);

interface TempoEdit {
  before: number;
  edited: number;
}

/**
 * Make the edit that one undo has to take back after a read.
 * @param client - Connected MCP client
 * @returns The tempo before and after
 */
async function editTempo(client: Client): Promise<TempoEdit> {
  const before = await readTempo(client);
  const edited = before === 120 ? 130 : 120;

  await callToolAndSettle(client, "ppal-update-live-set", { tempo: edited });
  expect(await readTempo(client)).toBe(edited);

  return { before, edited };
}

/**
 * Check the read left the edit in place, and on top of the undo history.
 * @param client - Connected MCP client
 * @param edit - From {@link editTempo}
 * @param edit.before - The tempo one undo brings back
 * @param edit.edited - The tempo the read must leave
 */
async function expectUndoTakesBack(
  client: Client,
  { before, edited }: TempoEdit,
): Promise<void> {
  expect(await readTempo(client)).toBe(edited);
  await callLiveSet(client, "undo");
  expect(await readTempo(client)).toBe(before);
}

/**
 * @param client - Connected MCP client
 * @param method - `undo` or `redo`
 */
async function callLiveSet(client: Client, method: string): Promise<void> {
  await callToolAndSettle(client, "ppal-live-api", {
    path: "live_set",
    operations: [{ type: "call", method }],
  });
}

/**
 * @param client - Connected MCP client
 * @returns The Set's tempo
 */
async function readTempo(client: Client): Promise<number> {
  const result = await callToolAndSettle(client, "ppal-read-live-set", {});

  return parseToolResult<{ tempo: number }>(result).tempo;
}

/**
 * @returns Small encrypted AIFFs from the installed packs, as many as wanted
 */
async function findInPackFolders(): Promise<string[]> {
  const found: string[] = [];

  for (const folder of [
    ...DEFAULT_PACK_FOLDERS,
    ...(await movedPackFolders()),
  ]) {
    await findEncryptedAiffs(folder, found);
  }

  return found;
}

/**
 * @returns The packs folders named in the preferences of every installed Live
 */
async function movedPackFolders(): Promise<string[]> {
  const folders = new Set<string>();

  for (const file of await libraryCfgFiles()) {
    const xml = await readFile(file, "utf8").catch(() => "");
    const folder = PACKS_PATH.exec(xml)?.[1];

    if (folder != null) {
      folders.add(folder);
    }
  }

  return [...folders];
}

/**
 * Collect small encrypted AIFFs, stopping once there are enough.
 * @param folder - Where to look, subfolders included
 * @param found - Paths so far, added to in place
 */
async function findEncryptedAiffs(
  folder: string,
  found: string[],
): Promise<void> {
  const entries = await readdir(folder, { withFileTypes: true }).catch(
    (): Dirent[] => [],
  );

  for (const entry of entries) {
    if (found.length >= SAMPLES_WANTED) {
      return;
    }

    const path = join(folder, entry.name);

    if (entry.isDirectory()) {
      await findEncryptedAiffs(path, found);
    } else if (
      /\.aiff?$/i.test(entry.name) &&
      !found.includes(path) &&
      (await isEncrypted(path))
    ) {
      found.push(path);
    }
  }
}

/**
 * @param file - Absolute path of an AIFF
 * @returns Whether it is a small one in Ableton's encoding
 */
async function isEncrypted(file: string): Promise<boolean> {
  const { size } = await stat(file);

  if (size > MAX_SAMPLE_BYTES || size < MIN_SAMPLE_BYTES) {
    return false;
  }

  const handle = await open(file);

  try {
    const format = await readAifcFormat(async (position, length) => {
      const { buffer, bytesRead } = await handle.read({
        buffer: Buffer.alloc(length),
        position,
      });

      return buffer.subarray(0, bytesRead);
    });

    return format?.compression === ABLETON_COMPRESSION;
  } finally {
    await handle.close();
  }
}
