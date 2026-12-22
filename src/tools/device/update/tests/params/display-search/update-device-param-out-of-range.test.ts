// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

// One rule for a number past a param's range, native or hosted: set the nearest
// end and say so, or skip the param when no range can be read or the number has a
// unit the param doesn't show.

import { beforeEach, describe, expect, it } from "vitest";
import { capturedWarnings } from "#src/shared/max/v8-warning-capture.ts";
import { clearMockRegistry } from "#src/test/mocks/mock-registry.ts";
import {
  type WrapperMessage,
  infoReply,
  installWrapper,
  registerWrapperDevice,
} from "#src/tools/device/tests/helpers/plugin-host-wrapper-fixtures.ts";
import { loadParamRig } from "../../../../../../../scripts/live-api/plugin-host/tests/write/param-rig-test-helpers.ts";
import {
  livePath,
  noParamLanded,
  paramsOf,
  registerContinuousParam,
  registerDeviceWithParams,
  updateDevice,
} from "../../update-device-test-helpers.ts";

const NEAREST = "was set to the nearest valid value";

/**
 * Register t0/d0 with "Amount", which displays as given, and "Other", 0 to 1.
 * @param display - What Live shows for a raw value of "Amount"
 */
function nativeDevice(display: (value: number) => string): void {
  registerDeviceWithParams("amount", "other");
  registerContinuousParam("amount", {
    name: "Amount",
    value: 0.5,
    display: (value: unknown) => display(Number(value)),
  });
  registerContinuousParam("other", {
    name: "Other",
    value: 0.5,
    display: (value: unknown) => Number(value).toFixed(2),
  });
}

/**
 * Register t0/d0 as a hosted plug-in with "Amount", which displays as given.
 * The real wrapper.js searches for its value; "Other" just lands as asked.
 * @param display - What the plug-in shows for a 0-1 value of "Amount"
 */
function hostedDevice(display: (value: number) => string): void {
  registerWrapperDevice({
    id: "dev1",
    path: String(livePath.track(0).device(0)),
  });

  const { rig } = loadParamRig(display, 0.5);

  installWrapper({
    info: () => infoReply("Pro-Q 4"),
    write: (request) => {
      const [sent] = request.params as WrapperMessage[];
      const entries = JSON.stringify([{ ...sent, name: "P" }]);
      // Through JSON, as a reply goes: the result is from another realm.
      const [amount] = JSON.parse(
        rig.run(`JSON.stringify(writeParams(${entries}))`) as string,
      ) as WrapperMessage[];

      return {
        success: true,
        params: [
          { ...amount, name: "Amount" },
          { ok: true, index: 2, name: "Other", value: 0.25, display: "0.25" },
        ],
      };
    },
  });
}

/**
 * @param value - What to write to "Amount"
 * @returns Both params' entries, "Amount" first
 */
async function setAmount(value: string): Promise<unknown[]> {
  // Only a hosted plug-in answers with a promise.
  const result = await Promise.resolve().then(() =>
    updateDevice({
      id: "dev1",
      params: [
        { name: "Amount", value },
        { name: "Other", value: "0.25" },
      ],
    }),
  );

  return paramsOf(result);
}

