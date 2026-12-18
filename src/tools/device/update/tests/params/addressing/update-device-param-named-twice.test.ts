// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

// Which param entries count as naming the same param, so only the last is
// written. Two entries that reach different params both land.

import { describe, expect, it } from "vitest";
import { paramsOf, updateDevice } from "../../update-device-test-helpers.ts";
import { registerDeviceAtD2 } from "./param-addressing-fixtures.ts";

const NAMED_AGAIN = /named again/;

describe("updateDevice - params that do and don't name the same param", () => {
  it("writes two entries that name different params by id", () => {
    const [first, second] = registerDeviceAtD2(
      { id: "701", name: "One" },
      { id: "702", name: "Two" },
    );

    const result = updateDevice({
      id: "125",
      params: [
        { id: "701", value: "0.2" },
        { id: "702", value: "0.3" },
      ],
    });

    expect(first?.set).toHaveBeenCalled();
    expect(second?.set).toHaveBeenCalled();
    expect(JSON.stringify(paramsOf(result))).not.toMatch(NAMED_AGAIN);
  });

  it("doesn't take an id for the param an ambiguous name might be", () => {
    // Two params share the name, so "Dup" is written to neither: it can't be
    // the one the id entry names.
    const [first] = registerDeviceAtD2(
      { id: "711", name: "Dup" },
      { id: "712", name: "Dup" },
    );

    const result = updateDevice({
      id: "125",
      params: [
        { name: "Dup", value: "0.2" },
        { id: "711", value: "0.3" },
      ],
    });

    expect(first?.set).toHaveBeenCalledTimes(1);
    expect(paramsOf(result)).toStrictEqual([
      {
        name: "Dup",
        ok: false,
        detail: expect.stringContaining("so nothing was written"),
      },
      { id: "711", name: "Dup" },
    ]);
  });

  it("takes only an all-digit name for an id", () => {
    // The param's id is "p5", which is no number, so no name can reach it by id.
    registerDeviceAtD2({ id: "p5", name: "Gain" });

    const result = updateDevice({
      id: "125",
      params: [
        { name: "p5", value: "0.2" },
        { name: "Gain", value: "0.3" },
      ],
    });

    expect(paramsOf(result)).toStrictEqual([
      { name: "p5", ok: false, detail: expect.stringContaining("not found") },
      { id: "p5", name: "Gain" },
    ]);
  });

  it("takes an all-digit name for the param that id belongs to", () => {
    registerDeviceAtD2({ id: "505", name: "Gain" });

    const result = updateDevice({
      id: "125",
      params: [
        { name: "505", value: "0.2" },
        { id: "505", value: "0.3" },
      ],
    });

    expect(paramsOf(result)[0]).toStrictEqual({
      name: "505",
      detail: "named again as id 505 later in this call",
    });
  });

  // The keys differ, so only the device's params can tell they meet.
  it("takes a macro's two names for one param", () => {
    registerDeviceAtD2({ id: "p5", name: "Reverb", originalName: "Macro 1" });

    const result = updateDevice({
      id: "125",
      params: [
        { name: "Reverb (Macro 1)", value: "0.2" },
        { name: "Reverb", value: "0.3" },
      ],
    });

    expect(paramsOf(result)[0]).toStrictEqual({
      name: "Reverb (Macro 1)",
      detail: 'named again as "Reverb" later in this call',
    });
  });
});
