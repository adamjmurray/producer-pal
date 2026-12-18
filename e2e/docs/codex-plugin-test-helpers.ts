// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Codex (OpenAI)
// SPDX-License-Identifier: MIT

import { z } from "zod";

// Check Producer Pal's local MCP package. Review new fields before allowing them.
// https://developers.openai.com/plugins/deploy/submission
// https://developers.openai.com/plugins/deploy/submission-errors
function text(limit: number, multiline = false) {
  const error = `is required and must be ${limit} characters or fewer.`;

  return z
    .string({ error })
    .min(1, error)
    .max(limit, error)
    .regex(/\S/)
    .refine(
      (value) =>
        !/\p{Cc}/u.test(multiline ? value.replaceAll("\n", "") : value),
      "contains an unsupported control character.",
    );
}

const prompt = text(512);
const https = z.url({ protocol: /^https$/ }).max(2048);
const category = z.enum([
  "Productivity",
  "Creativity",
  "Developer Tools",
  "Business & Operations",
  "Data & Analytics",
  "Communication",
  "Education & Research",
  "Security",
  "Finance",
  "Healthcare",
  "Travel",
  "Entertainment",
  "Other",
]);
const version = text(64).regex(
  /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-(?:0|[1-9]\d*|\d*[a-zA-Z-][\da-zA-Z-]*)(?:\.(?:0|[1-9]\d*|\d*[a-zA-Z-][\da-zA-Z-]*))*)?(?:\+[\da-zA-Z-]+(?:\.[\da-zA-Z-]+)*)?$/,
  "must be a semantic version.",
);

/**
 * Check the manifest and local MCP configuration in a Codex ZIP.
 * @param files - Archive entries by path
 * @returns All schema violations, grouped by file and field
 */
export function codexPluginSchema(files: Map<string, Buffer>): string[] {
  const icon = z
    .string()
    .regex(/^\.\/(?:[\w-]+\/)*[\w-]+\.png$/)
    .refine(
      (path) => isSquareIcon(files.get(path.slice(2))),
      "must reference a square PNG of 48–4096 pixels and at most 5 MiB.",
    );
  const manifest = z.strictObject({
    name: text(64).regex(/^[a-zA-Z0-9][a-zA-Z0-9_-]*$/),
    version,
    description: text(1024, true),
    author: z.strictObject({ name: text(120), url: https.optional() }),
    homepage: https.optional(),
    mcpServers: z.enum(["./.mcp.json", ".mcp.json"]),
    interface: z.strictObject({
      displayName: text(80),
      shortDescription: text(240),
      longDescription: text(4000, true),
      developerName: text(120),
      category,
      capabilities: z.array(text(120)).max(20),
      composerIcon: icon,
      logo: icon,
      defaultPrompt: z.union([prompt, z.array(prompt).max(3)]).optional(),
    }),
  });
  const server = z.strictObject({
    command: z.string().regex(/\S/),
    args: z.array(z.string()).optional(),
    env: z.record(z.string(), z.string()).optional(),
  });
  const mcp = z.strictObject({
    mcpServers: z
      .record(z.string().regex(/\S/), server)
      .refine(
        (servers) => Object.keys(servers).length > 0,
        "must include a server.",
      ),
  });

  return Object.entries({
    ".codex-plugin/plugin.json": manifest,
    ".mcp.json": mcp,
  }).flatMap(([path, schema]) => {
    const entry = files.get(path);

    if (entry == null) {
      return [`${path} is missing.`];
    }

    const json: unknown = JSON.parse(
      new TextDecoder("utf-8", { fatal: true }).decode(entry),
    );
    const result = schema.safeParse(json);

    return result.success
      ? []
      : result.error.issues.map(
          (issue) => `${path}: \`${issue.path.join(".")}\` ${issue.message}`,
        );
  });
}

// Producer Pal ships PNGs. The IHDR chunk stores width and height at offsets 16 and 20.
function isSquareIcon(data: Buffer | undefined): boolean {
  if (data == null || data.length < 33 || data.length > 5 * 1024 * 1024) {
    return false;
  }

  const width = data.readUInt32BE(16);

  return (
    data.subarray(0, 16).toString("hex") ===
      "89504e470d0a1a0a0000000d49484452" &&
    width >= 48 &&
    width <= 4096 &&
    width === data.readUInt32BE(20)
  );
}
