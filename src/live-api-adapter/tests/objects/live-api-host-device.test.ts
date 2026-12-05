// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

// this_device is never resolved through a pooled object: one built on behalf of
// another device lands there instead. See live-api-build.ts.

import { describe, expect, it } from "vitest";
import {
  prepareHostDevice,
  surrenderHostDevice,
} from "#src/live-api-adapter/live-api-build.ts";
import { heldHostDevice } from "#src/live-api-adapter/live-api-release.ts";
import {
  deleteMockObject,
  mockNonExistentObjects,
  registerMockObject,
} from "#src/test/mocks/mock-registry.ts";
import { inRequestScope } from "./in-request-scope.ts";

const WRAPPER_PATH = "live_set tracks 13 devices 0";

/**
 * Leave one object in the pool that takes this_device for another device, the
 * way an object built while handling a wrapper's reply does.
 * @param target - What the object is first built from
 * @returns The pooled object
 */
function poolObjectOwnedByWrapper(target: string): LiveAPI {
  let owned: LiveAPI | undefined;

  inRequestScope(() => {
    const api = LiveAPI.from(target);
    const goto = api.goto.bind(api);

    api.goto = (path: string) =>
      goto(path === "this_device" ? WRAPPER_PATH : path);
    owned = api;
  });

  return owned as LiveAPI;
}

describe("the Producer Pal device's object", () => {
  it.each(["id 157", "live_set tracks 3 clip_slots 5 clip"])(
    "resolves this_device to the host, not through a pooled object built from %s",
    (target) => {
      const owned = poolObjectOwnedByWrapper(target);

      inRequestScope(() => {
        const host = LiveAPI.from("this_device");

        expect(host).not.toBe(owned);
        expect(host.path).toBe("this_device");
      });
    },
  );

  it("does the same in a tool call, with the object held", () => {
    const owned = poolObjectOwnedByWrapper("id 157");

    inRequestScope(() => {
      prepareHostDevice();

      expect(LiveAPI.from("this_device")).toBe(heldHostDevice());
      expect(LiveAPI.from("this_device")).not.toBe(owned);
    });
  });

  it("keeps the held object across requests, unreleased", () => {
    let first: LiveAPI | undefined;

    inRequestScope(() => {
      prepareHostDevice();
      first = LiveAPI.from("this_device");
    });

    expect(first?.path).toBe("this_device");

    inRequestScope(() => {
      prepareHostDevice();

      expect(LiveAPI.from("this_device")).toBe(first);
      // The pool never hands it out for anything else.
      expect(LiveAPI.from("live_set tracks 0")).not.toBe(first);
    });
  });

  it("replaces a held object that stopped existing, and releases it", () => {
    let first: LiveAPI | undefined;

    inRequestScope(() => {
      prepareHostDevice();
      first = heldHostDevice() as LiveAPI;
    });

    mockNonExistentObjects();

    inRequestScope(() => {
      prepareHostDevice();

      expect(heldHostDevice()).not.toBe(first);
    });

    expect(first?.path).toBe("");
  });

  // A deleted object keeps its id, so exists() alone would keep it forever.
  it("replaces a held object whose device was deleted", () => {
    registerMockObject("this_device", { path: "live_set tracks 2 devices 0" });

    let first: LiveAPI | undefined;

    inRequestScope(() => {
      prepareHostDevice();
      first = heldHostDevice() as LiveAPI;
    });

    deleteMockObject("this_device");

    expect(first?.exists()).toBe(true);
    expect(first?.path).toBe("");

    inRequestScope(() => {
      prepareHostDevice();

      expect(heldHostDevice()).not.toBe(first);
      expect(LiveAPI.from("this_device")).not.toBe(first);
    });
  });

  it("gives up the held object to a caller that retargets it", () => {
    let held: LiveAPI | undefined;

    inRequestScope(() => {
      prepareHostDevice();
      held = LiveAPI.from("this_device");

      surrenderHostDevice(LiveAPI.from("live_set"));

      expect(heldHostDevice()).toBe(held);

      surrenderHostDevice(held);

      // A new one is held straight away, so no later lookup has to build it.
      expect(heldHostDevice()).not.toBe(held);
      expect(LiveAPI.from("this_device")).toBe(heldHostDevice());
      expect(LiveAPI.from("this_device").path).toBe("this_device");
    });

    expect(held?.path).toBe("");
  });
});
