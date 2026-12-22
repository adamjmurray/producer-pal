// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

// Params that are accepted but not published. Two intents, one mechanism:
//
//   deprecatedParam — going away. Callers that still send it keep working while
//     they migrate, and the model never learns the retired name.
//   aliasParam — permanent. Catches a name models reach for on their own and
//     folds it onto the real param, so a well-founded guess succeeds instead of
//     costing a round trip.
//
// Dropping a param from a tool's inputSchema is not enough for either:
// define-tool derives its expected keys from that schema, so the param would be
// stripped before the handler ran and the caller told it was ignored — a
// silently dropped destination, which is the exact failure this codebase
// already paid for once.
//
// A hidden param stays in the schema that validates, and is left out of the
// schema that gets published.

import { type ZodType } from "zod";
import { WARNING_PREFIX } from "#src/shared/mcp-responses.ts";
import {
  describeWithTags,
  getSchemaTag,
  tagSchema,
} from "#src/tools/shared/tool-framework/schema-tags.ts";

/**
 * An example value for the replacement, worked out from the args the call
 * actually sent, so the warning names the path this call meant rather than a
 * made-up one. Returns undefined when the args don't determine it.
 */
export type ExampleFromArgs = (
  args: Record<string, unknown>,
) => string | undefined;

interface DeprecatedParamBase {
  /**
   * How the replacement reads the value differently, for a param whose
   * replacement is not a rename. Without it the warning reads as one, and a
   * caller who follows it literally writes a call that quietly does something
   * else. A function reads it off the call's own args.
   */
  note?: string | ExampleFromArgs;
}

/**
 * A deprecation either names the param that replaces it, or says what to do
 * instead when nothing does.
 */
export type DeprecationInfo =
  | (DeprecatedParamBase & {
      /** Param name to use instead, named in the warning. */
      replacedBy: string;
      /** Example value for the replacement, shown in the warning. A function
       * reads it off the call's own args. */
      example?: string | ExampleFromArgs;
      guidance?: undefined;
    })
  | (DeprecatedParamBase & {
      replacedBy?: undefined;
      example?: undefined;
      /** What to do instead, ending the warning sentence. */
      guidance: string;
    });

export type DeprecatedParamInfo = { kind: "deprecated" } & DeprecationInfo;

export interface AliasParamInfo {
  kind: "alias";
  /** The param this one folds into, named in the warning. */
  canonical: string;
  /** Example value for the canonical param, shown in the warning. */
  example?: string;
  /**
   * Each alias is a target of its own, so several of them cannot be collapsed
   * into one canonical value — ppal-select's trackId/sceneId/clipId/deviceId
   * select all of the objects they name. Without this the warning tells the
   * model to fold a working combination into a single `id`, which breaks it.
   */
  independent?: boolean;
}

/** A param only a result ever asks for, so it has no canonical name to steer to. */
export interface UnlistedParamInfo {
  kind: "unlisted";
}

export type HiddenParamInfo =
  | DeprecatedParamInfo
  | AliasParamInfo
  | UnlistedParamInfo;

// Tags the schema instance without changing its type, so every other consumer
// still sees an ordinary ZodType. See schema-tags.ts.
const HIDDEN_TAG = Symbol("hiddenParam");

/**
 * Marks a param as deprecated: still accepted and validated, no longer
 * published to the model. Composes with {@link param} in either order.
 * @param schema - The param's Zod schema
 * @param info - What to use instead, or what to do without it
 * @returns The schema, tagged as deprecated
 */
export function deprecatedParam<T extends ZodType>(
  schema: T,
  info: DeprecationInfo,
): T {
  return tagSchema(
    describeWithTags(schema, deprecationDescription(info)),
    HIDDEN_TAG,
    { kind: "deprecated", ...info } satisfies DeprecatedParamInfo,
  );
}

/**
 * Marks a param as a permanent alias for another one: accepted and validated,
 * never published. For names models reach for unprompted — catching the guess
 * beats making them read an error and try again. Composes with {@link param} in
 * either order.
 * @param schema - The param's Zod schema
 * @param info - The param this one folds into
 * @returns The schema, tagged as an alias
 */
export function aliasParam<T extends ZodType>(
  schema: T,
  info: Omit<AliasParamInfo, "kind">,
): T {
  return tagSchema(
    describeWithTags(schema, `alias for ${info.canonical}`),
    HIDDEN_TAG,
    { kind: "alias", ...info } satisfies AliasParamInfo,
  );
}

/**
 * Marks a param as unlisted: accepted and validated, never published, and used
 * without a warning. For a param a tool result tells the model to send, which
 * would only cost every other caller schema tokens.
 * @param schema - The param's Zod schema
 * @returns The schema, tagged as unlisted
 */
export function unlistedParam<T extends ZodType>(schema: T): T {
  return tagSchema(schema, HIDDEN_TAG, {
    kind: "unlisted",
  } satisfies UnlistedParamInfo);
}

