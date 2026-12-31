// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import * as adapter from "#src/live-api-adapter/live-api-adapter.ts";
import {
  findSourceFiles,
  projectRoot,
} from "#src/test/helpers/meta-test-helpers.ts";

// Every `Max.outlet("config", <key>, …)` the server emits lands on the v8 object
// as a `<key> …` message, because the device patch wires the route's config
// outlet to both v8 and the Setup tab. A key with no matching export makes Max
// log "no function <key>" — silent to tests, loud in the Max console. The v8
// side may ignore a value, but it has to export a setter for it.
const CONFIG_OUTLET = /Max\.outlet\(\s*"config"\s*,\s*"([^"]+)"/g;

// The scan only sees a literal key spelled inline. A key routed through a
// helper or a constant would vanish from it and the parity check below would
// still pass on the rest, which is the drift this test exists to catch — so
// pin the set. A failure here means either a new key (give V8 a setter and add
// it) or a call the regex can no longer see (fix the scan).
const BROADCAST_KEYS = [
  "allowNetwork",
  "compactOutput",
  "installNotice",
  "linkCheck",
  "liveApiEnabled",
  "notation",
  "projectContext",
  "reportDevice",
  "reportHostDevice",
  "sampleAudioEnabled",
  "smallModelMode",
  "tools",
  "updateDismissed",
];

describe("V8 config key parity", () => {
  it("finds every config key the server broadcasts", () => {
    expect(findConfigKeys()).toStrictEqual(BROADCAST_KEYS);
  });

  it("exports a setter for every config key the server broadcasts", () => {
    const missing = findConfigKeys().filter(
      (key) => typeof (adapter as Record<string, unknown>)[key] !== "function",
    );

    expect(missing).toStrictEqual([]);
  });

  it("accepts the keys V8 deliberately ignores", () => {
    expect(() => adapter.liveApiEnabled()).not.toThrow();
    expect(() => adapter.tools()).not.toThrow();
    expect(() => adapter.updateDismissed()).not.toThrow();
    expect(() => adapter.installNotice()).not.toThrow();
    expect(() => adapter.allowNetwork()).not.toThrow();
    expect(() => adapter.sampleAudioEnabled()).not.toThrow();
  });
});

/**
 * Scan the server sources for the config keys broadcast to Max.
 *
 * @returns Sorted, deduplicated config key names
 */
function findConfigKeys(): string[] {
  const keys = new Set<string>();

  // All of src/, not just src/mcp-server, so a config outlet added elsewhere
  // still gets caught. This file's own regex can't self-match (it spells the
  // call with an escaped paren) and test files are excluded anyway.
  for (const file of findSourceFiles(path.join(projectRoot, "src"), true)) {
    const source = fs.readFileSync(file, "utf8");

    for (const [, key] of source.matchAll(CONFIG_OUTLET)) {
      if (key != null) {
        keys.add(key);
      }
    }
  }

  return [...keys].toSorted();
}
