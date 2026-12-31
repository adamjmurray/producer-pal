// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

// A bare number on a hosted param is in the unit the plug-in shows, so the
// wrapper is told which numbers had no unit, and a read-back that it scaled
// is compared in that unit. A number with a unit is compared in its own unit,
// at the display's precision.

import { beforeEach, describe, expect, it, vi } from "vitest";
import { clearMockRegistry } from "#src/test/mocks/mock-registry.ts";
import {
  type WrapperMessage,
  infoReply,
  installWrapper,
  registerWrapperDevice,
} from "#src/tools/device/tests/helpers/plugin-host-wrapper-fixtures.ts";
import { AUTOMATION_OVERRIDDEN } from "#src/tools/shared/arrangement/tracks/automation-override.ts";
import { livePath, updateDevice } from "../update-device-test-helpers.ts";

const PATH = String(livePath.track(0).device(0));
const HIT = { id: "device-123", path: "t0/d0" };

/**
 * Answer `write` with one result, and hand back the entries it was sent.
 * @param result - What the wrapper answers for the one entry
 * @returns The entries the wrapper heard
 */
function wrapperAnswers(result: WrapperMessage): WrapperMessage[] {
  return installWrapper({
    info: () => infoReply("Pro-Q 4"),
    write: () => ({ success: true, params: [result] }),
  });
}

/**
 * @param value - The value written to "Freq"
 * @returns What the call answered
 */
async function setFreq(value: string): Promise<unknown> {
  return await Promise.resolve().then(() =>
    updateDevice({ id: "device-123", params: [{ name: "Freq", value }] }),
  );
}

/**
 * @param value - The value written to "Freq"
 * @param result - What the wrapper answers for it
 * @returns The one entry the wrapper was sent
 */
async function sentFor(
  value: string,
  result: WrapperMessage,
): Promise<WrapperMessage> {
  const heard = wrapperAnswers(result);

  await setFreq(value);

  const write = heard.find((request) => request.op === "write");
  const [entry] = (write?.params ?? []) as WrapperMessage[];

  return entry as WrapperMessage;
}

