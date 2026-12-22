// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { afterEach, describe, expect, it } from "vitest";
import { VERSION } from "#src/shared/config.ts";
import {
  MIN_REMOTE_SCRIPT_VERSION,
  outdatedFields,
  outdatedScript,
  setRemoteScriptMinVersion,
  unknownRouteReason,
} from "../remote-script-version.ts";

afterEach(() => {
  setRemoteScriptMinVersion(null);
});

describe("outdatedScript", () => {
  it("words a script older than the minimum", () => {
    expect(outdatedScript("2.4.0")).toBe(
      `the Producer Pal remote script is out of date (running 2.4.0, needs ${MIN_REMOTE_SCRIPT_VERSION} or later); update it with ppal-manage action "install-producer-pal" or in the Producer Pal chat UI's Settings → Installation, then restart Live`,
    );
  });

  it("leaves out the chat UI when the portal asks", () => {
    expect(outdatedScript("2.4.0", "portal")).toBe(
      `the Producer Pal remote script is out of date (running 2.4.0, needs ${MIN_REMOTE_SCRIPT_VERSION} or later); update it with ppal-manage action "install-producer-pal", then restart Live`,
    );
  });

  // Only versions far from the minimum are literals here, so a version bump
  // that raises it can't break these. The boundary is tested on an override.
  it("refuses a version far below the minimum", () => {
    expect(outdatedScript("2.4.0")).not.toBeNull();
  });

  it.each([MIN_REMOTE_SCRIPT_VERSION, "99.0.0"])("accepts %s", (version) => {
    expect(outdatedScript(version)).toBeNull();
  });

  it.each(["5.1.0", "5.0.9", "5.1.1-rc1", "4.9.9"])(
    "refuses %s under a 5.1.1-rc2 minimum",
    (version) => {
      setRemoteScriptMinVersion("5.1.1-rc2");
      expect(outdatedScript(version)).not.toBeNull();
    },
  );

  it.each(["5.1.1-rc2", "5.1.1-rc3", "5.1.1", "5.2.0", "6.0.0"])(
    "accepts %s under a 5.1.1-rc2 minimum",
    (version) => {
      setRemoteScriptMinVersion("5.1.1-rc2");
      expect(outdatedScript(version)).toBeNull();
    },
  );

  it("says nothing when the version isn't known", () => {
    expect(outdatedScript(null)).toBeNull();
  });

  it("accepts the version this build ships", () => {
    expect(outdatedScript(VERSION)).toBeNull();
  });

  it("uses the dev override in place of the minimum, until it is cleared", () => {
    setRemoteScriptMinVersion("9.0.0");
    expect(outdatedScript(MIN_REMOTE_SCRIPT_VERSION)).toContain(
      "needs 9.0.0 or later",
    );

    setRemoteScriptMinVersion(null);
    expect(outdatedScript(MIN_REMOTE_SCRIPT_VERSION)).toBeNull();
  });
});

describe("unknownRouteReason", () => {
  const UNKNOWN = {
    error: "unknown route: /envelope/read",
    routes: ["/ping", "/list"],
  };

  it("words the bridge's answer for a route it doesn't have", () => {
    expect(unknownRouteReason(404, UNKNOWN, "2.4.0")).toContain(
      "running 2.4.0, needs",
    );
  });

  it("leaves the running version out when it isn't known", () => {
    expect(unknownRouteReason(404, UNKNOWN, null)).toContain(
      "out of date (needs",
    );
  });

  it("calls a script that is new enough by version another build", () => {
    expect(
      unknownRouteReason(404, UNKNOWN, MIN_REMOTE_SCRIPT_VERSION),
    ).toContain("is a different build than this device's");
  });

  it("words both reasons for the portal without the chat UI", () => {
    expect(unknownRouteReason(404, UNKNOWN, "2.4.0", "portal")).toBe(
      `the Producer Pal remote script is out of date (running 2.4.0, needs ${MIN_REMOTE_SCRIPT_VERSION} or later); update it with ppal-manage action "install-producer-pal", then restart Live`,
    );
    expect(
      unknownRouteReason(404, UNKNOWN, MIN_REMOTE_SCRIPT_VERSION, "portal"),
    ).toBe(
      `the Producer Pal remote script in Live (v${MIN_REMOTE_SCRIPT_VERSION}) is a different build than this connector's and can't do this; update it with ppal-manage action "install-producer-pal", then restart Live`,
    );
  });

  it.each([
    ["a missing track", 404, { error: "no track t9" }],
    ["a 404 with no routes listed", 404, { error: "unknown route: /x" }],
    ["routes that aren't a list", 404, { ...UNKNOWN, routes: "/ping" }],
    ["a 404 with no error", 404, { routes: ["/ping"] }],
    ["a 400", 400, UNKNOWN],
    ["a 200", 200, UNKNOWN],
  ])("leaves %s as an answer", (_name, status, body) => {
    expect(unknownRouteReason(status, body, "2.5.0")).toBeNull();
  });
});

describe("outdatedFields", () => {
  const reason = (manage: boolean): string =>
    manage ? "update it with the tool" : "have the user update it";

  it("is null when nothing is out of date", () => {
    expect(outdatedFields(() => null)).toBeNull();
  });

  it("gives a device both wordings, and the portal the one with the tool", () => {
    expect(outdatedFields(reason)).toStrictEqual({
      outdated: "update it with the tool",
      outdatedWithoutManage: "have the user update it",
    });
    expect(outdatedFields(reason, "portal")).toStrictEqual({
      outdated: "update it with the tool",
    });
  });

  it("repeats the wording when there is none for a caller without the tool", () => {
    expect(
      outdatedFields((manage) => (manage ? "out of date" : null)),
    ).toStrictEqual({
      outdated: "out of date",
      outdatedWithoutManage: "out of date",
    });
  });
});
