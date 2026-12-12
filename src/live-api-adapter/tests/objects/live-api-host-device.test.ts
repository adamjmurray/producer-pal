// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

// this_device is never resolved through a pooled object: one built on behalf of
// another device lands there instead. See live-api-build.ts.

import { describe, expect, it, vi } from "vitest";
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
import * as maxConsole from "#src/shared/max/v8-max-console.ts";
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
      goto(path.replace(/^this_device(?=\s|$)/, WRAPPER_PATH));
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

  it.each(["id 157", "live_set tracks 3 clip_slots 5 clip"])(
    "resolves a this_device path from the host's own path, not through a pooled object built from %s",
    (target) => {
      registerMockObject("this_device", {
        path: "live_set tracks 2 devices 0",
      });
      const owned = poolObjectOwnedByWrapper(target);

      inRequestScope(() => {
        prepareHostDevice();

        const track = LiveAPI.from("this_device canonical_parent");
        const param = LiveAPI.from("this_device   parameters 0");

        expect(track).toBe(owned);
        expect(track.path).toBe("live_set tracks 2 devices 0 canonical_parent");
        expect(param.path).toBe("live_set tracks 2 devices 0 parameters 0");
        expect(heldHostDevice()?.path).toBe("live_set tracks 2 devices 0");
      });
    },
  );

  it.each([" this_device", "this_device ", "\tthis_device\n"])(
    "treats %j as this_device itself",
    (target) => {
      inRequestScope(() => {
        prepareHostDevice();

        expect(LiveAPI.from(target)).toBe(heldHostDevice());
      });
    },
  );

  it("keeps a line break inside the rest of the path", () => {
    registerMockObject("this_device", { path: "live_set tracks 2 devices 0" });

    inRequestScope(() => {
      prepareHostDevice();

      expect(LiveAPI.from("this_device canonical_parent\nview").path).toBe(
        "live_set tracks 2 devices 0 canonical_parent\nview",
      );
    });
  });

  it("falls back to the path as sent when the host's own path is empty", () => {
    // An object that can't resolve this_device reads an empty path.
    const read = Object.getOwnPropertyDescriptor(LiveAPI.prototype, "path")
      ?.get as (this: LiveAPI) => string;

    vi.spyOn(LiveAPI.prototype, "path", "get").mockImplementation(function (
      this: LiveAPI,
    ) {
      return (this as unknown as { _path?: string })._path === "this_device"
        ? ""
        : read.call(this);
    });

    const owned = poolObjectOwnedByWrapper("id 157");
    const goto = vi.fn();

    owned.goto = goto;

    inRequestScope(() => {
      LiveAPI.from("this_device canonical_parent");
    });

    expect(goto).toHaveBeenCalledExactlyOnceWith(
      "this_device canonical_parent",
    );
  });

  it("builds children under the host's own path, held or rewritten", () => {
    registerMockObject("this_device", { path: "live_set tracks 2 devices 0" });

    inRequestScope(() => {
      prepareHostDevice();

      expect(LiveAPI.from("this_device").child("canonical_parent").path).toBe(
        "live_set tracks 2 devices 0 canonical_parent",
      );
      expect(
        LiveAPI.from("this_device parameters 0").child("value_items").path,
      ).toBe("live_set tracks 2 devices 0 parameters 0 value_items");
    });
  });

  it("leaves paths that only start with the letters alone", () => {
    inRequestScope(() => {
      expect(LiveAPI.from("this_devices 0").path).toBe("this_devices 0");
    });
  });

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

  it("hands nothing to release when it had no object to replace", () => {
    const maxError = vi.spyOn(maxConsole, "maxError");

    inRequestScope(() => {
      expect(heldHostDevice()).toBeNull();

      prepareHostDevice();
    });

    expect(maxError).not.toHaveBeenCalled();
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
