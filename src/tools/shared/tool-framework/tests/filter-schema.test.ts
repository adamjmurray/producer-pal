// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { describe, expect, it } from "vitest";
import { z } from "zod";
import { aliasedEnum } from "#src/tools/shared/tool-framework/enum-aliases.ts";
import {
  filterSchemaForSmallModel,
  unpublishEnumValues,
} from "../filter-schema.ts";

describe("filterSchemaForSmallModel", () => {
  it("should remove specified parameters from schema", () => {
    const schema = {
      keepMe: z.string(),
      removeMe: z.number(),
      alsoKeep: z.boolean(),
      alsoRemove: z.string().optional(),
    };

    const filtered = filterSchemaForSmallModel(schema, [
      "removeMe",
      "alsoRemove",
    ]);

    expect(Object.keys(filtered)).toStrictEqual(["keepMe", "alsoKeep"]);
    expect(filtered.keepMe).toBe(schema.keepMe);
    expect(filtered.alsoKeep).toBe(schema.alsoKeep);
    expect(filtered.removeMe).toBeUndefined();
    expect(filtered.alsoRemove).toBeUndefined();
  });

  it("should return original schema when excludeParams is empty", () => {
    const schema = {
      param1: z.string(),
      param2: z.number(),
    };

    const filtered = filterSchemaForSmallModel(schema, []);

    expect(filtered).toStrictEqual(schema);
  });

  it("should return original schema when excludeParams is null", () => {
    const schema = {
      param1: z.string(),
      param2: z.number(),
    };

    const filtered = filterSchemaForSmallModel(schema, null);

    expect(filtered).toStrictEqual(schema);
  });

  it("should return original schema when excludeParams is undefined", () => {
    const schema = {
      param1: z.string(),
      param2: z.number(),
    };

    const filtered = filterSchemaForSmallModel(schema);

    expect(filtered).toStrictEqual(schema);
  });

  it("should handle excluding non-existent parameters gracefully", () => {
    const schema = {
      param1: z.string(),
      param2: z.number(),
    };

    const filtered = filterSchemaForSmallModel(schema, [
      "nonExistent",
      "param1",
    ]);

    expect(Object.keys(filtered)).toStrictEqual(["param2"]);
    expect(filtered.param2).toBe(schema.param2);
    expect(filtered.param1).toBeUndefined();
  });

  it("should handle empty schema", () => {
    const schema = {};

    const filtered = filterSchemaForSmallModel(schema, ["anything"]);

    expect(filtered).toStrictEqual({});
  });

  it("should preserve complex Zod schema types", () => {
    const schema = {
      simpleString: z.string(),
      optionalNumber: z.number().optional(),
      enumParam: z.enum(["a", "b", "c"]),
      withDefault: z.string().default("default"),
      removeThis: z.boolean(),
    };

    const filtered = filterSchemaForSmallModel(schema, ["removeThis"]);

    expect(filtered.simpleString).toBe(schema.simpleString);
    expect(filtered.optionalNumber).toBe(schema.optionalNumber);
    expect(filtered.enumParam).toBe(schema.enumParam);
    expect(filtered.withDefault).toBe(schema.withDefault);
    expect(filtered.removeThis).toBeUndefined();
  });

  it("should apply description overrides", () => {
    const schema = {
      param1: z.string().describe("original description"),
      param2: z.number().describe("another description"),
    };

    const filtered = filterSchemaForSmallModel(schema, [], {
      param1: "simplified description",
    });

    // param1 should have new description (new schema object)
    expect(filtered.param1).not.toBe(schema.param1);
    expect(filtered.param1!.description).toBe("simplified description");

    // param2 should be unchanged (same schema object)
    expect(filtered.param2).toBe(schema.param2);
    expect(filtered.param2!.description).toBe("another description");
  });

  it("should apply description overrides when excludeParams is null", () => {
    // Overrides alone get past the early return, so the exclude check runs with
    // a null excludeParams — the optional-chaining guard must tolerate it.
    const schema = { param1: z.string().describe("original") };

    const filtered = filterSchemaForSmallModel(schema, null, {
      param1: "simplified",
    });

    expect(filtered.param1!.description).toBe("simplified");
  });

  it("should combine exclusions and description overrides", () => {
    const schema = {
      keep: z.string().describe("original"),
      override: z.number().describe("original number"),
      remove: z.boolean(),
    };

    const filtered = filterSchemaForSmallModel(schema, ["remove"], {
      override: "simplified number",
    });

    expect(Object.keys(filtered)).toStrictEqual(["keep", "override"]);
    expect(filtered.keep).toBe(schema.keep);
    expect(filtered.override).not.toBe(schema.override);
    expect(filtered.override!.description).toBe("simplified number");
    expect(filtered.remove).toBeUndefined();
  });

  it("should ignore description overrides for non-existent parameters", () => {
    const schema = {
      param1: z.string(),
    };

    const filtered = filterSchemaForSmallModel(schema, [], {
      nonExistent: "this should be ignored",
    });

    expect(Object.keys(filtered)).toStrictEqual(["param1"]);
    expect(filtered.param1).toBe(schema.param1);
  });

  it("should return original schema when both excludeParams and descriptionOverrides are empty", () => {
    const schema = {
      param1: z.string(),
      param2: z.number(),
    };

    const filtered = filterSchemaForSmallModel(schema, [], {});

    expect(filtered).toBe(schema);
  });

  it("should remove enum values from array enum param", () => {
    const schema = {
      include: z
        .array(z.enum(["notes", "timing", "warp", "sample", "*"]))
        .default([])
        .describe("all options"),
    };

    const filtered = filterSchemaForSmallModel(
      schema,
      [],
      {},
      {
        include: ["warp"],
      },
    );

    expect(getEnumOptions(filtered.include)).toStrictEqual([
      "notes",
      "timing",
      "sample",
      "*",
    ]);
    expect(getDefault(filtered.include)).toStrictEqual([]);
    expect(filtered.include!.description).toBe("all options");
  });

  it("should remove multiple enum values from array enum param", () => {
    const schema = {
      include: z
        .array(z.enum(["chains", "drum-pads", "params", "return-chains", "*"]))
        .default([]),
    };

    const filtered = filterSchemaForSmallModel(
      schema,
      [],
      {},
      {
        include: ["drum-pads", "return-chains"],
      },
    );

    expect(getEnumOptions(filtered.include)).toStrictEqual([
      "chains",
      "params",
      "*",
    ]);
  });

  it("should apply description override alongside enum value exclusion", () => {
    const schema = {
      include: z
        .array(z.enum(["notes", "warp", "*"]))
        .default([])
        .describe("original"),
    };

    const filtered = filterSchemaForSmallModel(
      schema,
      [],
      { include: "simplified" },
      { include: ["warp"] },
    );

    expect(getEnumOptions(filtered.include)).toStrictEqual(["notes", "*"]);
    // descriptionOverrides is applied first, then excludeEnumValues preserves it
    expect(filtered.include!.description).toBe("simplified");
  });

  it("should combine excludeParams with excludeEnumValues", () => {
    const schema = {
      name: z.string(),
      include: z.array(z.enum(["a", "b", "c"])).default([]),
      advanced: z.boolean(),
    };

    const filtered = filterSchemaForSmallModel(
      schema,
      ["advanced"],
      {},
      { include: ["b"] },
    );

    expect(Object.keys(filtered)).toStrictEqual(["name", "include"]);
    expect(getEnumOptions(filtered.include)).toStrictEqual(["a", "c"]);
  });

  it("should remove wildcard '*' from enum values", () => {
    const schema = {
      include: z.array(z.enum(["notes", "timing", "warp", "*"])).default([]),
    };

    const filtered = filterSchemaForSmallModel(
      schema,
      [],
      {},
      { include: ["warp", "*"] },
    );

    expect(getEnumOptions(filtered.include)).toStrictEqual(["notes", "timing"]);
  });

  it("should return original schema when all filter options are empty", () => {
    const schema = {
      param1: z.string(),
    };

    const filtered = filterSchemaForSmallModel(schema, [], {}, {});

    expect(filtered).toBe(schema);
  });

  it("should throw when excludeEnumValues targets a non-default schema", () => {
    const schema = {
      include: z.array(z.enum(["a", "b"])),
    };

    expect(() =>
      filterSchemaForSmallModel(schema, [], {}, { include: ["a"] }),
    ).toThrow("excludeEnumValues requires a schema with .default(");
  });

  it("should remove enum values from optional single-enum param with default", () => {
    const schema = {
      kind: z
        .enum(["audio", "midi", "preset", "image", "video"])
        .optional()
        .default("audio")
        .describe("content kind filter"),
    };

    const filtered = filterSchemaForSmallModel(
      schema,
      [],
      {},
      { kind: ["image", "video"] },
    );

    // single-enum shape: ZodDefault > ZodOptional > ZodEnum
    expect(getOptionalEnumOptions(filtered.kind)).toStrictEqual([
      "audio",
      "midi",
      "preset",
    ]);
    expect(getDefault(filtered.kind)).toBe("audio");
    expect(filtered.kind!.description).toBe("content kind filter");
  });

  it("should remove enum values from single-enum param with default (no optional)", () => {
    const schema = {
      kind: z.enum(["a", "b", "c"]).default("a"),
    };

    const filtered = filterSchemaForSmallModel(schema, [], {}, { kind: ["c"] });

    // ZodDefault > ZodEnum (no optional wrapper)
    expect(getBareEnumOptions(filtered.kind)).toStrictEqual(["a", "b"]);
    expect(getDefault(filtered.kind)).toBe("a");
  });

  it("should throw when all enum values would be excluded", () => {
    const schema = {
      include: z.array(z.enum(["a", "b"])).default([]),
    };

    expect(() =>
      filterSchemaForSmallModel(schema, [], {}, { include: ["a", "b"] }),
    ).toThrow("at least one must remain");
  });

  it("should skip excludeEnumValues for a param that is not present", () => {
    const schema = {
      include: z.array(z.enum(["a", "b", "c"])).default([]),
    };

    // "missing" isn't a key in the schema, so it is silently skipped while the
    // present "include" param is still filtered as usual.
    const filtered = filterSchemaForSmallModel(
      schema,
      [],
      {},
      { missing: ["x"], include: ["b"] },
    );

    expect(Object.keys(filtered)).toStrictEqual(["include"]);
    expect(getEnumOptions(filtered.include)).toStrictEqual(["a", "c"]);
  });

  it("should skip excludeEnumValues for a param removed by excludeParams", () => {
    const schema = {
      include: z.array(z.enum(["a", "b", "c"])).default([]),
      other: z.string(),
    };

    // "include" is excluded entirely, so the enum exclusion targeting it has no
    // remaining key to act on and is skipped without throwing.
    const filtered = filterSchemaForSmallModel(
      schema,
      ["include"],
      {},
      { include: ["b"] },
    );

    expect(Object.keys(filtered)).toStrictEqual(["other"]);
  });

  it("should throw when the default wraps an unsupported inner type", () => {
    const schema = {
      // ZodDefault > ZodString — a default at the top, but no enum inside.
      kind: z.string().default("x"),
    };

    expect(() =>
      filterSchemaForSmallModel(schema, [], {}, { kind: ["x"] }),
    ).toThrow("unsupported schema shape");
  });
});

