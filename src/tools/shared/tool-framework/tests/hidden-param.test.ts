// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { type McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { describe, expect, it, type Mock, vi } from "vitest";
import { z, type ZodRawShape } from "zod";
import { defineTool, type ToolOptions } from "../define-tool.ts";
import {
  aliasParam,
  collectHiddenParams,
  deprecatedParam,
  getHiddenParam,
  hiddenParamWarnings,
  unlistedParam,
} from "../hidden-param.ts";
import { getParamModes, param } from "../modal-config.ts";
import { resolveToolSchema } from "../resolve-tool-schema.ts";
import { toolDefReadScene } from "#src/tools/scene/read-scene.def.ts";
import { trackPathFromIndex } from "#src/tools/shared/validation/helpers/path-from-index.ts";
import { registeredHandler } from "./registered-shape-test-helpers.ts";

/** The client abort signal define-tool forwards on every call. */
const WITH_SIGNAL = { signal: expect.any(AbortSignal) };

type MockServer = McpServer & { registerTool: Mock };

describe("deprecatedParam", () => {
  it("tags a schema without changing how it validates", () => {
    const schema = deprecatedParam(z.coerce.string().optional(), {
      replacedBy: "toPath",
    });

    expect(schema.parse(7)).toBe("7");
    expect(getHiddenParam(schema)).toStrictEqual({
      kind: "deprecated",
      replacedBy: "toPath",
    });
  });

  it("describes itself by its replacement, or by its guidance", () => {
    expect(
      deprecatedParam(z.string().optional(), { replacedBy: "toPath" })
        .description,
    ).toBe("deprecated: use toPath");
    expect(
      deprecatedParam(z.string().optional(), { guidance: "drop it" })
        .description,
    ).toBe("deprecated: drop it");
  });

  it("leaves published params untagged", () => {
    expect(getHiddenParam(z.string())).toBeUndefined();
    expect(
      getHiddenParam(param(z.string().optional(), { default: "a param" })),
    ).toBeUndefined();
  });

  // Both helpers tag the instance `.describe()` returns, so before the tags
  // carried across, wrapping one in the other silently dropped the inner one —
  // republishing a deprecated param, or losing a param's modes.
  it.each([
    [
      "deprecatedParam(param(...))",
      deprecatedParam(
        param(z.coerce.string().optional(), {
          default: "a param",
          smallModel: null,
        }),
        { replacedBy: "toPath" },
      ),
    ],
    [
      "param(deprecatedParam(...))",
      param(
        deprecatedParam(z.coerce.string().optional(), {
          replacedBy: "toPath",
        }),
        { default: "a param", smallModel: null },
      ),
    ],
  ])("composes with param() as %s", (_label, schema) => {
    expect(getHiddenParam(schema)).toStrictEqual({
      kind: "deprecated",
      replacedBy: "toPath",
    });
    expect(getParamModes(schema)?.smallModel).toBeNull();
  });

  // filterSchemaForSmallModel swaps the instance two ways when a mode is active:
  // a description override re-describes it, and an enum trim rebuilds it
  // outright. The tag has to survive both.
  it.each([
    [
      "a description override",
      deprecatedParam(
        param(z.coerce.string().optional(), {
          default: "a param",
          smallModel: "shorter",
        }),
        { replacedBy: "toPath" },
      ),
    ],
    [
      "an enum trim",
      deprecatedParam(
        param(z.array(z.enum(["a", "b"])).default([]), {
          default: "a param",
          smallModel: { excludeEnumValues: ["b"] },
        }),
        { replacedBy: "toPath" },
      ),
    ],
  ])("survives %s", (_label, toSlot) => {
    expect(
      Object.keys(
        resolveToolSchema({ toSlot }, { smallModelMode: true }).published,
      ),
    ).toStrictEqual([]);
  });
});

describe("aliasParam", () => {
  it("tags a schema without changing how it validates", () => {
    const schema = aliasParam(z.coerce.number().optional(), {
      canonical: "path",
      example: "t0/s1",
    });

    expect(schema.parse("7")).toBe(7);
    expect(getHiddenParam(schema)).toStrictEqual({
      kind: "alias",
      canonical: "path",
      example: "t0/s1",
    });
  });

  it("describes itself as an alias for the canonical param", () => {
    expect(
      aliasParam(z.string().optional(), { canonical: "path" }).description,
    ).toBe("alias for path");
  });

  it("composes with param()", () => {
    const schema = param(
      aliasParam(z.coerce.number().optional(), { canonical: "path" }),
      { default: "a param", smallModel: null },
    );

    expect(getHiddenParam(schema)).toStrictEqual({
      kind: "alias",
      canonical: "path",
    });
    expect(getParamModes(schema)?.smallModel).toBeNull();
  });
});

