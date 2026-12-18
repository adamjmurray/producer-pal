// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

// Which entries reach one param. The device's params are looked up only when
// two different keys could meet there; otherwise the keys alone decide.

import { beforeEach, describe, expect, it, vi } from "vitest";
import { livePath } from "#src/shared/live-api-path-builders.ts";
import { children } from "#src/test/mocks/mock-live-api.ts";
import {
  clearMockRegistry,
  registerMockObject,
} from "#src/test/mocks/mock-registry.ts";
import { type ParamEntry } from "#src/tools/device/update/device-params-schema.ts";
import {
  type ParamOutcome,
  skippedParam,
} from "#src/tools/shared/device/helpers/param-reading.ts";
import { paramOutcomes } from "../superseded-params.ts";

/**
 * Register a Roar at t0/d0, whose `routingMode` is a pseudo-param, holding
 * params by id and name.
 * @param params - Each param's id and name
 */
function registerRoar(params: Record<string, string>): void {
  const ids = Object.keys(params);

  registerMockObject("dev1", {
    path: livePath.track(0).device(0),
    type: "Device",
    properties: {
      class_display_name: "Roar",
      parameters: children(...ids),
    },
  });

  for (const [index, id] of ids.entries()) {
    registerMockObject(id, {
      path: livePath.track(0).device(0).parameter(index),
      type: "DeviceParameter",
      properties: { name: params[id], original_name: params[id] },
    });
  }
}

/**
 * @param params - The entries
 * @returns One outcome per entry: "written" for any nothing overrides
 */
function outcomesOf(params: Array<Omit<ParamEntry, "value">>): ParamOutcome[] {
  return paramOutcomes(
    LiveAPI.from("id dev1"),
    params.map((entry) => ({ ...entry, value: "0.5" })),
    (entry) => [skippedParam(entry.name ?? entry.id ?? "", "written")],
  );
}

describe("paramOutcomes", () => {
  beforeEach(() => {
    clearMockRegistry();
    registerRoar({ 701: "Gain", 702: "routingMode", 703: "Mix" });
  });

  it("doesn't read the device's params when every key is a plain name", () => {
    const getChildren = vi.spyOn(LiveAPI.prototype, "getChildren");

    expect(outcomesOf([{ name: "Gain" }, { name: "Mix" }])).toHaveLength(2);
    expect(getChildren).not.toHaveBeenCalled();
  });

  it("doesn't read them for a name in parentheses no other name starts", () => {
    const getChildren = vi.spyOn(LiveAPI.prototype, "getChildren");

    outcomesOf([{ name: "Gain (dB)" }, { name: "Mix (%)" }, { name: "Mi" }]);

    expect(getChildren).not.toHaveBeenCalled();
  });

  it("takes a name and the id of its param for one param", () => {
    expect(outcomesOf([{ name: "Gain" }, { id: "701" }])[0]).toStrictEqual({
      name: "Gain",
      detail: "named again as id 701 later in this call",
    });
  });

  it("lets keys that reach no param, or a pseudo-param, stand alone", () => {
    const outcomes = outcomesOf([
      { id: "702" },
      { name: "routingMode" },
      { name: "Nope" },
      { name: "999" },
      { id: "998" },
    ]);

    expect(outcomes).toStrictEqual(
      ["702", "routingMode", "Nope", "999", "998"].map((key) =>
        skippedParam(key, "written"),
      ),
    );
  });
});
