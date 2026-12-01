// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { afterEach, describe, expect, it } from "vitest";
import { VERSION } from "#src/shared/config.ts";
import {
  alteredReplyResponse,
  detectAlteredReply,
} from "../detect-altered-reply.ts";
import {
  type FakeDevice,
  fakeDevice,
  unusedUrl,
} from "./altered-reply-test-helpers.ts";

describe("detectAlteredReply", () => {
  let device: FakeDevice | undefined;

  afterEach(async () => {
    await device?.close();
    device = undefined;
  });

  it("is true for a chunked reply that arrives without chunk framing", async () => {
    device = await fakeDevice("altered");

    expect(await detectAlteredReply(device.url)).toBe(true);
  });

  it("is false for a reply that arrives intact", async () => {
    device = await fakeDevice("intact");

    expect(await detectAlteredReply(device.url)).toBe(false);
  });

  it("is false when nothing answers", async () => {
    expect(await detectAlteredReply(await unusedUrl())).toBe(false);
  });

  it("is false for a URL it can't ask", async () => {
    expect(await detectAlteredReply("not a url")).toBe(false);
  });
});

describe("alteredReplyResponse", () => {
  it("names the address, the cause and where the fix is", () => {
    const response = alteredReplyResponse("http://localhost:3350/mcp");
    const text = response.content[0]?.text;

    expect(response.isError).toBe(true);
    expect(text).toContain("Something answered at http://localhost:3350,");
    expect(text).toContain("Norton Safe Web");
    expect(text).toContain("127.0.0.1");
    expect(text).toContain(
      "https://producer-pal.org/support/troubleshooting#connection-issues",
    );
    expect(text).toContain(`(Producer Pal ${VERSION})`);
  });
});