describe("updateDevice - a value past the param's range", () => {
  beforeEach(() => {
    clearMockRegistry();
  });

  it.each([
    {
      param: "a hosted param showing plain numbers",
      register: () => hostedDevice((v) => v.toFixed(2)),
      value: "30",
      entry: {
        id: "h1",
        value: "1.00",
        detail: `only goes from 0.00 to 1.00, so 30 ${NEAREST}`,
      },
    },
    {
      param: "a hosted param showing a unit",
      register: () =>
        hostedDevice((v) =>
          v < 0.5
            ? `${(20 + v * 1000).toFixed(1)} Hz`
            : `${(v * 20).toFixed(1)} kHz`,
        ),
      value: "99 kHz",
      entry: {
        id: "h1",
        value: "20.0 kHz",
        detail: `only goes from 20.0 Hz to 20.0 kHz, so 99 kHz ${NEAREST}`,
      },
    },
    {
      param: "a hosted param showing plain numbers, sent a unit",
      register: () => hostedDevice((v) => v.toFixed(2)),
      value: "30%",
      entry: {
        ok: false,
        detail:
          'not set: "30%" is out of range; the param shows plain numbers from 0.00 to 1.00, with no unit',
      },
    },
    {
      param: "a hosted param showing plain numbers, sent a unit within them",
      register: () => hostedDevice((v) => String(Math.round(v * 100))),
      value: "30%",
      entry: { id: "h1", value: "30" },
    },
    {
      param: "a hosted param showing plain numbers up to a word",
      register: () =>
        hostedDevice((v) => (v > 0.9999 ? "Max" : (v * 10).toFixed(1))),
      value: "30",
      entry: {
        id: "h1",
        value: "10.0",
        detail: `only goes from 0.0 to 10.0 (or "Max"), so 30 ${NEAREST}`,
      },
    },
    {
      param: "a hosted param showing plain numbers up to a word, sent a unit",
      register: () =>
        hostedDevice((v) => (v > 0.9999 ? "Max" : (v * 10).toFixed(1))),
      value: "30%",
      entry: {
        ok: false,
        detail:
          'not set: "30%" is out of range; the param shows plain numbers from 0.0 to 10.0, with no unit',
      },
    },
    {
      param: "a hosted param showing plain numbers after a word",
      register: () =>
        hostedDevice((v) => (v < 0.0001 ? "Off" : (v * 10).toFixed(1))),
      value: "-5",
      entry: {
        id: "h1",
        value: "0.0",
        detail: `only goes from 0.0 to 10.0 (or "Off"), so -5 ${NEAREST}`,
      },
    },
    {
      param: "a hosted param showing note fractions",
      register: () => hostedDevice((v) => `1/${2 ** (5 - Math.round(v * 4))}`),
      value: "0.25",
      entry: {
        id: "h1",
        value: "1/32",
        detail: "value read back as shown, not as sent",
      },
    },
    {
      param: "a hosted pan",
      register: () =>
        hostedDevice((v) =>
          v === 0.5
            ? "C"
            : `${Math.round(Math.abs(v - 0.5) * 100)}${v < 0.5 ? "L" : "R"}`,
        ),
      value: "0",
      entry: {
        id: "h1",
        value: "1L",
        detail: "value read back as shown, not as sent",
      },
    },
    {
      param: "a native param showing plain numbers up to a word",
      register: () =>
        nativeDevice((v) => (v > 0.9999 ? "Max" : (v * 10).toFixed(1))),
      value: "30",
      entry: {
        id: "amount",
        value: 10,
        detail: `only goes from 0.0 to 10.0 (or "Max"), so 30 ${NEAREST}`,
      },
    },
    {
      param: "a hosted option list showing plain numbers",
      register: () => hostedDevice((v) => String(2 ** Math.round(v * 3))),
      value: "16",
      entry: {
        id: "h1",
        value: "8",
        detail: `only goes from 1 to 8, so 16 ${NEAREST}`,
      },
    },
    {
      param: "a native param showing plain numbers",
      register: () => nativeDevice((v) => v.toFixed(2)),
      value: "30",
      entry: {
        id: "amount",
        value: 1,
        detail: `only goes from 0.00 to 1.00, so 30 ${NEAREST}`,
      },
    },
    {
      param: "a native param showing a unit",
      register: () => nativeDevice((v) => `${(v * 100).toFixed(1)} %`),
      value: "200%",
      entry: {
        id: "amount",
        value: 100,
        detail: `only goes from 0.0 % to 100.0 %, so 200% ${NEAREST}`,
      },
    },
    {
      param: "a native param showing plain numbers, sent a unit",
      register: () => nativeDevice((v) => v.toFixed(2)),
      value: "30%",
      entry: {
        ok: false,
        detail:
          'displays a plain number from 0.00 to 1.00 and never says what it measures, so "30%" was not written — send the number on its own',
      },
    },
    {
      param: "a native param with no readable range",
      register: () => nativeDevice(() => "50.0 %"),
      value: "30",
      entry: {
        ok: false,
        detail:
          'has no readable display range, so it takes a plain number from 0 to 1 — "30" was not written',
      },
    },
  ])(
    "on $param, answers on its entry and still sets the others",
    async ({ register, value, entry }) => {
      register();

      const [amount, other] = await setAmount(value);

      expect(amount).toStrictEqual({ name: "Amount", ...entry });
      expect(other).toStrictEqual({ id: expect.any(String), name: "Other" });
      expect(capturedWarnings()).toHaveLength(0);
    },
  );

  it.each(["0", "1", "0.00", "1.00"])(
    "says nothing for %s, an end of the range",
    async (value) => {
      nativeDevice((v) => v.toFixed(2));

      const [amount] = await setAmount(value);

      expect(amount).toStrictEqual({ id: "amount", name: "Amount" });
    },
  );

  it.each([
    ["a floor that shows a number", "-60.0 dB", -60],
    ["a floor that shows -inf", "-inf dB", -70],
  ])("sets a level under %s to it", async (_floor, floor, shown) => {
    // The floor's text covers the bottom of the range, as Live's does.
    nativeDevice((v) => (v < 0.1 ? floor : `${(v * 66 - 60).toFixed(1)} dB`));

    const [amount] = await setAmount("-80 dB");

    expect(amount).toStrictEqual({
      id: "amount",
      name: "Amount",
      value: shown,
      detail: `only goes from ${floor} to 6.0 dB, so -80 dB ${NEAREST}`,
    });
  });

  it.each(["NaN", "Infinity", "1e999", "loud"])(
    "skips %s, which is no number",
    (value) => {
      nativeDevice((v) => v.toFixed(2));

      expect(
        noParamLanded(() =>
          updateDevice({ id: "dev1", params: [{ name: "Amount", value }] }),
        ),
      ).toContain(`could not interpret "${value}" as a value`);
    },
  );
});
