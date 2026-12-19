// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

/**
 * E2E tests for a sample on a Windows network share. Max reads such a path back
 * as `server:/share/…`, which no tool accepts, so Producer Pal spells it
 * `\\server\share\…` again. The share is the drive's own admin share
 * (`\\localhost\E$`), so no NAS is needed; the suite skips where that isn't
 * reachable.
 *
 * Run with: npm run e2e:mcp -- ppal-network-share-samples
 */
import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  callToolAndSettle,
  createMidiTrack,
  createTestDevice,
  parseToolResult,
  SAMPLE_FILE,
  setupMcpTestContext,
  trackIndexFromPath,
} from "../../mcp-test-helpers";

const [, drive, rest] = /^([A-Za-z]):\\(.*)$/.exec(SAMPLE_FILE) ?? [];
const SHARE_SAMPLE =
  drive == null ? "" : `\\\\localhost\\${drive}$\\${rest ?? ""}`;
const SHARE_REACHABLE =
  process.platform === "win32" && drive != null && existsSync(SHARE_SAMPLE);

const ctx = setupMcpTestContext();

/**
 * Call a tool, let Live settle, and parse the result.
 * @param name - The tool
 * @param args - Its arguments
 * @returns The parsed result
 */
async function call<T>(
  name: string,
  args: Record<string, unknown>,
): Promise<T> {
  return parseToolResult<T>(await callToolAndSettle(ctx.client!, name, args));
}

/**
 * Write a Simpler's sample.
 * @param id - The Simpler
 * @param value - The sample path
 * @returns The `sample` entry's value
 */
async function writeSample(id: string, value: string): Promise<unknown> {
  const { params } = await call<{ params: { value?: unknown }[] }>(
    "ppal-update-device",
    { id, params: [{ name: "sample", value }] },
  );

  return params[0]?.value;
}

describe.runIf(SHARE_REACHABLE)("a sample on a network share", () => {
  it("reads back as a path a Simpler and a clip both take", async () => {
    const midiTrack = await createMidiTrack(ctx.client!);
    const simpler = await createTestDevice(
      ctx.client!,
      "Simpler",
      `t${midiTrack}`,
    );

    expect(await writeSample(simpler, SHARE_SAMPLE)).toBe(SHARE_SAMPLE);

    const { sample } = await call<{ sample?: string }>("ppal-read-device", {
      id: simpler,
      include: ["sample"],
    });

    expect(sample).toBe(SHARE_SAMPLE);
    // Reloading what it holds answers with the value, not "not loaded".
    expect(await writeSample(simpler, sample!)).toBe(SHARE_SAMPLE);

    const audioTrack = await call<{ path: string }>("ppal-create-track", {
      type: "audio",
    });
    const clipPath = `t${trackIndexFromPath(audioTrack.path)}/s0`;

    await call("ppal-create-clip", { path: clipPath, sampleFile: sample });

    const clip = await call<{ sampleFile?: string }>("ppal-read-clip", {
      path: clipPath,
      include: ["sample"],
    });

    expect(clip.sampleFile).toBe(SHARE_SAMPLE);
  });
});