describe("unlistedParam", () => {
  const schema = { page: unlistedParam(z.coerce.number().optional()) };

  it("validates the param but does not publish it", () => {
    const { validating, published } = resolveToolSchema(schema, {});

    expect(validating).toHaveProperty("page");
    expect(published).not.toHaveProperty("page");
  });

  it("raises no warning when it is used", () => {
    expect(
      hiddenParamWarnings(["page"], collectHiddenParams(schema), { page: 2 }),
    ).toStrictEqual([]);
  });
});

describe("collectHiddenParams", () => {
  it("picks out only the hidden params, keeping why each is hidden", () => {
    expect(
      collectHiddenParams({
        path: z.string().optional(),
        slot: deprecatedParam(z.string().optional(), { replacedBy: "path" }),
        trackIndex: aliasParam(z.number().optional(), { canonical: "path" }),
      }),
    ).toStrictEqual({
      slot: { kind: "deprecated", replacedBy: "path" },
      trackIndex: { kind: "alias", canonical: "path" },
    });
  });

  it("returns nothing for a schema with no hidden params", () => {
    expect(collectHiddenParams({ toPath: z.string() })).toStrictEqual({});
  });
});

describe("hiddenParamWarnings", () => {
  const hidden = collectHiddenParams({
    slot: deprecatedParam(z.string().optional(), { replacedBy: "path" }),
    trackIndex: aliasParam(z.number().optional(), {
      canonical: "path",
      example: "t0/s1",
    }),
    sceneIndex: aliasParam(z.number().optional(), {
      canonical: "path",
      example: "t0/s1",
    }),
  });

  it("names the retired param and its replacement", () => {
    expect(hiddenParamWarnings(["slot"], hidden)).toStrictEqual([
      'WARNING: param "slot" is deprecated and will be removed; use "path" instead',
    ]);
  });

  // The replacement can be a shape the retired param never had, so the example
  // is what says how to write it.
  it("shows the replacement's example when the deprecation has one", () => {
    expect(
      hiddenParamWarnings(
        ["locator"],
        collectHiddenParams({
          locator: deprecatedParam(z.string().optional(), {
            replacedBy: "toPath",
            example: "t2[loc:Verse]",
          }),
        }),
      ),
    ).toStrictEqual([
      'WARNING: param "locator" is deprecated and will be removed; use "toPath" instead (e.g. toPath: "t2[loc:Verse]")',
    ]);
  });

  // A deprecated index says nothing about how to spell the path that replaces
  // it, so the example is read off the call's own args.
  it("reads the example off the args the call sent", () => {
    expect(
      hiddenParamWarnings(
        ["trackIndex"],
        collectHiddenParams({
          trackIndex: deprecatedParam(z.number().optional(), {
            replacedBy: "path",
            example: trackPathFromIndex,
          }),
        }),
        { trackIndex: 3 },
      ),
    ).toStrictEqual([
      'WARNING: param "trackIndex" is deprecated and will be removed; use "path" instead (e.g. path: "t3")',
    ]);
  });

  it("leaves the example out when the args don't determine one", () => {
    expect(
      hiddenParamWarnings(
        ["trackIndex"],
        collectHiddenParams({
          trackIndex: deprecatedParam(z.number().optional(), {
            replacedBy: "path",
            example: trackPathFromIndex,
          }),
        }),
      ),
    ).toStrictEqual([
      'WARNING: param "trackIndex" is deprecated and will be removed; use "path" instead',
    ]);
  });

  // A replacement that reads the value differently is the case a bare "use X
  // instead" gets wrong: the caller renames the param, keeps the value, and the
  // call quietly does something else.
  it("says how the replacement reads the value, when it differs", () => {
    expect(
      hiddenParamWarnings(
        ["split"],
        collectHiddenParams({
          split: deprecatedParam(z.string().optional(), {
            replacedBy: "arrangementSplit",
            note: "Positions are on the song timeline, not offsets from the clip's start.",
          }),
        }),
      ),
    ).toStrictEqual([
      'WARNING: param "split" is deprecated and will be removed; use "arrangementSplit" instead. Positions are on the song timeline, not offsets from the clip\'s start.',
    ]);
  });

  it("reads a note off the call's args when it is a function", () => {
    const withNote = collectHiddenParams({
      split: deprecatedParam(z.string().optional(), {
        replacedBy: "arrangementSplit",
        note: (args) => (args.split === "4" ? "Four is a lot." : undefined),
      }),
    });

    expect(
      hiddenParamWarnings(["split"], withNote, { split: "4" }),
    ).toStrictEqual([
      'WARNING: param "split" is deprecated and will be removed; use "arrangementSplit" instead. Four is a lot.',
    ]);
    expect(hiddenParamWarnings(["split"], withNote, {})).toStrictEqual([
      'WARNING: param "split" is deprecated and will be removed; use "arrangementSplit" instead',
    ]);
  });

  it("puts the note after the example when a deprecation has both", () => {
    expect(
      hiddenParamWarnings(
        ["takeLane"],
        collectHiddenParams({
          takeLane: deprecatedParam(z.string().optional(), {
            replacedBy: "path",
            example: "t0/l0",
            note: "Lanes count from 0 in a path.",
          }),
        }),
      ),
    ).toStrictEqual([
      'WARNING: param "takeLane" is deprecated and will be removed; use "path" instead (e.g. path: "t0/l0"). Lanes count from 0 in a path.',
    ]);
  });

  // Not every retirement has a successor param — the thing to do instead can
  // live outside the tools.
  it("gives the guidance when a deprecation has no replacement", () => {
    expect(
      hiddenParamWarnings(
        ["takeLaneName"],
        collectHiddenParams({
          takeLaneName: deprecatedParam(z.string().optional(), {
            guidance: "name the lane in Live",
          }),
        }),
      ),
    ).toStrictEqual([
      'WARNING: param "takeLaneName" is deprecated and will be removed; name the lane in Live',
    ]);
  });

  // Two halves of one destination are one mistake, so they read as one
  // correction rather than two near-identical lines.
  it("groups aliases by the param they fold into", () => {
    expect(
      hiddenParamWarnings(["trackIndex", "sceneIndex"], hidden),
    ).toStrictEqual([
      'WARNING: "trackIndex", "sceneIndex" accepted as a fallback; the parameter is "path" (e.g. path: "t0/s1")',
    ]);
  });

  it("omits the example when the alias has none", () => {
    expect(
      hiddenParamWarnings(
        ["trackIndex"],
        collectHiddenParams({
          trackIndex: aliasParam(z.number().optional(), { canonical: "path" }),
        }),
      ),
    ).toStrictEqual([
      'WARNING: "trackIndex" accepted as a fallback; the parameter is "path"',
    ]);
  });

  // ppal-select's trackId/sceneId/clipId/deviceId each select their own object,
  // so folding them into one `id` — which names one object — breaks the call.
  it("does not tell independent aliases to collapse into one canonical", () => {
    const independent = collectHiddenParams({
      trackId: aliasParam(z.string().optional(), {
        canonical: "id",
        independent: true,
      }),
      sceneId: aliasParam(z.string().optional(), {
        canonical: "id",
        independent: true,
      }),
    });

    expect(
      hiddenParamWarnings(["trackId", "sceneId"], independent),
    ).toStrictEqual([
      'WARNING: "trackId", "sceneId" accepted as fallbacks; "id" names one object, so keep them as they are for several',
    ]);

    // One alias really is collapsible, so that advice still stands.
    expect(hiddenParamWarnings(["trackId"], independent)).toStrictEqual([
      'WARNING: "trackId" accepted as a fallback; the parameter is "id"',
    ]);
  });

  it("says nothing when no hidden param was sent", () => {
    expect(hiddenParamWarnings([], hidden)).toStrictEqual([]);
  });

  // Both callers filter Object.keys(hidden), but the signature takes any key
  // list, and a visible param has nothing to correct.
  it("skips a key that isn't hidden", () => {
    expect(hiddenParamWarnings(["name", "slot"], hidden)).toStrictEqual([
      'WARNING: param "slot" is deprecated and will be removed; use "path" instead',
    ]);
  });
});

