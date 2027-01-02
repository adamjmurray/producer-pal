// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { describe, expect, it } from "vitest";
import { z } from "zod";
import {
  SMALL_MODEL_EXCLUDED_PARAMS,
  STANDARD_TOOL_DEFS,
} from "#src/mcp-server/create-mcp-server.ts";
import { type ToolDefFunction } from "#src/tools/shared/tool-framework/define-tool.ts";
import { resolveToolSchema } from "#src/tools/shared/tool-framework/resolve-tool-schema.ts";
import { TOOL_DEF_CASES } from "./tool-defs-test-helpers.ts";

// Pins the published shape of the real tools. Without this, reverting a
// deprecatedParam()/aliasParam() wrapper to a plain schema republishes the
// hidden name with no test failing — the framework tests only cover synthetic
// tools, and the e2e suite needs Ableton running.

/**
 * Read the params a tool publishes to the model.
 * @param toolName - Tool to look up
 * @returns Published param names
 */
function publishedParams(toolName: string): string[] {
  const def = STANDARD_TOOL_DEFS.find(
    (td: ToolDefFunction) => td.toolName === toolName,
  );

  expect(def, `tool ${toolName} not found`).toBeDefined();

  return Object.keys(
    resolveToolSchema((def as ToolDefFunction).toolOptions.inputSchema, {})
      .published,
  );
}

/**
 * What each (tool, alias) pair actually does with its canonical param.
 * @param aliases - Tool name and alias param name pairs
 * @param canonical - The param the aliases fold onto
 * @returns One shape per pair, keyed "tool.alias"
 */
function aliasShapes(
  aliases: Array<[string, string]>,
  canonical: string,
): Record<string, unknown> {
  return Object.fromEntries(
    aliases.map(([toolName, alias]) => {
      const def = STANDARD_TOOL_DEFS.find(
        (td: ToolDefFunction) => td.toolName === toolName,
      ) as ToolDefFunction;
      const { validating, hidden } = resolveToolSchema(
        def.toolOptions.inputSchema,
        {},
      );
      const published = publishedParams(toolName);

      return [
        `${toolName}.${alias}`,
        {
          publishesCanonical: published.includes(canonical),
          publishesAlias: published.includes(alias),
          validatesAlias: Object.keys(validating).includes(alias),
          alias: hidden[alias],
        },
      ];
    }),
  );
}

/**
 * The shape every folded alias must have: canonical published, alias accepted
 * but not published.
 * @param aliases - Tool name and alias param name pairs
 * @param canonical - The param the aliases fold onto
 * @param extra - Extra alias-info fields these aliases carry
 * @returns The expected shapes, keyed the same way as {@link aliasShapes}
 */
function foldedShapes(
  aliases: Array<[string, string]>,
  canonical: string,
  extra: Record<string, unknown> = {},
): Record<string, unknown> {
  return Object.fromEntries(
    aliases.map(([toolName, alias]) => [
      `${toolName}.${alias}`,
      {
        publishesCanonical: true,
        publishesAlias: false,
        validatesAlias: true,
        alias: { kind: "alias", canonical, ...extra },
      },
    ]),
  );
}