/**
 * Reads the hidden-param tag attached by {@link deprecatedParam} or
 * {@link aliasParam}.
 * @param schema - A param schema
 * @returns Why the param is hidden, or undefined if it is published
 */
export function getHiddenParam(schema: ZodType): HiddenParamInfo | undefined {
  return getSchemaTag(schema, HIDDEN_TAG) as HiddenParamInfo | undefined;
}

/**
 * Collects the hidden params in a tool's input schema.
 * @param inputSchema - The tool's input schema
 * @returns Hidden-param info keyed by param name, in schema order
 */
export function collectHiddenParams(
  inputSchema: Record<string, ZodType>,
): Record<string, HiddenParamInfo> {
  const hidden: Record<string, HiddenParamInfo> = {};

  for (const [key, schema] of Object.entries(inputSchema)) {
    const info = getHiddenParam(schema);

    if (info != null) {
      hidden[key] = info;
    }
  }

  return hidden;
}

/**
 * Builds the warnings shown when a caller sends hidden params. Deprecations get
 * a line each; aliases are grouped by the param they fold into, so a model that
 * sent two halves of one destination reads one correction rather than two.
 *
 * No warning names the tool: it rides in the tool_result for one tool_use, so
 * the conversation already says which call it belongs to.
 * @param usedKeys - Hidden params the caller actually sent, in schema order
 * @param hidden - Hidden-param info keyed by param name
 * @param args - The args the call sent, for an example read off them
 * @returns Warning texts, empty when nothing hidden was sent
 */
export function hiddenParamWarnings(
  usedKeys: string[],
  hidden: Record<string, HiddenParamInfo>,
  args: Record<string, unknown> = {},
): string[] {
  const warnings: string[] = [];
  const aliasGroups = new Map<
    string,
    { keys: string[]; example?: string; independent?: boolean }
  >();

  for (const key of usedKeys) {
    const info = hidden[key];

    if (info == null || info.kind === "unlisted") {
      continue;
    }

    if (info.kind === "deprecated") {
      warnings.push(
        `${WARNING_PREFIX}param "${key}" is deprecated and will be removed; ` +
          deprecationAdvice(info, args) +
          noteText(info, args),
      );
      continue;
    }

    const group = aliasGroups.get(info.canonical) ?? {
      keys: [],
      example: info.example,
      independent: info.independent,
    };

    group.keys.push(key);
    aliasGroups.set(info.canonical, group);
  }

  for (const [canonical, { keys, example, independent }] of aliasGroups) {
    const names = keys.map((key) => `"${key}"`).join(", ");
    const hint = exampleHint(canonical, example);

    // Several independent aliases each name their own object, so telling the
    // model to send them as one canonical value would break the call.
    if (independent && keys.length > 1) {
      warnings.push(
        `${WARNING_PREFIX}${names} accepted as fallbacks; "${canonical}" names one object, so keep them as they are for several`,
      );
      continue;
    }

    warnings.push(
      `${WARNING_PREFIX}${names} accepted as a fallback; the parameter is "${canonical}"${hint}`,
    );
  }

  return warnings;
}

/**
 * The advice half of a deprecation warning: the replacement param, or the
 * guidance for a param that has none.
 * @param info - The deprecation
 * @param args - The args the call sent, for an example read off them
 * @returns Text following "will be removed; "
 */
function deprecationAdvice(
  info: DeprecatedParamInfo,
  args: Record<string, unknown>,
): string {
  if (info.replacedBy == null) {
    return info.guidance;
  }

  const example =
    typeof info.example === "function" ? info.example(args) : info.example;

  return `use "${info.replacedBy}" instead${exampleHint(info.replacedBy, example)}`;
}

/**
 * The note half of a deprecation warning, if the deprecation has one.
 * @param info - The deprecation
 * @param args - The args the call sent, for a note read off them
 * @returns Text to append, starting with ". ", or "" when there is no note
 */
function noteText(
  info: DeprecatedParamInfo,
  args: Record<string, unknown>,
): string {
  const note = typeof info.note === "function" ? info.note(args) : info.note;

  return note == null ? "" : `. ${note}`;
}

/**
 * The schema description a deprecated param carries internally.
 * @param info - The deprecation
 * @returns The description text
 */
function deprecationDescription(info: DeprecationInfo): string {
  return info.replacedBy == null
    ? `deprecated: ${info.guidance}`
    : `deprecated: use ${info.replacedBy}`;
}

/**
 * Shows what the surviving param looks like with a real value, when the hidden
 * param has an example to give.
 * @param paramName - The param the caller should send instead
 * @param example - Example value for it, if any
 * @returns The parenthesized hint, or "" when there is no example
 */
function exampleHint(paramName: string, example: string | undefined): string {
  return example == null ? "" : ` (e.g. ${paramName}: "${example}")`;
}
