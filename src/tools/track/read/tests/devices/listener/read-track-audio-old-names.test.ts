// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

// Saved skills and scripts still send `include: ["audio"]` and the audio*
// params: both keep working, and nothing published names them.

import { type McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { describe, expect, it, type Mock, vi } from "vitest";
import { z } from "zod";
import {
  type ModeContext,
  resolveModalDescription,
} from "#src/tools/shared/tool-framework/modal-config.ts";
import { resolveToolSchema } from "#src/tools/shared/tool-framework/resolve-tool-schema.ts";
import { readOneTrack } from "../../../read-track.ts";
import { toolDefReadTrack } from "../../../read-track.def.ts";
import {
  listenerOf,
  setupListenerTracks,
  T0,
  T1,
} from "./listener-fixtures.ts";

const OLD_PARAM = /\baudio(Range|Compare|Reference)/;

const MODES: [string, ModeContext][] = [
  ["default", {}],
  ["sample audio on", { sampleAudioEnabled: true }],
  ["small model", { smallModelMode: true }],
];

const schemas = (context: ModeContext): ReturnType<typeof resolveToolSchema> =>
  resolveToolSchema(toolDefReadTrack.toolOptions.inputSchema, context);

/** A call through the registered MCP handler. */
async function callTool(
  args: Record<string, unknown>,
): Promise<{ sent: unknown; texts: (string | undefined)[] }> {
  const server = { registerTool: vi.fn() };
  const callLiveApi = vi.fn().mockResolvedValue({ content: [] });

  toolDefReadTrack(server as unknown as McpServer, callLiveApi);

  const handler = (server.registerTool as Mock).mock.calls[0]![2] as (
    args: Record<string, unknown>,
    extra: { signal: AbortSignal },
  ) => Promise<{ content: { text?: string }[] }>;
  const result = await handler(args, { signal: new AbortController().signal });

  return {
    sent: callLiveApi.mock.calls[0]![1],
    texts: result.content.map((block) => block.text),
  };
}

describe("ppal-read-track's old audio names in the schema", () => {
  it.each(MODES)("publishes none of them (%s)", (_mode, context) => {
    const { published } = schemas(context);
    const json = z.toJSONSchema(z.object(published), { io: "input" });
    const text =
      JSON.stringify(json) +
      resolveModalDescription(
        toolDefReadTrack.toolOptions.description,
        context,
      );
    const include = json.properties?.include as { items: { enum: string[] } };

    expect(include.items.enum).not.toContain("audio");
    expect(text).not.toMatch(OLD_PARAM);
    expect(text).not.toMatch(/include audio(?!-)|\baudio = /);
  });

  it.each(MODES.slice(0, 2))(
    "reads the old include as audio-analysis (%s)",
    (_mode, context) => {
      const { validating, published } = schemas(context);

      // The SDK checks a call against `published`, the handler `validating`.
      for (const schema of [validating, published]) {
        expect(
          schema.include!.parse(["devices", "audio", "audio-analysis"]),
        ).toStrictEqual(["devices", "audio-analysis", "audio-analysis"]);
      }
    },
  );

  it("refuses both names in small-model mode, which leaves the include out", () => {
    const { validating } = schemas({ smallModelMode: true });

    expect(validating.include!.parse(["devices"])).toStrictEqual(["devices"]);

    for (const name of ["audio", "audio-analysis"]) {
      const refused = validating.include!.safeParse([name]);

      expect(refused.success).toBe(false);
      expect(refused.error?.message).not.toContain("audio");
    }

    expect(Object.keys(validating).join(" ")).not.toMatch(OLD_PARAM);
  });

  it("sends the new include on, and names the new param", async () => {
    const { sent, texts } = await callTool({
      path: "t0",
      include: ["audio"],
      audioRange: 3,
    });

    expect(sent).toStrictEqual({
      path: "t0",
      include: ["audio-analysis"],
      audioRange: "3",
    });
    expect(texts).toStrictEqual([
      'WARNING: "audioRange" accepted as a fallback; the parameter is "analysisRange"',
    ]);
  });

  it("says nothing about the old include on its own", async () => {
    const { texts } = await callTool({ path: "t0", include: ["audio"] });

    expect(texts).toStrictEqual([]);
  });
});

describe("readOneTrack with the old audio params", () => {
  const read = (args: Record<string, unknown>): unknown => {
    const heard = setupListenerTracks([
      { path: T0, id: "t0", listener: listenerOf() },
      { path: T1, id: "t1", listener: listenerOf(), mute: true },
    ]);
    const { audioAnalysis } = readOneTrack({
      path: "t0",
      include: ["audio-analysis"],
      ...args,
    });

    return { audioAnalysis, heard };
  };

  it("reads the same as with the new ones", () => {
    const old = read({
      audioRange: "3",
      audioCompare: "4",
      audioReference: "t1",
      audioReferenceRange: "2",
    });

    expect(old).toStrictEqual(
      read({
        analysisRange: "3",
        analysisCompare: "4",
        analysisReference: "t1",
        analysisReferenceRange: "2",
      }),
    );
    expect(old).not.toStrictEqual(read({}));
  });

  const NAMES = [
    ["analysisRange", "audioRange"],
    ["analysisCompare", "audioCompare"],
    ["analysisReference", "audioReference"],
    ["analysisReferenceRange", "audioReferenceRange"],
  ] as const;

  // A value that names nothing is still one the call sent: it isn't dropped,
  // which would read every bar instead.
  it.each(
    NAMES.flatMap(([name, old]) =>
      ["", "null"].map((value) => [name, old, value] as const),
    ),
  )("answers %s and %s alike when sent %j", (name, old, value) => {
    const canonical = read({ [name]: value });
    const quoted = JSON.stringify(read({ [old]: value }));

    expect(quoted).toContain(old);
    expect(JSON.parse(quoted.replaceAll(old, name))).toStrictEqual(canonical);
    expect(canonical).not.toStrictEqual(read({}));
  });

  it.each(["audioRange", "audioCompare", "audioReferenceRange"])(
    "quotes %s as it was sent when it can't be read",
    (name) => {
      expect(read({ [name]: "soon" })).toStrictEqual({
        audioAnalysis: expect.stringMatching(
          new RegExp(`^${name} "soon" is not a bar range`),
        ),
        heard: [],
      });
    },
  );

  it("quotes audioReference as it was sent when it names no track", () => {
    expect(read({ audioReference: "x9" })).toStrictEqual(
      expect.objectContaining({
        audioAnalysis: expect.stringContaining('audioReference "x9"'),
      }),
    );
  });
});
