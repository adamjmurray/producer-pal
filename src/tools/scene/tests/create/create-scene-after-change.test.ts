// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

// A throw after part of a new scene landed keeps the scene's entry, with a
// detail naming what landed before it.

import { describe, expect, it } from "vitest";
import "#src/live-api-adapter/live-api-extensions.ts";
import {
  type RegisteredMockObject,
  lookupMockObject,
} from "#src/test/mocks/mock-registry.ts";
import {
  LIVE_FAILURE,
  failOnSet,
  hookCalls,
  registerScenes,
} from "#src/tools/shared/tests/write-conformance/write-conformance-fixtures.ts";
import { createScene } from "../../create-scene.ts";
import { setupCaptureMocks } from "./capture-scene-mocks.ts";

/**
 * Make the scene the next create_scene makes refuse one property.
 * @param property - The property it refuses to take
 */
function newSceneRefuses(property: string): void {
  registerScenes(2);

  hookCalls(
    lookupMockObject("live_set") as RegisteredMockObject,
    /^create_scene$/,
    {
      after: (_nth, _args, result) =>
        failOnSet(
          lookupMockObject(
            String((result as string[])[1]),
          ) as RegisteredMockObject,
          property,
        ),
    },
  );
}

describe("createScene - a throw after a property landed", () => {
  it.each([
    ["color", { name: "A", color: "#FF3636" }, "scene created, name"],
    ["tempo_enabled", { color: "#FF3636", tempo: 90 }, "scene created, color"],
    [
      "time_signature_denominator",
      { tempo: 90, timeSignature: "3/4" },
      "scene created, tempo",
    ],
  ])("names what landed before %s refused", (property, args, landed) => {
    newSceneRefuses(property);

    expect(createScene({ path: "s+", ...args })).toStrictEqual({
      id: expect.any(String),
      path: "s2",
      detail: `${LIVE_FAILURE}; already changed: ${landed}`,
    });
  });

  it("names the time signature once it is written, if reading it back throws", () => {
    registerScenes(2);

    hookCalls(
      lookupMockObject("live_set") as RegisteredMockObject,
      /^create_scene$/,
      {
        after: (_nth, _args, result) => {
          const made = lookupMockObject(
            String((result as string[])[1]),
          ) as RegisteredMockObject;
          const read = made.get.getMockImplementation();

          made.get.mockImplementation((property: string) => {
            if (property === "time_signature_numerator") {
              throw new Error(LIVE_FAILURE);
            }

            return read?.(property) ?? [0];
          });
        },
      },
    );

    expect(createScene({ path: "s+", timeSignature: "3/4" })).toStrictEqual({
      id: expect.any(String),
      path: "s2",
      detail: `${LIVE_FAILURE}; already changed: scene created, time signature`,
    });
  });

  it("sets no tempo when the call sent none", () => {
    registerScenes(2);

    const made = createScene({ path: "s+", color: "#FF3636" }) as {
      id: string;
    };

    expect(
      (lookupMockObject(made.id) as RegisteredMockObject).set.mock.calls.map(
        ([property]) => property,
      ),
    ).toStrictEqual(["color"]);
  });

  it("names what landed on a captured scene before it refused a property", () => {
    const { newScene } = setupCaptureMocks();

    failOnSet(newScene, "tempo_enabled");

    expect(
      createScene({ capture: true, color: "#FF3636", tempo: 90 }),
    ).toStrictEqual({
      id: "live_set/scenes/2",
      path: "s2",
      detail: `${LIVE_FAILURE}; already changed: scene captured, color`,
    });
  });
});
