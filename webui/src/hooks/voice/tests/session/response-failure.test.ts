// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { describe, expect, it } from "vitest";
import {
  connectFailureMessage,
  extractErrorMessage,
  extractResponseFailure,
  parseRetrySeconds,
} from "#webui/hooks/voice/helpers/response-failure";

const doneEvent = (response: unknown) => ({ type: "response.done", response });

describe("extractResponseFailure", () => {
  it("returns null for a completed response", () => {
    expect(
      extractResponseFailure(doneEvent({ status: "completed" })),
    ).toBeNull();
  });

  it("returns the error code and message for a failed response", () => {
    const failure = extractResponseFailure(
      doneEvent({
        status: "failed",
        status_details: { error: { code: "server_error", message: "boom" } },
      }),
    );

    expect(failure).toStrictEqual({ code: "server_error", message: "boom" });
  });

  it("falls back to 'unknown' when a failed response has no error code", () => {
    const failure = extractResponseFailure(
      doneEvent({ status: "failed", status_details: { error: {} } }),
    );

    expect(failure).toStrictEqual({
      code: "unknown",
      message: "Response failed",
    });
  });

  it("surfaces an incomplete response cut off by max_output_tokens", () => {
    const failure = extractResponseFailure(
      doneEvent({
        status: "incomplete",
        status_details: { reason: "max_output_tokens" },
      }),
    );

    expect(failure?.code).toBe("max_output_tokens");
    expect(failure?.message).toMatch(/maximum length/i);
  });

  it("surfaces an incomplete response stopped by the content filter", () => {
    const failure = extractResponseFailure(
      doneEvent({
        status: "incomplete",
        status_details: { reason: "content_filter" },
      }),
    );

    expect(failure?.code).toBe("content_filter");
    expect(failure?.message).toMatch(/content filter/i);
  });

  it("ignores a benign incomplete reason (interruption / barge-in)", () => {
    expect(
      extractResponseFailure(
        doneEvent({
          status: "incomplete",
          status_details: { reason: "turn_detected" },
        }),
      ),
    ).toBeNull();
  });

  it("ignores an incomplete response with no reason", () => {
    expect(
      extractResponseFailure(doneEvent({ status: "incomplete" })),
    ).toBeNull();
  });
});

describe("parseRetrySeconds", () => {
  it("parses a fractional seconds wait", () => {
    expect(
      parseRetrySeconds("Rate limit reached. Please try again in 3.057s."),
    ).toBeCloseTo(3.057);
  });

  it("parses a millisecond wait and normalizes to seconds", () => {
    expect(
      parseRetrySeconds("Rate limit reached. Please try again in 166ms."),
    ).toBeCloseTo(0.166);
  });

  it("parses a minutes wait and normalizes to seconds", () => {
    expect(parseRetrySeconds("Please try again in 2m.")).toBe(120);
  });

  it("tolerates whitespace between the value and unit", () => {
    expect(parseRetrySeconds("Please try again in 5 s")).toBe(5);
  });

  it("does not match a bare unit inside a word like 'seconds'", () => {
    expect(parseRetrySeconds("Please try again in 5 seconds")).toBeNull();
  });

  it("returns null when there is no parseable wait", () => {
    expect(parseRetrySeconds("Rate limit reached. Try later.")).toBeNull();
  });

  it("returns null when the matched number is not finite", () => {
    // A bare "." matches [\d.]+ but parses to NaN, which must not become a wait.
    expect(parseRetrySeconds("Please try again in .s")).toBeNull();
  });
});

describe("extractErrorMessage", () => {
  it("falls back to the serialized value when the nested message is empty", () => {
    expect(extractErrorMessage({ error: { message: "" } })).toBe(
      '{"error":{"message":""}}',
    );
  });

  it("reads the nested message when there is one", () => {
    expect(extractErrorMessage({ error: { message: "rate limited" } })).toBe(
      "rate limited",
    );
  });
});

describe("connectFailureMessage", () => {
  it("wraps the error text with a lead and a hint", () => {
    expect(connectFailureMessage(new Error("token denied"))).toBe(
      "Couldn't connect: token denied. Press Talk to try again.",
    );
  });

  it("doesn't double the period of a message that ends with one", () => {
    expect(
      connectFailureMessage(
        new Error(
          "Live connection closed before setup completed (code 1006): Abnormal closure.",
        ),
      ),
    ).toBe(
      "Couldn't connect: Live connection closed before setup completed (code 1006): Abnormal closure. Press Talk to try again.",
    );
  });

  it("keeps a question or exclamation mark as the sentence's end", () => {
    expect(connectFailureMessage(new Error("Failed?"))).toBe(
      "Couldn't connect: Failed? Press Talk to try again.",
    );
  });

  it("drops the colon when there's no detail", () => {
    for (const value of [new Error(""), new Error("  "), undefined, null]) {
      expect(connectFailureMessage(value)).toBe(
        "Couldn't connect. Press Talk to try again.",
      );
    }
  });

  it("passes on a message that already says to press Talk", () => {
    expect(
      connectFailureMessage(
        new Error("Connection lost. Press Talk to reconnect."),
      ),
    ).toBe("Connection lost. Press Talk to reconnect.");
  });
});
