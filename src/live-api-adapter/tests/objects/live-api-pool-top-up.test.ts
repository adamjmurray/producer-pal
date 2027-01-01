// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

// Code after an awaited wrapper request builds objects it can't pool. A call
// start fills the pool ahead of it with Producer Pal's own, as many as such
// code built before. See topUpPool in live-api-build.ts.

import { describe, expect, it, vi } from "vitest";
import {
  prepareHostDevice,
  topUpPool,
} from "#src/live-api-adapter/live-api-build.ts";
import {
  beginLiveApiBuildStats,
  liveApiBuildStats,
} from "#src/live-api-adapter/live-api-build-stats.ts";
import {
  MAX_POOLED_OBJECTS,
  acquirePooledObject,
  beginLiveApiScope,
  endLiveApiScope,
  poolReserveSize,
  poolShortfall,
  raisePoolReserve,
} from "#src/live-api-adapter/live-api-release.ts";
import * as maxConsole from "#src/shared/max/v8-max-console.ts";
import { buildMockObjectsFor } from "#src/test/mocks/mock-live-api.ts";
import { inRequestScope } from "./in-request-scope.ts";

const WRAPPER = "999";

/**
 * Resolve tracks the way code after a wrapper's reply does.
 * @param count - How many tracks to resolve
 * @returns The objects
 */
function resolveAfterWrapperReply(count: number): LiveAPI[] {
  const built: LiveAPI[] = [];

  buildMockObjectsFor(WRAPPER, () => {
    for (let i = 0; i < count; i++) {
      built.push(LiveAPI.from(`live_set tracks ${i}`));
    }
  });

  return built;
}

/**
 * Start a call: hold the device's object and top up the pool.
 * @returns How many objects the top-up built
 */
function startCall(): number {
  prepareHostDevice();

  return filledBy(topUpPool);
}

/**
 * @param fill - What fills the pool
 * @returns How many objects the build stats say it built ahead
 */
function filledBy(fill: () => void): number {
  fill();
  beginLiveApiBuildStats();

  return liveApiBuildStats().builtAhead;
}

/**
 * Run a call whose code after a wrapper's reply resolves `demand` objects.
 * @param demand - How many objects it resolves
 * @returns How many of them it built for the wrapper
 */
function callNeeding(demand: number): number {
  let built = 0;

  inRequestScope(() => {
    startCall();
    beginLiveApiBuildStats();
    resolveAfterWrapperReply(demand);
    built = liveApiBuildStats().constructed;
  });

  return built;
}

/**
 * @param run - What to run
 * @returns How many objects it built
 */
function constructedBy(run: () => void): number {
  beginLiveApiBuildStats();
  run();

  return liveApiBuildStats().constructed;
}

