// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { describe, expect, it } from "vitest";
import {
  LIVE_API_OPERATION_TYPES,
  type LiveApiOperation,
} from "#src/tools/advanced/live-api-operations.ts";
import { validateOperations } from "#src/tools/advanced/live-api-operation-validation.ts";

function validate(...operations: object[]): void {
  validateOperations(operations as LiveApiOperation[]);
}

describe("validateOperations", () => {
  it("lists the valid types, comma-separated, for an unknown one", () => {
    let message = "";

    try {
      validate({ type: "nope" });
    } catch (error) {
      message = (error as Error).message;
    }

    const listed = message.split("Valid types: ")[1]?.split(", ");

    expect(listed?.toSorted()).toStrictEqual(
      [...LIVE_API_OPERATION_TYPES].toSorted(),
    );
  });

  it("keeps the refusal of a param the type ignores as the error's cause", () => {
    let caught: unknown;

    try {
      validate({ type: "get", property: "tempo", method: "x" });
    } catch (error) {
      caught = error;
    }

    const { cause } = caught as Error;

    expect(cause).toBeInstanceOf(Error);
    expect((cause as Error).message).toContain(
      'method is only for type "call" or "call-method"',
    );
    expect((caught as Error).message).toBe(
      `operations[0] (counting from 0): ${(cause as Error).message}`,
    );
  });

  describe("goto to this_device", () => {
    it("refuses call-method goto", () => {
      expect(() =>
        validate({
          type: "call-method",
          method: "goto",
          args: ["this_device"],
        }),
      ).toThrow("call-method goto to");
    });

    it("lets call-method goto with no args reach the call", () => {
      expect(() =>
        validate({ type: "call-method", method: "goto" }),
      ).not.toThrow();
    });

    it("lets another call-method take this_device as an arg", () => {
      expect(() =>
        validate({
          type: "call-method",
          method: "getcount",
          args: ["this_device"],
        }),
      ).not.toThrow();
    });

    it("lets a call to a method named goto take this_device as an arg", () => {
      expect(() =>
        validate({ type: "call", method: "goto", args: ["this_device"] }),
      ).not.toThrow();
    });
  });
});