describe("hidden params", () => {
  it("publishes toPath and hides the destination params it replaced", () => {
    const duplicate = publishedParams("ppal-duplicate");

    expect(duplicate).toContain("toPath");
    expect(duplicate).not.toContain("toSlot");
    // toTrack was never released — it existed only between the fix and this
    // unification, so it should be absent everywhere, not merely deprecated.
    expect(duplicate).not.toContain("toTrack");

    const updateClip = publishedParams("ppal-update-clip");

    expect(updateClip).toContain("toPath");
    expect(updateClip).not.toContain("toSlot");
  });

  // Publishing any of these three is the bug: an index-shaped param next to a
  // description naming a track and a scene is what taught models to guess.
  it("publishes path and hides the index params it replaced on create-clip", () => {
    const createClip = publishedParams("ppal-create-clip");

    expect(createClip).toContain("path");
    expect(createClip).not.toContain("slot");
    expect(createClip).not.toContain("trackIndex");
    expect(createClip).not.toContain("sceneIndex");
  });

  it("keeps the create-clip index params as permanent aliases, not deprecations", () => {
    const def = STANDARD_TOOL_DEFS.find(
      (td: ToolDefFunction) => td.toolName === "ppal-create-clip",
    ) as ToolDefFunction;
    const { validating, hidden } = resolveToolSchema(
      def.toolOptions.inputSchema,
      {},
    );

    expect(Object.keys(validating)).toContain("trackIndex");
    expect(hidden.trackIndex).toStrictEqual({
      kind: "alias",
      canonical: "path",
      example: "t0/s0",
    });
    expect(hidden.slot).toStrictEqual({
      kind: "deprecated",
      replacedBy: "path",
    });
  });

  // playback was the last tool publishing an index param, so a model reading
  // its schema saw two spellings for one scene.
  it("publishes path and hides playback's index params", () => {
    const playback = publishedParams("ppal-playback");

    expect(playback).toContain("path");
    expect(playback).not.toContain("sceneIndex");
    expect(playback).not.toContain("slots");

    const def = STANDARD_TOOL_DEFS.find(
      (td: ToolDefFunction) => td.toolName === "ppal-playback",
    ) as ToolDefFunction;
    const { validating, hidden } = resolveToolSchema(
      def.toolOptions.inputSchema,
      {},
    );

    expect(Object.keys(validating)).toContain("sceneIndex");
    // The example is a function: the warning reads the path off the call's args.
    expect(hidden.sceneIndex).toStrictEqual({
      kind: "deprecated",
      replacedBy: "path",
      example: expect.any(Function),
    });
  });

  // Every tool names its target with "id". The prefixed spellings a model
  // reaches for on its own stay accepted for good, so a well-founded guess
  // costs a warning rather than a round trip.
  it("publishes id and hides the spelling it replaced", () => {
    const aliases: Array<[string, string]> = [
      ["ppal-read-clip", "clipId"],
      ["ppal-read-track", "trackId"],
      ["ppal-read-scene", "sceneId"],
      ["ppal-read-device", "deviceId"],
      ["ppal-read-clip", "ids"],
      ["ppal-read-track", "ids"],
      ["ppal-read-scene", "ids"],
      ["ppal-read-device", "ids"],
      ["ppal-update-track", "ids"],
      ["ppal-update-scene", "ids"],
      ["ppal-update-clip", "ids"],
      ["ppal-update-device", "ids"],
      ["ppal-delete", "ids"],
      ["ppal-playback", "ids"],
      // Takes one source, so `ids` is a guess rather than a rename — caught all
      // the same, and refused by name when it holds a list.
      ["ppal-duplicate", "ids"],
    ];

    expect(aliasShapes(aliases, "id")).toStrictEqual(
      foldedShapes(aliases, "id"),
    );
  });

  // select is the only tool that takes every object type by id, so all four
  // prefixed spellings are ones a model reaches for here. They are independent:
  // each selects its own object, so several of them can't fold into one `id`.
  it("folds every prefixed spelling onto select's id", () => {
    const aliases: Array<[string, string]> = [
      ["ppal-select", "trackId"],
      ["ppal-select", "sceneId"],
      ["ppal-select", "clipId"],
      ["ppal-select", "deviceId"],
    ];

    expect(aliasShapes(aliases, "id")).toStrictEqual(
      foldedShapes(aliases, "id", { independent: true }),
    );
  });

  // `path` takes a comma-separated list on these, so the plural is the same
  // well-founded guess `ids` is.
  it("publishes path and accepts paths as a fallback", () => {
    const aliases: Array<[string, string]> = [
      ["ppal-read-clip", "paths"],
      ["ppal-read-track", "paths"],
      ["ppal-read-scene", "paths"],
      ["ppal-read-device", "paths"],
      ["ppal-update-track", "paths"],
      ["ppal-update-scene", "paths"],
      ["ppal-update-clip", "paths"],
      ["ppal-update-device", "paths"],
      ["ppal-delete", "paths"],
      ["ppal-playback", "paths"],
      ["ppal-duplicate", "paths"],
    ];

    expect(aliasShapes(aliases, "path")).toStrictEqual(
      foldedShapes(aliases, "path"),
    );
  });

  // The fan-out was `action: "searchBatch"` + `queries` before it folded into
  // `search` + `searches`. Both spellings still have to reach the handler.
  it("publishes searches and accepts queries as the name it replaced", () => {
    const aliases: Array<[string, string]> = [["ppal-library", "queries"]];

    expect(aliasShapes(aliases, "searches")).toStrictEqual(
      foldedShapes(aliases, "searches"),
    );
  });

  it("publishes read-track's analysis params and accepts their old names", () => {
    for (const [canonical, old] of [
      ["analysisRange", "audioRange"],
      ["analysisCompare", "audioCompare"],
      ["analysisReference", "audioReference"],
      ["analysisReferenceRange", "audioReferenceRange"],
    ] as const) {
      const aliases: Array<[string, string]> = [["ppal-read-track", old]];

      expect(aliasShapes(aliases, canonical)).toStrictEqual(
        foldedShapes(aliases, canonical),
      );
    }
  });

  it("stops offering the searchBatch action without refusing it", () => {
    const def = STANDARD_TOOL_DEFS.find(
      (td: ToolDefFunction) => td.toolName === "ppal-library",
    ) as ToolDefFunction;
    const { published } = resolveToolSchema(def.toolOptions.inputSchema, {});
    const json = z.toJSONSchema(z.object(published), {
      io: "input",
    }) as unknown as {
      properties: { action: { enum?: string[] } };
    };

    expect(json.properties.action.enum).not.toContain("searchBatch");
    // The MCP SDK gates every call on the published schema, so hiding the value
    // there must not be the same as refusing it.
    expect(
      z.object(published).safeParse({ action: "searchBatch" }).success,
    ).toBe(true);
  });

  it("still validates the params it stopped publishing", () => {
    for (const toolName of ["ppal-duplicate", "ppal-update-clip"]) {
      const def = STANDARD_TOOL_DEFS.find(
        (td: ToolDefFunction) => td.toolName === toolName,
      ) as ToolDefFunction;
      const { validating, hidden } = resolveToolSchema(
        def.toolOptions.inputSchema,
        {},
      );

      expect(Object.keys(validating)).toContain("toSlot");
      expect(hidden.toSlot).toStrictEqual({
        kind: "deprecated",
        replacedBy: "toPath",
      });
    }
  });

  // takeLaneName shipped in 2.2.0 and has no successor param: naming a lane is
  // the lane's business, not a clip call's.
  it("hides takeLaneName on both tools while still accepting it", () => {
    for (const toolName of ["ppal-create-clip", "ppal-duplicate"]) {
      const def = STANDARD_TOOL_DEFS.find(
        (td: ToolDefFunction) => td.toolName === toolName,
      ) as ToolDefFunction;
      const { validating, hidden } = resolveToolSchema(
        def.toolOptions.inputSchema,
        {},
      );

      expect(publishedParams(toolName)).not.toContain("takeLaneName");
      expect(Object.keys(validating)).toContain("takeLaneName");
      expect(hidden.takeLaneName).toStrictEqual({
        kind: "deprecated",
        guidance:
          'name the lane with ppal-update-track (path "t0/l0" and the name)',
      });
    }
  });

  // A rename is safe to follow blindly; none of these are. `split` reads its
  // positions from the clip's start where `arrangementSplit` reads the song
  // timeline, `takeLane` counts from 1 where the `l<n>` segment counts from 0,
  // and `count` becomes a repeated path rather than a number, so a caller who
  // keeps the value writes the wrong bar, the wrong lane, or a path that names
  // nothing. The note is the only part of the warning that says so.
  it("tells a caller how the replacement reads the value, where it differs", () => {
    const notes: Array<[string, string, string]> = [
      ["ppal-update-clip", "split", "song timeline"],
      ["ppal-create-clip", "takeLane", "count from 0"],
      ["ppal-duplicate", "takeLane", "count from 0"],
      ["ppal-create-track", "count", "repeat it once per track"],
      ["ppal-create-scene", "count", "repeat it once per scene"],
    ];

    for (const [toolName, param, expected] of notes) {
      const def = STANDARD_TOOL_DEFS.find(
        (td: ToolDefFunction) => td.toolName === toolName,
      ) as ToolDefFunction;
      const { hidden } = resolveToolSchema(def.toolOptions.inputSchema, {});
      const info = hidden[param];

      expect(info?.kind, `${toolName} ${param}`).toBe("deprecated");
      expect(
        (info as { note?: string }).note,
        `${toolName} ${param} note`,
      ).toContain(expected);
    }
  });

  // The eval framework skips a scenario when it needs a param the model never
  // receives. A hidden param is exactly that, so it belongs in the set —
  // otherwise a scenario naming one silently fails instead of skipping.
  it("counts a hidden param as one a small model never receives", () => {
    expect(SMALL_MODEL_EXCLUDED_PARAMS).toContain("toSlot");
    // Still holds what small-model mode hides on its own.
    expect(SMALL_MODEL_EXCLUDED_PARAMS).toContain("split");
  });
});

// Claude Desktop's remote-devices bridge strips tool arguments named `device`
// or `session_id` before the call reaches a local MCP server, so a param with
// either name silently never arrives. Hide the name with aliasParam() instead.
const BRIDGE_DROPPED_PARAMS = new Set(["device", "session_id"]);

describe("params the Claude Desktop bridge drops", () => {
  it.each(TOOL_DEF_CASES)(
    "%s publishes none of them",
    (_label, def, context) => {
      const { published } = resolveToolSchema(
        def.toolOptions.inputSchema,
        context,
      );

      expect(
        Object.keys(published).filter((name) =>
          BRIDGE_DROPPED_PARAMS.has(name),
        ),
      ).toStrictEqual([]);
    },
  );
});
