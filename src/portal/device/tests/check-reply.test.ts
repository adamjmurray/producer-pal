// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { afterEach, describe, expect, it } from "vitest";
import { VERSION } from "#src/shared/config.ts";
import { alteredReplyResponse, checkReply } from "../check-reply.ts";
import {
  type FakeDevice,
  fakeDevice,
  unusedUrl,
} from "./check-reply-test-helpers.ts";

describe("checkReply", () => {
  let device: FakeDevice | undefined;

  afterEach(async () => {
    await device?.close();
    device = undefined;
  });

  it("is altered for a chunked reply that arrives without chunk framing", async () => {
    device = await fakeDevice("altered");

    expect(await checkReply(device.url)).toBe("altered");
  });

  it("is other for a reply that arrives intact", async () => {
    device = await fakeDevice("intact");

    expect(await checkReply(device.url)).toBe("other");
  });

  it("is other when nothing answers", async () => {
    expect(await checkReply(await unusedUrl())).toBe("other");
  });

  it("is silent when the connection is accepted and never answered", async () => {
    device = await fakeDevice("silent");

    expect(await checkReply(device.url, 50)).toBe("silent");
  });

  it("is other for a URL it can't ask", async () => {
    expect(await checkReply("not a url")).toBe("other");
  });
});

describe("alteredReplyResponse", () => {
  it("names the address, the likely cause and where the fix is", () => {
    const response = alteredReplyResponse("http://localhost:3350/mcp", null);
    const text = response.content[0]?.text;

    expect(response.isError).toBe(true);
    expect(text).toContain("Something answered at http://localhost:3350,");
    expect(text).toContain("Norton Safe Web) likely causes this.");
    expect(text).toContain(
      'exception for the device\'s address (127.0.0.1 on this computer) in their security software, and to use that address, not "localhost", as the device URL:',
    );
    expect(text).toContain(
      "https://producer-pal.org/support/troubleshooting#connection-issues",
    );
    expect(text).toContain(`(Producer Pal ${VERSION})`);
  });

  it.each([
    ["http://192.168.1.20:3350/mcp", "192.168.1.20:3350"],
    ["http://studio.local:3350/mcp", "studio.local:3350"],
  ])(
    "points a device on another computer at its IP address (%s)",
    (url, host) => {
      const text = alteredReplyResponse(url, host).content[0]?.text;

      expect(text).toContain(
        "exception for the device computer's IP address in their security software, and to use that IP address in the device URL: https://",
      );
      expect(text).not.toContain("127.0.0.1");
      expect(text).not.toContain("localhost");
    },
  );
});
