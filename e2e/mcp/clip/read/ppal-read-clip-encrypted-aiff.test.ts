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
import { connectMcp } from "#evals/chat/mcp.ts";
import { MCP_URL } from "#evals/shared/mcp-url.ts";
import {
  ABLETON_COMPRESSION,
  readAifcFormat,
} from "#src/mcp-server/rpc/audio-files/aiff/read-aifc-format.ts";
import { libraryCfgFiles } from "#src/mcp-server/live-library/query/user-library-path.ts";
import { SAMPLE_AUDIO_HEADER } from "#src/shared/config.ts";
import {
  callToolAndSettle,
  type CreateTrackResult,
  parseToolResult,
  setConfig,
  setupMcpTestContext,
  trackIndexFromPath,
} from "../../mcp-test-helpers.ts";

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

const sample = await findInPackFolders();

describe.skipIf(sample == null)("sample-audio on an encrypted AIFF", () => {
  const ctx = setupMcpTestContext();

  beforeEach(async () => {
    await setConfig({ liveApiEnabled: true });
  });

  it("attaches it as WAV, and leaves the undo history as it was", async () => {
    const client = ctx.client!;
    const track = parseToolResult<CreateTrackResult>(
      await callToolAndSettle(client, "ppal-create-track", {
        path: "t+",
        type: "audio",
      }),
    );
    const path = `t${trackIndexFromPath(track.path)}/s0`;

    await callToolAndSettle(client, "ppal-create-clip", {
      path,
      sampleFile: sample,
    });

    // The edit that one undo has to take back after the read.
    const before = await readTempo(client);
    const edited = before === 120 ? 130 : 120;

    await callToolAndSettle(client, "ppal-update-live-set", { tempo: edited });
    expect(await readTempo(client)).toBe(edited);

    const result = await readSampleAudio(path);

    expect(parseToolResult<{ sampleAudio?: string }>(result).sampleAudio).toBe(
      "attached",
    );

    const [audio, ...others] = result.content.filter(
      ({ type }) => type === "audio",
    );
    const wav = Buffer.from(audio?.data ?? "", "base64");

    expect(others).toStrictEqual([]);
    expect(audio?.mimeType).toBe("audio/wav");
    expect(wav.toString("latin1", 0, 4)).toBe("RIFF");
    expect(wav.toString("latin1", 8, 12)).toBe("WAVE");
    // Decoded, not silence.
    expect(wav.subarray(200).some((byte) => byte !== 0)).toBe(true);

    await callToolAndSettle(client, "ppal-live-api", {
      path: "live_set",
      operations: [{ type: "call", method: "undo" }],
    });
    expect(await readTempo(client)).toBe(before);
  });
});

interface AudioResult {
  content: Array<{ type: string; data?: string; mimeType?: string }>;
}

/**
 * Read a clip with sample-audio, turned on by header for this connection alone:
 * the setting itself is saved for the whole machine.
 * @param path - The clip's path
 * @returns The raw tool result
 */
async function readSampleAudio(path: string): Promise<AudioResult> {
  const { client } = await connectMcp(MCP_URL, {
    headers: { [SAMPLE_AUDIO_HEADER]: "true" },
  });

  try {
    return (await client.callTool({
      name: "ppal-read-clip",
      arguments: { path, include: ["sample-audio"] },
    })) as AudioResult;
  } finally {
    await client.close();
  }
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
 * @returns A small encrypted AIFF from the installed packs, or null
 */
async function findInPackFolders(): Promise<string | null> {
  for (const folder of [
    ...DEFAULT_PACK_FOLDERS,
    ...(await movedPackFolders()),
  ]) {
    const found = await findEncryptedAiff(folder);

    if (found != null) {
      return found;
    }
  }

  return null;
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
 * Find a small encrypted AIFF, stopping at the first.
 * @param folder - Where to look, subfolders included
 * @returns Its path, or null when there is none
 */
async function findEncryptedAiff(folder: string): Promise<string | null> {
  const entries = await readdir(folder, { withFileTypes: true }).catch(
    (): Dirent[] => [],
  );

  for (const entry of entries) {
    const path = join(folder, entry.name);

    if (entry.isDirectory()) {
      const found = await findEncryptedAiff(path);

      if (found != null) {
        return found;
      }
    } else if (/\.aiff?$/i.test(entry.name) && (await isEncrypted(path))) {
      return path;
    }
  }

  return null;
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
