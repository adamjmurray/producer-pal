// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

// Live settles a new routing type's channel only on a later tick, so whether a
// conversion lost one is read once the channels have stopped changing.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { livePath } from "#src/shared/live-api-path-builders.ts";
import {
  type RegisteredMockObject,
  clearMockRegistry,
  registerMockObject,
} from "#src/test/mocks/mock-registry.ts";
import { lostRoutings } from "../../helpers/convert/lost-routings.ts";
import "#src/live-api-adapter/live-api-extensions.ts";

const INPUT = "input_routing_channel";
const OUTPUT = "output_routing_channel";

describe("lostRoutings", () => {
  let track: RegisteredMockObject;
  let now: number;
  /** What Live does once this much time has passed, in order. */
  let later: Array<{ at: number; run: () => void }>;

  beforeEach(() => {
    clearMockRegistry();
    now = 0;
    later = [];
    track = registerMockObject("kit", { path: livePath.track(0) });
    // A sleep moves the clock on by what was scheduled, so the tests pin how
    // long the wait is, not how many looks it takes.
    vi.stubGlobal(
      "Task",
      class {
        callback: () => void;

        constructor(callback: () => void) {
          this.callback = callback;
        }

        schedule(ms: number): void {
          now += ms;

          while (later[0] != null && later[0].at <= now) {
            later.shift()!.run();
          }

          this.callback();
        }
      },
    );
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  /** Put the track on a channel. */
  function select(property: string, name: string): void {
    track.properties[property] = [
      JSON.stringify({ [property]: { identifier: 1, display_name: name } }),
    ];
  }

  /** Have Live move the track to a channel after some time. */
  function selectAt(at: number, property: string, name: string): void {
    later.push({ at, run: () => select(property, name) });
  }

  /** Look for lost routings, on the track the tests share. */
  async function lost(wanted: Record<string, string>): Promise<string[]> {
    const routings = await lostRoutings(
      Object.entries(wanted).map(([property, name]) => ({
        on: LiveAPI.from("kit"),
        property,
        name,
      })),
    );

    return routings.map(({ property }) => property);
  }

  it.each([10, 60, 110, 190])(
    "sees Live settle on the channel by itself after %i ms",
    async (at) => {
      select(OUTPUT, "Main");
      selectAt(at, OUTPUT, "Track In");

      expect(await lost({ [OUTPUT]: "Track In" })).toStrictEqual([]);
    },
  );

  it.each([10, 60, 110, 190])(
    "isn't fooled by the old type's channel of that name, dropped after %i ms",
    async (at) => {
      select(INPUT, "Ch. 3");
      selectAt(at, INPUT, "All Channels");

      expect(await lost({ [INPUT]: "Ch. 3" })).toStrictEqual([INPUT]);
    },
  );

  it("answers only the channels that were lost, as soon as they are stable", async () => {
    select(INPUT, "All Channels");
    select(OUTPUT, "Track In");

    expect(
      await lost({ [INPUT]: "Ch. 3", [OUTPUT]: "track in" }),
    ).toStrictEqual([INPUT]);
    expect(now).toBe(200);
  });

  it("gives up on channels that keep changing, and reads them once more", async () => {
    select(OUTPUT, "Main");

    for (let at = 100; at < 600; at += 100) {
      selectAt(at, OUTPUT, `Channel ${at}`);
    }

    selectAt(600, OUTPUT, "Track In");

    expect(await lost({ [OUTPUT]: "Track In" })).toStrictEqual([]);
    expect(now).toBe(600);
  });

  it("only reads, so it adds no undo step", async () => {
    select(INPUT, "All Channels");
    await lost({ [INPUT]: "Ch. 3" });

    expect(track.set).not.toHaveBeenCalled();
    expect(track.call).not.toHaveBeenCalled();
  });

  it("counts a channel it can't read as lost, without throwing", async () => {
    track.get.mockImplementation(() => {
      throw new Error("no");
    });

    expect(await lost({ [INPUT]: "Ch. 3" })).toStrictEqual([INPUT]);
  });

  it("waits for nothing when there is no channel to check", async () => {
    expect(await lost({})).toStrictEqual([]);
    expect(now).toBe(0);
  });
});