describe("defineTool with hidden params", () => {
  it("leaves the hidden params out of the published schema", () => {
    // The model reads the published schema, so this is what stops it learning
    // the retired name.
    const { mockServer } = register();

    expect(Object.keys(publishedShape(mockServer))).toStrictEqual([
      "id",
      "toPath",
    ]);
  });

  it("still validates and forwards a hidden param", () => {
    // Dropping it from the schema alone would have it stripped here, which is
    // the silent-destination-drop this whole mechanism exists to prevent.
    const { mockServer, mockCallLiveApi } = register();

    return registeredHandler(mockServer)({ id: "1", toSlot: 3 }).then(() => {
      expect(mockCallLiveApi).toHaveBeenCalledWith(
        "test-tool",
        {
          id: "1",
          // z.coerce.string() ran, so the hidden param is coerced like any other
          toSlot: "3",
        },
        WITH_SIGNAL,
      );
    });
  });

  it("warns that the param is deprecated, not that it was ignored", () => {
    const { mockServer } = register();

    return registeredHandler(mockServer)({ id: "1", toSlot: "2/0" }).then(
      (result) => {
        const texts = result.content.map((c) => c.text);

        expect(texts).toContain(
          'WARNING: param "toSlot" is deprecated and will be removed; use "toPath" instead',
        );
        expect(texts.join("\n")).not.toContain("ignored unexpected argument");
      },
    );
  });

  it("warns an alias caller which param is the real one", () => {
    const { mockServer } = register();

    return registeredHandler(mockServer)({ id: "1", toTrack: 2 }).then(
      (result) => {
        expect(result.content.map((c) => c.text)).toContain(
          'WARNING: "toTrack" accepted as a fallback; the parameter is "toPath" (e.g. toPath: "t0/s1")',
        );
      },
    );
  });

  // Models often send numbers as strings, and the example is read off the
  // args, so it has to see them after the schema coerces them.
  it("reads the example off an index sent as a string", async () => {
    const mockServer = { registerTool: vi.fn() } as unknown as MockServer;
    const mockCallLiveApi = vi
      .fn()
      .mockResolvedValue({ content: [{ type: "text", text: "success" }] });

    toolDefReadScene(mockServer, mockCallLiveApi);
    const result = await registeredHandler(mockServer)({ sceneIndex: "3" });

    expect(result.content.map((c) => c.text)).toContain(
      'WARNING: param "sceneIndex" is deprecated and will be removed; use "path" instead (e.g. path: "s3")',
    );
  });

  it("stays quiet when no hidden param is sent", () => {
    const { mockServer } = register();

    return registeredHandler(mockServer)({ id: "1", toPath: "t7" }).then(
      (result) => {
        expect(result.content.map((c) => c.text)).toStrictEqual(["success"]);
      },
    );
  });

  // The warning points the caller at the real name. Firing it for a value the
  // handler never honored points them at nothing.
  it.each([
    ["a JSON null", null],
    ['the string "null" that coerces into', "null"],
    ['the string "undefined"', "undefined"],
    ["an empty string", ""],
    ["whitespace only", "   "],
  ])("stays quiet when the hidden param is %s", (_label, toSlot) => {
    const { mockServer } = register();

    return registeredHandler(mockServer)({ id: "1", toSlot }).then((result) => {
      expect(result.content.map((c) => c.text)).toStrictEqual(["success"]);
    });
  });

  it("still reports genuinely unknown params as ignored", () => {
    const { mockServer } = register();

    return registeredHandler(mockServer)({ id: "1", bogus: 1 }).then(
      (result) => {
        expect(result.content.map((c) => c.text)).toContain(
          "WARNING: ignored unexpected argument(s): bogus",
        );
      },
    );
  });
});

