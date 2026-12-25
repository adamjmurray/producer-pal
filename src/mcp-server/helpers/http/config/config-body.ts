// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { z } from "zod";
import { isNotation, NOTATIONS, type Notation } from "#src/shared/notation.ts";
import { MAX_CONTEXT_CONTENT_LENGTH } from "#src/tools/constants.ts";
import { validateTools } from "../../../create-mcp-server.ts";

// `null` is allowed on the two text fields: Max sends a bare null for an
// emptied one. Booleans are strict: the string "false" is refused, not read as
// true. Unknown keys are ignored.
const configBodySchema = z.object({
  // Capped like a ppal-context write, which also keeps it whole on its way to
  // the device.
  projectContext: z
    .string()
    .max(MAX_CONTEXT_CONTENT_LENGTH, {
      message: `must be at most ${MAX_CONTEXT_CONTENT_LENGTH} characters`,
    })
    .nullable()
    .optional(),
  smallModelMode: z.boolean().optional(),
  jsonOutput: z.boolean().optional(),
  liveApiEnabled: z.boolean().optional(),
  sampleAudioEnabled: z.boolean().optional(),
  remoteScriptEnabled: z.boolean().optional(),
  remoteScriptMinVersion: z.string().nullable().optional(),
  scratchConfig: z.boolean().optional(),
  notation: z
    .custom<Notation>(isNotation, {
      message: `must be one of: ${NOTATIONS.join(", ")}`,
    })
    .optional(),
  tools: z.unknown().optional(),
});

export type ConfigBody = Omit<z.infer<typeof configBodySchema>, "tools"> & {
  tools?: string[];
};

export interface ConfigBodyError {
  error: string;
  fields: Record<string, string>;
  validToolNames?: string[];
}

/**
 * Check every field of a POST /config body, so the caller can refuse the whole
 * request before changing anything.
 *
 * @param body - The parsed request body
 * @param currentLiveApiEnabled - liveApiEnabled to use when the body omits it
 * @returns The validated body, or an error naming every bad field
 */
export function parseConfigBody(
  body: unknown,
  currentLiveApiEnabled: boolean,
): { ok: true; value: ConfigBody } | { ok: false; error: ConfigBodyError } {
  const parsed = configBodySchema.safeParse(body);
  const fields: Record<string, string> = {};
  let validToolNames: string[] | undefined;

  if (!parsed.success) {
    for (const issue of parsed.error.issues) {
      const key = String(issue.path[0] ?? "body");

      fields[key] ??=
        issue.code === "invalid_type"
          ? `must be a ${FIELD_TYPES[key] ?? "value"}`
          : issue.message;
    }
  }

  // Checked even when other fields failed, so one 400 names every bad field.
  const raw = (body ?? {}) as Record<string, unknown>;

  if (raw.tools !== undefined) {
    const liveApiEnabled =
      typeof raw.liveApiEnabled === "boolean"
        ? raw.liveApiEnabled
        : currentLiveApiEnabled;
    const toolsError = validateTools(raw.tools, liveApiEnabled);

    if (toolsError) {
      fields.tools = toolsError.error;
      validToolNames = toolsError.validToolNames;
    }
  }

  if (!parsed.success || Object.keys(fields).length > 0) {
    return {
      ok: false,
      error: {
        error: Object.entries(fields)
          .map(([key, message]) => `${key}: ${message}`)
          .join("; "),
        fields,
        ...(validToolNames && { validToolNames }),
      },
    };
  }

  // validateTools above refused anything but an array of strings.
  return { ok: true, value: parsed.data as ConfigBody };
}

const FIELD_TYPES: Record<string, string> = {
  projectContext: "string",
  notation: "string",
  smallModelMode: "boolean",
  jsonOutput: "boolean",
  liveApiEnabled: "boolean",
  sampleAudioEnabled: "boolean",
  remoteScriptEnabled: "boolean",
  remoteScriptMinVersion: "string",
  scratchConfig: "boolean",
};
