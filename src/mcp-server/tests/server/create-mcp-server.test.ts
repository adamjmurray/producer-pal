// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { describe, expect, it, vi } from "vitest";
import {
  createMcpServer,
  STANDARD_TOOL_DEFS,
  TOOL_NAMES,
} from "#src/mcp-server/create-mcp-server.ts";
import { listWireTools } from "./mcp-client-test-helpers.ts";

type Profile = NonNullable<Parameters<typeof createMcpServer>[1]>;

const CLIP_HINT = " To hear an audio clip, use include sample-audio.";
const TRACK_HINT =
  "; to hear a clip's sample instead, use ppal-read-clip with include sample-audio";

/**
 * @param profile - Server options
 * @returns Every listed tool as JSON, by name
 */
async function listedTools(
  profile: Profile = {},
): Promise<Record<string, string>> {
  const tools = await listWireTools(createMcpServer(vi.fn(), profile));

  return Object.fromEntries(
    tools.map((tool) => [tool.name, JSON.stringify(tool)]),
  );
}

const callLiveApi = vi.fn(() => Promise.resolve({}));

describe("createMcpServer", () => {
  it("registers all standard tools without throwing", () => {
    expect(() => createMcpServer(callLiveApi)).not.toThrow();
  });

  // Regression: a param whose small-model mode trims enum values (an
  // excludeEnumValues override) targeting an enum without a top-level .default()
  // throws during registration, and the server is rebuilt per /mcp request with
  // the live smallModelMode flag — so such a tool breaks every request once
  // small-model mode is on. Build the full server in small-model mode to catch
  // this class of bug for every tool.
  it("registers all standard tools in small-model mode without throwing", () => {
    expect(() =>
      createMcpServer(callLiveApi, { smallModelMode: true }),
    ).not.toThrow();
  });

  it("registers the opt-in Live API tool only when enabled and not small-model", () => {
    expect(() =>
      createMcpServer(callLiveApi, { liveApiEnabled: true }),
    ).not.toThrow();
    expect(() =>
      createMcpServer(callLiveApi, {
        liveApiEnabled: true,
        smallModelMode: true,
      }),
    ).not.toThrow();
  });

  it("exposes a frozen TOOL_NAMES matching the standard tool defs", () => {
    expect(TOOL_NAMES).toHaveLength(STANDARD_TOOL_DEFS.length);
    expect(Object.isFrozen(TOOL_NAMES)).toBe(true);
  });
});

describe("sample-audio in the tool descriptions", () => {
  it.each(["barbeat", "midi-json", "stark"] as const)(
    "points to it from read-clip and read-track when offered (%s)",
    async (notation) => {
      const off = await listedTools({ notation });
      const on = await listedTools({ notation, sampleAudioEnabled: true });

      expect(on["ppal-read-clip"]).toContain(
        `"description":"Read clip settings, MIDI notes, audio properties, and automation.${CLIP_HINT} Returns overview by default.`,
      );
      expect(on["ppal-read-track"]).toContain(
        `audio-analysis = measurements from the track's PPal Analyzer device (not part of *)${TRACK_HINT}. \\"*\\" = all`,
      );
      expect(on["ppal-read-track"]?.replace(TRACK_HINT, "")).toBe(
        off["ppal-read-track"],
      );

      // Nothing else changes, and no tool mentions it while it's off.
      const changed = TOOL_NAMES.filter((name) => on[name] !== off[name]);

      expect(changed).toStrictEqual(["ppal-read-track", "ppal-read-clip"]);
      expect(JSON.stringify(off)).not.toContain("sample-audio");
      expect(off["ppal-read-clip"]).toContain(
        '"description":"Read clip settings, MIDI notes, audio properties, and automation. Returns overview by default.',
      );
    },
  );

  it.each(["barbeat", "midi-json", "stark"] as const)(
    "never reaches a small model (%s)",
    async (notation) => {
      const small = { notation, smallModelMode: true };
      const on = await listedTools({ ...small, sampleAudioEnabled: true });

      expect(on).toStrictEqual(await listedTools(small));
      expect(JSON.stringify(on)).not.toContain("sample-audio");
    },
  );

  it("isn't mentioned by read-track when read-clip is withheld", async () => {
    const tools = TOOL_NAMES.filter((name) => name !== "ppal-read-clip");
    const on = await listedTools({ tools, sampleAudioEnabled: true });

    expect(on).toStrictEqual(await listedTools({ tools }));
    expect(JSON.stringify(on)).not.toContain("sample-audio");
  });
});
