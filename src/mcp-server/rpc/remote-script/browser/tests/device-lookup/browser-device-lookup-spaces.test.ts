// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

// A device name typed with a space Live's name doesn't have, or without one it
// does: the one device it can mean is loaded, and a name as spelled wins.

import { afterEach, describe, expect, it } from "vitest";
import { lookUpBrowserDevice } from "../../browser-device-lookup.ts";
import { RemoteScriptTimeout } from "../../../remote-script-errors.ts";
import {
  type FakeRemoteScript,
  queriesAsked,
  startFakeRemoteScript,
} from "../../../tests/remote-script-test-helpers.ts";

let fake: FakeRemoteScript | undefined;

afterEach(async () => {
  await fake?.close();
  fake = undefined;
});

/**
 * Look a name up in a stand-in browser whose /list filters by `q` as the
 * remote script does: a plain substring, spaces and all.
 * @param browser - Item paths per remote script `type`
 * @param deviceName - The name to look up
 * @param unfilteredStatus - The status to fail a listing with no `q` with
 * @returns The resolution
 */
async function lookUpIn(
  browser: Partial<Record<string, string[]>>,
  deviceName: string,
  unfilteredStatus?: number,
): Promise<Awaited<ReturnType<typeof lookUpBrowserDevice>>> {
  fake = await startFakeRemoteScript(({ query }) => {
    if (unfilteredStatus != null && query.q == null) {
      return { status: unfilteredStatus, body: { error: "boom" } };
    }

    const q = (query.q ?? "").toLowerCase();
    const items = (browser[query.type ?? ""] ?? [])
      .map((path) => ({ name: path.split("/").at(-1) ?? "", path }))
      .filter((item) => item.name.toLowerCase().includes(q));

    return { body: { items } };
  });

  return await lookUpBrowserDevice(deviceName, Date.now() + 60_000);
}

const SUPERMASSIVE = {
  plugin: [
    "AUv2/Valhalla DSP/ValhallaSupermassive",
    "VST/ValhallaSupermassive",
    "VST3/Valhalla DSP/ValhallaSupermassive",
  ],
};

/**
 * @param name - A plug-in's name
 * @param vendor - Its vendor folder
 * @returns The resolution that loads its VST3
 */
function vst3(name: string, vendor: string): object {
  return {
    available: true,
    item: {
      type: "plugin",
      path: `VST3/${vendor}/${name}`,
      name,
      format: "VST3",
      vendor,
    },
  };
}

describe("lookUpBrowserDevice with a name that differs by spaces", () => {
  it("finds a plug-in typed with a space it doesn't have, in its best format", async () => {
    expect(await lookUpIn(SUPERMASSIVE, "Valhalla Supermassive")).toStrictEqual(
      {
        available: true,
        item: {
          type: "plugin",
          path: "VST3/Valhalla DSP/ValhallaSupermassive",
          name: "ValhallaSupermassive",
          format: "VST3",
          vendor: "Valhalla DSP",
        },
      },
    );
  });

  it("finds a native device typed without a space it has", async () => {
    expect(
      await lookUpIn({ instrument: ["Drum Rack"] }, "DrumRack"),
    ).toStrictEqual({
      available: true,
      item: { type: "instrument", path: "Drum Rack", name: "Drum Rack" },
    });
  });

  it("lists the sections whole only after the name's own search finds nothing", async () => {
    await lookUpIn({ "audio-effect": ["Reverb"] }, "Reverb");

    expect(queriesAsked(fake).every((query) => query.q === "reverb")).toBe(
      true,
    );

    await fake?.close();
    await lookUpIn(SUPERMASSIVE, "Valhalla Supermassive");

    expect(queriesAsked(fake).filter((query) => query.q == null)).toHaveLength(
      5,
    );
  });

  it("loads the name as spelled when two differ only by spaces", async () => {
    const browser = { plugin: ["VST3/Acme/Pro Q", "VST3/Beta/ProQ"] };

    expect(await lookUpIn(browser, "pro q")).toStrictEqual(
      vst3("Pro Q", "Acme"),
    );
    await fake?.close();
    expect(await lookUpIn(browser, "ProQ")).toStrictEqual(vst3("ProQ", "Beta"));
  });

  it("prefers a name containing the spelling to one that only matches without spaces", async () => {
    const browser = { plugin: ["VST3/Acme/Pro Q 4", "VST3/Beta/ProQ"] };

    expect(await lookUpIn(browser, "Pro Q")).toStrictEqual(
      vst3("Pro Q 4", "Acme"),
    );
  });

  it("refuses a spelling two names both match without spaces, listing each", async () => {
    const browser = { plugin: ["VST3/Acme/Pro Q", "VST3/Beta/ProQ"] };

    expect(await lookUpIn(browser, "P roQ")).toStrictEqual({
      available: true,
      error:
        'deviceName "P roQ" matches 2 devices; pass one of these as deviceName: "Plug-Ins/VST3/Acme/Pro Q", "Plug-Ins/VST3/Beta/ProQ"',
      candidates: [
        {
          type: "plugin",
          path: "VST3/Acme/Pro Q",
          name: "Pro Q",
          format: "VST3",
          vendor: "Acme",
        },
        {
          type: "plugin",
          path: "VST3/Beta/ProQ",
          name: "ProQ",
          format: "VST3",
          vendor: "Beta",
        },
      ],
    });
  });

  it("does not match a name that only contains the spelling without spaces", async () => {
    expect(await lookUpIn(SUPERMASSIVE, "Valhalla Super")).toStrictEqual(
      expect.objectContaining({ notFound: true }),
    );
  });

  it("leaves the not-found when the whole listing fails", async () => {
    expect(
      await lookUpIn(SUPERMASSIVE, "Valhalla Supermassive", 500),
    ).toStrictEqual({
      available: true,
      error:
        'invalid device "Valhalla Supermassive": no native device, plug-in, or Max for Live device has that name',
      notFound: true,
    });
  });

  it("times out, not 'nothing has that name', when the whole listing runs out of time", async () => {
    await expect(
      lookUpIn(SUPERMASSIVE, "Valhalla Supermassive", 504),
    ).rejects.toBeInstanceOf(RemoteScriptTimeout);
  });

  it("lists plug-ins without their presets", async () => {
    await lookUpIn(SUPERMASSIVE, "Valhalla Supermassive");

    expect(
      queriesAsked(fake).filter((query) => query.plugins_only === "true"),
    ).toStrictEqual([{ type: "plugin", plugins_only: "true" }]);
  });
});