describe("topUpPool", () => {
  it("builds nothing before anything was built for a wrapper", () => {
    inRequestScope(() => {
      expect(startCall()).toBe(0);
    });
  });

  it("builds ahead what the last call built for a wrapper", () => {
    inRequestScope(() => {
      startCall();

      expect(constructedBy(() => resolveAfterWrapperReply(3))).toBe(3);
    });

    inRequestScope(() => {
      expect(startCall()).toBe(3);
      expect(constructedBy(() => resolveAfterWrapperReply(3))).toBe(0);
    });
  });

  it("pools what it builds, so later calls build nothing", () => {
    inRequestScope(() => {
      startCall();
      resolveAfterWrapperReply(2);
    });

    for (let call = 0; call < 3; call++) {
      inRequestScope(() => {
        startCall();

        expect(constructedBy(() => resolveAfterWrapperReply(2))).toBe(0);
      });
    }
  });

  it("builds only what the free list lacks", () => {
    raisePoolReserve();
    raisePoolReserve();

    inRequestScope(() => {
      expect(startCall()).toBe(2);
    });

    inRequestScope(() => {
      expect(startCall()).toBe(0);
    });
  });

  it("stops after its time, and the next calls go on with it", () => {
    let now = 0;

    // Each read of the clock is 700 ms after the last.
    vi.spyOn(Date, "now").mockImplementation(() => (now += 700));

    for (let i = 0; i < 5; i++) {
      raisePoolReserve();
    }

    const filled = [startCall(), startCall(), startCall()];

    expect(filled).toStrictEqual([2, 2, 1]);
    expect(poolShortfall()).toBe(0);
  });

  // A fill that runs out of time leaves the code after the await building for a
  // wrapper while later fills catch up. Those builds were counted already.
  // Slow builds make it take several fills without many mock objects, which are
  // slow to make.
  it.each([
    { demand: 130, buildMs: 13, fills: 1 },
    { demand: 100, buildMs: 130, fills: 7 },
  ])(
    "settles the reserve at exactly what the code after the await needs ($demand, fills: $fills)",
    ({ demand, buildMs, fills }) => {
      let now = 0;
      let calls = 0;

      // A build reads the clock once.
      vi.spyOn(Date, "now").mockImplementation(() => (now += buildMs));

      let wrapperBuilds = Infinity;

      for (; calls < 20 && wrapperBuilds > 0; calls++) {
        wrapperBuilds = callNeeding(demand);

        expect(poolReserveSize()).toBe(demand);
      }

      expect(wrapperBuilds).toBe(0);
      // The first call finds nothing to fill.
      expect(calls - 1).toBe(fills);
    },
  );

  it("puts objects on the free list with their paths cleared", () => {
    raisePoolReserve();

    inRequestScope(() => {
      startCall();

      expect(acquirePooledObject()?.path).toBe("");
    });
  });

  it("adds nothing when what it builds belongs to a wrapper", () => {
    raisePoolReserve();
    raisePoolReserve();

    inRequestScope(() => {
      prepareHostDevice();

      // The first one shows it, and stops the fill.
      expect(filledBy(() => buildMockObjectsFor(WRAPPER, topUpPool))).toBe(1);
      expect(acquirePooledObject()).toBeUndefined();
    });

    // Released with the request that built it, and not pooled then either.
    inRequestScope(() => {
      prepareHostDevice();

      expect(acquirePooledObject()).toBeUndefined();
    });
  });

  it("doesn't raise the reserve for what it built for a wrapper", () => {
    raisePoolReserve();

    inRequestScope(() => {
      prepareHostDevice();
      buildMockObjectsFor(WRAPPER, topUpPool);
    });

    expect(poolShortfall()).toBe(1);
  });

  it("stops at an object whose path didn't clear, and leaves it to the request", () => {
    raisePoolReserve();
    raisePoolReserve();

    inRequestScope(() => {
      prepareHostDevice();

      const setPath = vi
        .spyOn(LiveAPI.prototype, "path", "set")
        .mockImplementation(() => {});

      const filled = filledBy(topUpPool);

      setPath.mockRestore();

      expect(filled).toBe(1);
      expect(acquirePooledObject()).toBeUndefined();
    });

    // The request's release cleared and pooled it.
    expect(poolShortfall()).toBe(1);
  });

  it("builds nothing with no device object held", () => {
    raisePoolReserve();

    inRequestScope(() => {
      expect(filledBy(topUpPool)).toBe(0);
    });
  });

  it("never asks for more than the free list's cap", () => {
    for (let i = 0; i < MAX_POOLED_OBJECTS + 5; i++) {
      raisePoolReserve();
    }

    expect(poolShortfall()).toBe(MAX_POOLED_OBJECTS);
  });

  it("serves a request already in flight, and pools what it took once both end", () => {
    raisePoolReserve();
    beginLiveApiScope();
    prepareHostDevice();

    const early = LiveAPI.from("live_set tracks 0");

    // A second call starts while the first is parked on a wrapper.
    beginLiveApiScope();
    startCall();

    // The first resumes after the wrapper's reply, and takes the new object.
    beginLiveApiBuildStats();

    const [late] = resolveAfterWrapperReply(1);

    expect(liveApiBuildStats().constructed).toBe(0);
    expect(late).not.toBe(early);
    expect(early.path).toBe("live_set tracks 0");

    endLiveApiScope();
    endLiveApiScope();

    inRequestScope(() => {
      prepareHostDevice();

      const reused = [acquirePooledObject(), acquirePooledObject()];

      expect(reused).toContain(late);
      expect(reused).toContain(early);
    });
  });

  it("goes on with the call when building fails", () => {
    const logged = vi
      .spyOn(maxConsole, "maxError")
      .mockImplementation(() => {});

    raisePoolReserve();

    inRequestScope(() => {
      prepareHostDevice();

      const getId = vi
        .spyOn(LiveAPI.prototype, "id", "get")
        .mockImplementation(() => {
          throw new Error("no Live");
        });

      topUpPool();
      getId.mockRestore();
    });

    expect(logged).toHaveBeenCalledWith(
      "Could not fill the LiveAPI pool: no Live",
    );
  });
});
