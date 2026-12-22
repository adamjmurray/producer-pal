// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { describe, expect, it } from "vitest";
import { z } from "zod";
import {
  listedInputSchema,
  trimListedInputSchema,
} from "../listed-input-schema.ts";

describe("listedInputSchema", () => {
  it("lists a loose tool's params without $schema or an open additionalProperties", () => {
    const listed = listedInputSchema(
      z.object({ name: z.string(), count: z.number().default(1) }).loose(),
    );

    expect(listed).toStrictEqual({
      type: "object",
      properties: {
        name: { type: "string" },
        count: { default: 1, type: "number" },
      },
      required: ["name"],
    });
  });
});

describe("trimListedInputSchema", () => {
  it("leaves a schema that is already trim alone", () => {
    const schema = { type: "object" };

    trimListedInputSchema(schema);

    expect(schema).toStrictEqual({ type: "object" });
  });

  it("does nothing for no schema", () => {
    expect(() => trimListedInputSchema(undefined)).not.toThrow();
  });

  it("keeps additionalProperties that says something", () => {
    const typed = { additionalProperties: { type: "string" } };
    const closed = { additionalProperties: false };
    const nothing = { additionalProperties: null };
    const list = { additionalProperties: [] };

    for (const schema of [typed, closed, nothing, list]) {
      trimListedInputSchema(schema);
    }

    expect(typed).toStrictEqual({ additionalProperties: { type: "string" } });
    expect(closed).toStrictEqual({ additionalProperties: false });
    expect(nothing).toStrictEqual({ additionalProperties: null });
    expect(list).toStrictEqual({ additionalProperties: [] });
  });
});
