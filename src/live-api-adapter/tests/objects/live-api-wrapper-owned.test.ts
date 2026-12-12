// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

// An object built after an awaited plug-in wrapper request belongs to the
// wrapper and dies with it, so it must never reach the pool. See
// live-api-build.ts.

import { describe, expect, it, vi } from "vitest";
import { prepareHostDevice } from "#src/live-api-adapter/live-api-build.ts";
import { heldHostDevice } from "#src/live-api-adapter/live-api-release.ts";
import { inRequestScope } from "./in-request-scope.ts";

type Internals = { _path?: string };

const readId = Object.getOwnPropertyDescriptor(LiveAPI.prototype, "id")
  ?.get as (this: LiveAPI) => string;

/**
 * Run code the way it runs after a wrapper's reply: a new object sent to
 * this_device lands on the wrapper, so it reads another id than the host's.
 * @param run - What to run
 */
function afterWrapperReply(run: () => void): void {
  const held = heldHostDevice();
  const spy = vi
    .spyOn(LiveAPI.prototype, "id", "get")
    .mockImplementation(function (this: LiveAPI) {
      return this !== held && (this as Internals)._path === "this_device"
        ? "999"
        : readId.call(this);
    });

  try {
    run();
  } finally {
    spy.mockRestore();
  }
}

describe("a newly built object", () => {
  it.each(["live_set tracks 0", "id 5"])(
    "is reused by the next request when built for Producer Pal from %s",
    (target) => {
      let built: LiveAPI | undefined;

      inRequestScope(() => {
        prepareHostDevice();
        built = LiveAPI.from(target);

        expect(built.path).toBe(target);
      });

      inRequestScope(() => {
        prepareHostDevice();

        expect(LiveAPI.from("live_set tracks 1")).toBe(built);
      });
    },
  );

  it.each(["live_set tracks 0", "id 5"])(
    "is released but never reused when built for a wrapper from %s",
    (target) => {
      let built: LiveAPI | undefined;

      inRequestScope(() => {
        prepareHostDevice();

        afterWrapperReply(() => {
          built = LiveAPI.from(target);
        });

        expect(built?.path).toBe(target);
      });

      expect(built?.path).toBe("");

      inRequestScope(() => {
        prepareHostDevice();

        expect(LiveAPI.from("live_set tracks 1")).not.toBe(built);
      });
    },
  );

  it("is built from the target, and not reused, when Live ignores the id write", () => {
    let built: LiveAPI | undefined;

    inRequestScope(() => {
      prepareHostDevice();

      const held = heldHostDevice();
      const getId = vi
        .spyOn(LiveAPI.prototype, "id", "get")
        .mockImplementation(function (this: LiveAPI) {
          // A cleared object that ignored the write still reads its old id.
          return this !== held && (this as Internals)._path === ""
            ? "7"
            : readId.call(this);
        });
      const setId = vi
        .spyOn(LiveAPI.prototype, "id", "set")
        .mockImplementation(() => {});

      built = LiveAPI.from(5);
      getId.mockRestore();
      setId.mockRestore();

      expect(built.path).toBe("id 5");
    });

    inRequestScope(() => {
      prepareHostDevice();

      expect(LiveAPI.from("live_set tracks 1")).not.toBe(built);
    });
  });

  // A bad id leaves a cleared object pointing at nothing, which is the right
  // answer for it. Only an object that really was cleared can give it.
  it("keeps a new object an id write left pointing at nothing", () => {
    let built: LiveAPI | undefined;

    inRequestScope(() => {
      prepareHostDevice();

      const setId = vi
        .spyOn(LiveAPI.prototype, "id", "set")
        .mockImplementation(() => {});

      built = LiveAPI.from(5);
      setId.mockRestore();

      expect(built.path).toBe("");
    });
  });
});
