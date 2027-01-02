// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

/**
 * Reading the enum values a tool actually publishes, so a test never hand-copies
 * a `.def.ts` list into a literal that can drift from it.
 */
import { type z, type ZodType } from "zod";
import { type ToolDefFunction } from "#src/tools/shared/tool-framework/define-tool.ts";
import { getEnumAliases } from "#src/tools/shared/tool-framework/enum-aliases.ts";
import { type ModeContext } from "#src/tools/shared/tool-framework/modal-config.ts";
import { resolveToolSchema } from "#src/tools/shared/tool-framework/resolve-tool-schema.ts";

/** Large-model mode in the default notation, with every opt-in value offered. */
const LARGE_MODEL: ModeContext = {
  notation: "barbeat",
  smallModelMode: false,
  sampleAudioEnabled: true,
};

/**
 * A param's enum options, unwrapped from the builders params are declared with.
 * @param schema - A published param schema
 * @returns Its enum options, or [] when it isn't enum-shaped
 */
export function liveEnumValues(schema: ZodType): readonly string[] {
  type Unwrappable = { type: string; def: Record<string, unknown> };

  let current = schema as unknown as Unwrappable;

  // Unwrap the builders enum params are actually declared with:
  // z.array(z.enum(…)).default(…), z.enum(…).optional().default(…), etc.
  while (["default", "optional", "nullable", "array"].includes(current.type)) {
    const inner = (current.def.innerType ?? current.def.element) as
      | Unwrappable
      | undefined;

    if (inner == null) {
      return [];
    }

    current = inner;
  }

  if (current.type !== "enum") {
    return [];
  }

  const enumSchema = current as unknown as z.ZodEnum;
  const info = getEnumAliases(enumSchema);

  // An aliased enum's own options include the old spellings it still accepts.
  return info == null
    ? (enumSchema.options as string[])
    : info.canonical.filter((value) => !info.hidden.includes(value));
}

/**
 * The values a tool publishes for one enum param.
 * @param def - The tool definition
 * @param paramName - The param to read
 * @param context - The modes in effect (defaults to large model)
 * @returns The published enum values, or [] when the param isn't published
 */
export function publishedEnumValues(
  def: ToolDefFunction,
  paramName: string,
  context = LARGE_MODEL,
): string[] {
  const { published } = resolveToolSchema(def.toolOptions.inputSchema, context);
  const schema = published[paramName];

  return schema == null ? [] : [...liveEnumValues(schema)];
}
