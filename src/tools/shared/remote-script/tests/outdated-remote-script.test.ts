// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { describe, expect, it } from "vitest";
import {
  differentBuildReason,
  outdatedReason,
} from "../outdated-remote-script.ts";
import {
  INSTALL_IN_CHAT_UI,
  INSTALL_WITH_TOOL,
} from "../remote-script-setup.ts";

const WITH_TOOL = `update it with ${INSTALL_WITH_TOOL} or in ${INSTALL_IN_CHAT_UI}`;

describe("outdatedReason", () => {
  it("names the running version, the one it needs, and how to update", () => {
    expect(outdatedReason("2.4.0", "2.5.0")).toBe(
      `the Producer Pal remote script is out of date (running 2.4.0, needs 2.5.0 or later); ${WITH_TOOL}, then restart Live`,
    );
  });

  it("leaves the running version out when it isn't known", () => {
    expect(outdatedReason(null, "2.5.0")).toBe(
      `the Producer Pal remote script is out of date (needs 2.5.0 or later); ${WITH_TOOL}, then restart Live`,
    );
  });
});

describe("differentBuildReason", () => {
  it("says the script is another build than this device's, with its version", () => {
    expect(differentBuildReason("2.5.0")).toBe(
      `the Producer Pal remote script in Live (v2.5.0) is a different build than this device's and can't do this; ${WITH_TOOL}, then restart Live`,
    );
  });

  it("leaves the version out when it isn't known", () => {
    expect(differentBuildReason(null)).toBe(
      `the Producer Pal remote script in Live is a different build than this device's and can't do this; ${WITH_TOOL}, then restart Live`,
    );
  });

  it("calls it the connector's build for the portal", () => {
    expect(differentBuildReason("2.5.0", "portal")).toContain(
      "different build than this connector's",
    );
  });
});