describe("updateDevice hosted plug-in params in the displayed unit", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    clearMockRegistry();
    registerWrapperDevice({ path: PATH });
  });

  const ok = { ok: true, index: 3, name: "Freq", value: 0.5 };

  it.each([
    ["3", { name: "Freq", text: "3", number: 3, bare: true }],
    ["0.8", { name: "Freq", text: "0.8", number: 0.8, bare: true }],
    ["-6", { name: "Freq", text: "-6", number: -6, bare: true }],
    ["\u22126", { name: "Freq", text: "\u22126", number: -6, bare: true }],
    ["\u20136", { name: "Freq", text: "\u20136", number: -6, bare: true }],
    ["- 6", { name: "Freq", text: "- 6", number: -6, bare: true }],
    ["+ 6", { name: "Freq", text: "+ 6", number: 6, bare: true }],
  ])("flags the bare number %s", async (value, expected) => {
    expect(await sentFor(value, ok)).toStrictEqual(expected);
  });

  it.each([
    ["3 kHz", { name: "Freq", text: "3 kHz", number: 3000 }],
    ["3000 Hz", { name: "Freq", text: "3000 Hz", number: 3000 }],
    ["0.8 s", { name: "Freq", text: "0.8 s", number: 800 }],
    ["0.8 sec", { name: "Freq", text: "0.8 sec", number: 800 }],
    ["800 ms", { name: "Freq", text: "800 ms", number: 800 }],
    ["-6 dB", { name: "Freq", text: "-6 dB", number: -6 }],
    ["\u22126 dB", { name: "Freq", text: "\u22126 dB", number: -6 }],
    ["- 6.0 dB", { name: "Freq", text: "- 6.0 dB", number: -6 }],
    ["0.8k", { name: "Freq", text: "0.8k", number: 800 }],
  ])("sends %s as written, with no flag", async (value, expected) => {
    expect(await sentFor(value, ok)).toStrictEqual(expected);
  });

  // A ratio goes as text too: the wrapper reads it once it knows the param
  // shows ratios.
  it.each([
    "4:1",
    "1.5 : 1",
    "1/16",
    "1 - 2",
    "A-B",
    "Osc 1 - Saw",
    "-",
    "--",
    "- dB",
    "\u2212",
  ])("sends %s, which isn't a number, without a number", async (value) => {
    expect(await sentFor(value, ok)).toStrictEqual({
      name: "Freq",
      text: value,
    });
  });

  it("reports only identity when a bare kHz number landed on it", async () => {
    wrapperAnswers({ ...ok, display: "3.00 kHz", scale: 1000 });

    expect(await setFreq("3")).toStrictEqual({
      ...HIT,
      params: [{ id: "h3", name: "Freq" }],
    });
  });

  it("reports only identity when a bare s number landed on it", async () => {
    wrapperAnswers({ ...ok, display: "0.80 s", scale: 1000 });

    expect(await setFreq("0.8")).toStrictEqual({
      ...HIT,
      params: [{ id: "h3", name: "Freq" }],
    });
  });

  it.each([
    ["57", "57 µs", 0.001],
    ["57", "57 \u03BCs", 0.001],
    ["1500", "1.5 ms", 0.001],
    ["-20", "-20 µs", 0.001],
    ["20", "+20 µs", 0.001],
    ["20", "20 µs (fast)", 0.001],
    ["0.5", ".5 min", 60000],
    ["3", "3.00 min", 60000],
    ["0.5", "30.0 s", 60000],
    ["-20", "\u2212 20 µs", 0.001],
    ["-6", "\u22126.0 dB", undefined],
    ["-6", "- 6.0 dB", undefined],
    ["-6", "\u20136.0", undefined],
    ["\u22126", "-6.0 dB", undefined],
    ["3", "+3.0", undefined],
    ["3", "+ 3.0 st", undefined],
  ])(
    "reports only identity when a bare %s landed on %s",
    async (value, display, scale) => {
      wrapperAnswers({ ...ok, display, scale });

      expect(await setFreq(value)).toStrictEqual({
        ...HIT,
        params: [{ id: "h3", name: "Freq" }],
      });
    },
  );

  it("still says so when a scaled bare number landed elsewhere", async () => {
    wrapperAnswers({ ...ok, display: "20.0 kHz", scale: 1000 });

    expect(await setFreq("30")).toStrictEqual({
      ...HIT,
      params: [
        {
          id: "h3",
          name: "Freq",
          value: "20.0 kHz",
          detail: "value read back as shown, not as sent",
        },
      ],
    });
  });

  it("compares a plain bare number as it did before", async () => {
    wrapperAnswers({ ...ok, display: "-6.00 dB" });

    expect(await setFreq("-6")).toStrictEqual({
      ...HIT,
      params: [{ id: "h3", name: "Freq" }],
    });
  });

  it.each(["-inf dB", "-inf"])(
    "says %s landed on the lowest value when the param has no -inf",
    async (value) => {
      wrapperAnswers({ ...ok, display: "-144.0 dB", floor: true });

      expect(await setFreq(value)).toStrictEqual({
        ...HIT,
        params: [
          {
            id: "h3",
            name: "Freq",
            value: "-144.0 dB",
            detail: "no -inf on this param; set to its lowest value",
          },
        ],
      });
    },
  );

  it("reports -inf with no detail when the param shows it", async () => {
    wrapperAnswers({ ...ok, display: "-inf dB" });

    expect(await setFreq("-inf dB")).toStrictEqual({
      ...HIT,
      params: [{ id: "h3", name: "Freq", value: "-inf dB" }],
    });
  });

  it("joins the range onto what else the entry says", async () => {
    wrapperAnswers({
      ...ok,
      display: "1.00",
      range: { from: "0.00", to: "1.00" },
      overrode: true,
    });

    expect(await setFreq("5")).toStrictEqual({
      ...HIT,
      params: [
        {
          id: "h3",
          name: "Freq",
          value: "1.00",
          detail: `only goes from 0.00 to 1.00, so 5 was set to the nearest valid value; ${AUTOMATION_OVERRIDDEN}`,
        },
      ],
    });
  });

  it.each([
    ["99999 Hz", "30000 Hz"],
    ["3 kHz", "2.50 kHz"],
    ["0.5 s", "800 ms"],
    ["-inf dB", "-60.0 dB"],
    // A digit off in the display's own last place
    ["13 Hz", "12.5 Hz"],
    ["12.6 Hz", "12.55 Hz"],
    ["13 Hz", "12 Hz"],
    ["3000.6 Hz", "3000 Hz"],
    ["-6 dB", "\u22125.0 dB"],
    ["-6 dB", "- 5.0 dB"],
    ["-6 dB", "\u20135.0 dB"],
    ["\u22126 dB", "6.0 dB"],
    ["-6", "\u22125.0 dB"],
    ["4:1", "3.00:1"],
    ["1.52 : 1", "1.50:1"],
    ["4:1", "8:1"],
  ])("says so when %s landed on %s", async (value, display) => {
    wrapperAnswers({ ...ok, display });

    expect(await setFreq(value)).toStrictEqual({
      ...HIT,
      params: [
        {
          id: "h3",
          name: "Freq",
          value: display,
          detail: "value read back as shown, not as sent",
        },
      ],
    });
  });

  it("reports the display without the spaces around it", async () => {
    wrapperAnswers({ ...ok, display: "  99999 Hz  " });

    expect(await setFreq("30000 Hz")).toStrictEqual({
      ...HIT,
      params: [
        {
          id: "h3",
          name: "Freq",
          value: "99999 Hz",
          detail: "value read back as shown, not as sent",
        },
      ],
    });
  });

  it.each([
    ["3000.4 Hz", "3000 Hz"],
    ["12.54 Hz", "12.5 Hz"],
    ["3000 Hz", "3.00 kHz"],
    ["2999.7 Hz", "3.00 kHz"],
    ["800 ms", "0.80 s"],
    ["0.5 s", "500 ms"],
    ["-6 dB", "-6.0 dB"],
    ["-6.25 dB", "-6.3 dB"],
    ["+3 dB", "3.00 dB"],
    ["-6 dB", "\u22126.0 dB"],
    ["-6.25 dB", "- 6.3 dB"],
    ["\u22126 dB", "\u20136.0 dB"],
    ["3 dB", "+ 3.0 dB"],
    ["50 %", "50.0 %"],
    ["4:1", "4.00:1"],
    ["4.00:1", "4:1"],
    ["+ 1.5 : 1", "1.50 : 1.0"],
    ["1.504:1", "1.50:1"],
    // Text, or a number that starts text
    ["Ladder", "Ladder"],
    ["24db", "24dB"],
    ["LP 24db", "LP 24dB"],
    ["1/4", "1/8"],
    ["4th", "5th"],
    // Can't be compared with what it shows
    ["3 octaves", "2 octaves"],
    ["500 ms", "20.0 Hz"],
    ["3 st", "300 ct"],
    ["-80 dB", "-inf dB"],
    ["50L", "50R"],
    ["50 %", "Off"],
    ["1:4", "1:3"],
    ["4:1", "Limit"],
  ])("reports %s on %s with no detail", async (value, display) => {
    wrapperAnswers({ ...ok, display });

    expect(await setFreq(value)).toStrictEqual({
      ...HIT,
      params: [{ id: "h3", name: "Freq", value: display }],
    });
  });
});