describe("filterSchemaForSmallModel - aliased enums", () => {
  const kinds = (): Record<string, z.ZodType> => ({
    kind: z
      .array(aliasedEnum(["a", "b", "c"], { oldB: "b", oldC: "c" }))
      .default([]),
  });

  it("keeps the old spellings of the values that stay", () => {
    const filtered = filterSchemaForSmallModel(
      kinds(),
      [],
      {},
      { kind: ["c"] },
    );

    expect(filtered.kind!.parse(["oldB", "a"])).toStrictEqual(["b", "a"]);
  });

  it("refuses the old spelling of an excluded value along with it", () => {
    const filtered = filterSchemaForSmallModel(
      kinds(),
      [],
      {},
      { kind: ["c"] },
    );

    expect(filtered.kind!.safeParse(["oldC"]).success).toBe(false);
    expect(filtered.kind!.safeParse(["c"]).success).toBe(false);
  });

  it("drops an old spelling that is itself excluded", () => {
    const filtered = filterSchemaForSmallModel(
      kinds(),
      [],
      {},
      { kind: ["c", "oldB"] },
    );

    expect(filtered.kind!.safeParse(["oldB"]).success).toBe(false);
    expect(filtered.kind!.parse(["b"])).toStrictEqual(["b"]);
  });
});

