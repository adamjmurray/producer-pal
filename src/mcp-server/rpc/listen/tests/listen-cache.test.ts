// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { describe, expect, it } from "vitest";
import { ListenCache } from "../listen-cache.ts";
import { type Take } from "../listen-types.ts";

function take(captureId: string, pinned = false): Take {
  return { info: { captureId, pinned } as Take["info"], wav: Buffer.alloc(10) };
}

describe("listening sessions", () => {
  it("requires an issued session id and never shares takes", () => {
    const cache = new ListenCache();
    const a = cache.session();
    const b = cache.session();
    const first = take("one");

    cache.save(a, [first]);
    expect(cache.session(a.sessionId)).toBe(a);
    expect(cache.get(a, "one")).toBe(first);
    expect(cache.list(b)).toStrictEqual([]);
    expect(() => cache.get(b, "one")).toThrow("capture");
    expect(() => cache.session("foreign")).toThrow("session");
    cache.delete(a, "one");
    expect(cache.list(a)).toStrictEqual([]);
  });

  it("expires the route separately from original audio", () => {
    const cache = new ListenCache();
    const s = cache.session();

    s.selection = { path: "t0", start: "1|1", length: "1bar" };
    cache.save(s, [take("a"), take("b", true)]);
    cache.prune(Date.now() + 301000);
    expect(s.selection).toBeUndefined();
    expect(cache.list(s)).toHaveLength(2);
    cache.prune(Date.now() + 86401000);
    expect(cache.list(s)).toStrictEqual([{ captureId: "b", pinned: true }]);
    cache.delete(s, "b");
    cache.prune(Date.now() + 86402000);
    expect(() => cache.session(s.sessionId)).toThrow("session");
  });

  it("evicts oldest unpinned takes without losing half a batch", () => {
    const cache = new ListenCache(30);
    const s = cache.session();

    cache.save(s, [take("a", true), take("b")]);
    cache.save(s, [take("c"), take("d")]);
    expect(cache.list(s).map((x) => x.captureId)).toStrictEqual([
      "a",
      "c",
      "d",
    ]);
    expect(() => cache.save(s, [take("e"), take("f")], new Set(["c"]))).toThrow(
      "space",
    );
    expect(cache.list(s)).toHaveLength(3);
  });
});