/**
 * Register a tool carrying one deprecated param and one alias param.
 * @returns Mock server and callLiveApi mock
 */
function register(): { mockServer: MockServer; mockCallLiveApi: Mock } {
  const options: ToolOptions = {
    description: "Test",
    inputSchema: {
      id: z.coerce.string(),
      toPath: z.string().optional(),
      toSlot: deprecatedParam(z.coerce.string().optional(), {
        replacedBy: "toPath",
      }),
      toTrack: aliasParam(z.coerce.number().optional(), {
        canonical: "toPath",
        example: "t0/s1",
      }),
    },
  };
  const mockServer = { registerTool: vi.fn() } as unknown as MockServer;
  const mockCallLiveApi = vi
    .fn()
    .mockResolvedValue({ content: [{ type: "text", text: "success" }] });

  defineTool("test-tool", options)(mockServer, mockCallLiveApi);

  return { mockServer, mockCallLiveApi };
}

/**
 * Read the schema shape the tool published to MCP.
 * @param mockServer - Mock MCP server
 * @returns Published Zod shape
 */
function publishedShape(mockServer: MockServer): ZodRawShape {
  const config = mockServer.registerTool.mock.calls[0]![1] as Record<
    string,
    unknown
  >;

  return (config.inputSchema as { shape: ZodRawShape }).shape;
}