describe("unpublishEnumValues", () => {
  it("advertises an array param's remaining values on its items, with its description", () => {
    const schema = {
      include: z
        .array(z.enum(["notes", "warp"]))
        .default([])
        .describe("what to include"),
    };

    const published = unpublishEnumValues(schema, { include: ["warp"] });
    const json = z.toJSONSchema(z.object(published)).properties?.include;

    expect(json).toStrictEqual(
      expect.objectContaining({
        description: "what to include",
        items: expect.objectContaining({ enum: ["notes"] }),
      }),
    );
    expect(json).not.toHaveProperty("enum");
    expect(published.include!.safeParse(["warp"]).success).toBe(true);
  });

  it("returns the schema untouched when nothing is unpublished", () => {
    const schema = { type: z.enum(["midi", "audio"]).default("midi") };

    expect(unpublishEnumValues(schema, {})).toBe(schema);
  });

  it("rebuilds an undescribed array param without inventing a description", () => {
    const schema = {
      include: z.array(z.enum(["notes", "warp"])).default([]),
    };

    const published = unpublishEnumValues(schema, { include: ["warp"] });

    expect(published.include!.description).toBeUndefined();
    expect(getEnumOptions(published.include)).toStrictEqual(["notes", "warp"]);
  });

  it("keeps the values an aliased enum already hides", () => {
    const schema = {
      kind: aliasedEnum(["a", "b", "c"], {}, ["b"]).default("a"),
    };

    const published = unpublishEnumValues(schema, { kind: ["c"] });
    const json = z.toJSONSchema(z.object(published));

    expect(json.properties?.kind).toStrictEqual(
      expect.objectContaining({ enum: ["a"] }),
    );
    expect(published.kind!.safeParse("b").success).toBe(true);
    expect(published.kind!.safeParse("c").success).toBe(true);
    expect(published.kind!.safeParse("x").error?.issues[0]?.message).toBe(
      'Invalid option: expected one of "a"',
    );
  });
});

/* eslint-disable @typescript-eslint/no-explicit-any -- Zod v4 internal type access for inspecting rebuilt schemas */
function getEnumOptions(schema: z.ZodType | undefined): string[] {
  return (schema as any).def.innerType.def.element.options;
}

function getOptionalEnumOptions(schema: z.ZodType | undefined): string[] {
  return (schema as any).def.innerType.def.innerType.options;
}

function getBareEnumOptions(schema: z.ZodType | undefined): string[] {
  return (schema as any).def.innerType.options;
}

function getDefault(schema: z.ZodType | undefined): string[] | string {
  return (schema as any).def.defaultValue;
}
/* eslint-enable @typescript-eslint/no-explicit-any -- end of helper block */
