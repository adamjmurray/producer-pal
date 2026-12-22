// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

// Which targets a request may resolve once and reuse, and — mostly — which it
// may not. See live-api-build.ts for why the safe list is this short.

import { describe, expect, it } from "vitest";
import {
  beginLiveApiScope,
  endLiveApiScope,
  memoizedObject,
  requestMemo,
} from "#src/live-api-adapter/live-api-release.ts";
import { livePath } from "#src/shared/live-api-path-builders.ts";
import { mockNonExistentObjects } from "#src/test/mocks/mock-registry.ts";

describe("live-api memo", () => {
  it("hands back the same object for a stable target", () => {
    expect(LiveAPI.from(livePath.liveSet)).toBe(LiveAPI.from(livePath.liveSet));
    expect(LiveAPI.from(livePath.masterTrack())).toBe(
      LiveAPI.from(livePath.masterTrack()),
    );
  });

  it.each([livePath.view.app, livePath.view.song, "live_app"])(
    "hands back the same object for the stable target %s",
    (target) => {
      expect(LiveAPI.from(target)).toBe(LiveAPI.from(target));
    },
  );

  // With no held object (no tool call started), one is built and reused for
  // the rest of the request. See live-api-host-device.test.ts for the held one.
  it("hands back the same object for this_device", () => {
    expect(LiveAPI.from("this_device")).toBe(LiveAPI.from("this_device"));
  });

  // The one that matters. Tools read a path, mutate, then read the same path
  // again to compare: copyClipToSlot reads the destination slot's clip id,
  // duplicates into it, and re-reads to tell a real copy from the clip that was
  // already there. Reusing the first object turns every copy into "no clip
  // landed".
  it("resolves an ordinary path afresh every time", () => {
    const path = livePath.track(0).clipSlot(0).clip();

    expect(LiveAPI.from(path)).not.toBe(LiveAPI.from(path));
  });

  // The object a delete ran through still reports its old id, so an id target
  // must follow the id, not the path it first resolved to.
  it("resolves an id target afresh every time", () => {
    expect(LiveAPI.from("id 42")).not.toBe(LiveAPI.from("id 42"));
  });

  // Identity can't show this: the object goes on the free list and the next
  // request pops the same one straight back off, which is pooling working.
  it("forgets a stable target when the request ends", () => {
    beginLiveApiScope();

    LiveAPI.from(livePath.liveSet);

    expect(memoizedObject(livePath.liveSet)).toBeDefined();

    endLiveApiScope();

    expect(memoizedObject(livePath.liveSet)).toBeUndefined();
  });

  // A remembered object is checked before it is handed back, so a Live version
  // that drops one of these paths costs a rebuild rather than a wrong answer.
  it("rebuilds a stable target that has stopped existing", () => {
    const first = LiveAPI.from(livePath.liveSet);

    expect(first.exists()).toBe(true);

    mockNonExistentObjects();

    expect(LiveAPI.from(livePath.liveSet)).not.toBe(first);
  });

  // A rack's return chain names, and anything else a request reads once and
  // reuses. Same lifetime as a memoized object: settled within a request,
  // stale after it.
  it("computes a derived value once per request and forgets it after", () => {
    let computed = 0;
    const compute = (): number => ++computed;

    beginLiveApiScope();

    expect(requestMemo("count", compute)).toBe(1);
    expect(requestMemo("count", compute)).toBe(1);
    expect(requestMemo("other", compute)).toBe(2);

    endLiveApiScope();

    expect(requestMemo("count", compute)).toBe(3);
  });

  // Requests overlap whenever a tool awaits, and the second one can rename the
  // very thing the first derived its value from.
  it("stops reusing a derived value once a second request is in flight", () => {
    let computed = 0;
    const compute = (): number => ++computed;

    beginLiveApiScope();

    expect(requestMemo("count", compute)).toBe(1);

    // A second request starts while the first is suspended on an await.
    beginLiveApiScope();

    expect(requestMemo("count", compute)).toBe(2);
    expect(requestMemo("count", compute)).toBe(3);

    endLiveApiScope();

    // The first request resumes: its value predates the other request's writes.
    expect(requestMemo("count", compute)).toBe(4);

    endLiveApiScope();
  });
});
