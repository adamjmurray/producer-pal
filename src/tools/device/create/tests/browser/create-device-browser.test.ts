// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

// A device Live has no native device for loads from Live's browser through
// the remote script: onto a temp track, then moved to the path.

import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  changedNothing,
  capturedWarnings,
} from "#src/shared/max/v8-warning-capture.ts";
import { provedUnchangedRequest } from "#src/tools/shared/write-pipeline/tests/helpers/proved-unchanged-request.ts";
import { requestNode } from "#src/live-api-adapter/protocols/node-request-v8-protocol.ts";
import { livePath } from "#src/shared/live-api-path-builders.ts";
import {
  type BrowserItemLoad,
  type BrowserItemResolution,
  REMOTE_SCRIPT_EXPIRY_MARGIN_MS,
  REMOTE_SCRIPT_REQUEST_TIMEOUT_MS,
  REMOTE_SCRIPT_ROUTES,
} from "#src/tools/device/create/helpers/remote-script-contract.ts";
import { children } from "#src/test/mocks/mock-live-api.ts";
import {
  type RegisteredMockObject,
  lookupMockObject,
  mockNonExistentObjects,
  registerMockObject,
} from "#src/test/mocks/mock-registry.ts";
import { VALID_DEVICES } from "#src/tools/constants.ts";
import { remoteScriptSetup } from "#src/tools/shared/remote-script/remote-script-setup.ts";
import { createDevice } from "../../create-device.ts";
import {
  registerTargetTrack,
  registerTempTrack,
  TEMP_TRACK,
} from "./temp-track-test-helpers.ts";

/** What the remote script is told to say when it is too old. */
const OUTDATED =
  "the Producer Pal remote script is out of date (running 2.4.0, needs 2.5.0 or later)";

vi.mock(
  import("#src/live-api-adapter/protocols/node-request-v8-protocol.ts"),
  () => ({
    requestNode: vi.fn(),
    handleNodeResponse: vi.fn(),
  }),
);

const ITEM = {
  type: "plugin",
  path: "VST3/FabFilter/Pro-Q 4",
  name: "Pro-Q 4",
};

let liveSet: RegisteredMockObject;
let track: RegisteredMockObject;
let tempTrack: RegisteredMockObject;
let songView: RegisteredMockObject;
let loads = 0;

interface RemoteScriptAnswers {
  resolution?: BrowserItemResolution;
  /** The load route's whole response */
  load?: { success: boolean; result?: BrowserItemLoad; error?: string };
  /** Whether the loaded device shows up on the temp track */
  arrives?: boolean;
  /** Whether the device that arrives reads as an instrument */
  instrument?: boolean;
  /** Runs as the load answers, for state that changes mid-request */
  afterLoad?: () => void;
}

/**
 * Answer the remote script's routes, landing each load on the temp track as a
 * new device.
 * @param answers - What each route answers
 */
function answerRemoteScript({
  resolution = { available: true, item: ITEM },
  load = { success: true, result: { available: true } },
  arrives = true,
  instrument = false,
  afterLoad,
}: RemoteScriptAnswers = {}): void {
  vi.mocked(requestNode).mockImplementation(async (route) => {
    if (route === REMOTE_SCRIPT_ROUTES.resolve) {
      return { success: true, result: resolution };
    }

    if (arrives) {
      const devices = tempTrack.properties.devices as unknown[];
      const id = `loaded-${++loads}`;

      registerMockObject(id, {
        path: TEMP_TRACK.device(devices.length / 2),
        ...(instrument
          ? { properties: { type: 1, can_have_chains: 0 } }
          : undefined),
      });
      tempTrack.properties.devices = [...devices, "id", id];
    }

    afterLoad?.();

    return load;
  });
}

/**
 * Assert the temp track was deleted and the selection put back.
 * @param times - How many temp tracks the call made
 */
function expectCleanedUp(times = 1): void {
  expect(liveSet.methods.delete_track).toHaveBeenCalledTimes(times);
  expect(liveSet.methods.delete_track).toHaveBeenCalledWith(1);
  expect(songView.set).toHaveBeenCalledWith(
    "selected_track",
    "id selected-track",
  );
}

describe("createDevice — a plug-in or Max for Live device", () => {
  beforeEach(() => {
    loads = 0;
    ({ liveSet, track } = registerTargetTrack());
    ({ tempTrack, songView } = registerTempTrack(liveSet));
    answerRemoteScript();
  });

  it("loads it onto a temp track and moves it to the path", async () => {
    expect(
      await createDevice({ device: "Pro-Q 4", path: "t0/d+" }),
    ).toStrictEqual({ id: "loaded-1", path: "t0/d1" });

    expect(requestNode).toHaveBeenCalledWith(
      REMOTE_SCRIPT_ROUTES.resolve,
      {
        name: "Pro-Q 4",
        expiresInMs:
          REMOTE_SCRIPT_REQUEST_TIMEOUT_MS - REMOTE_SCRIPT_EXPIRY_MARGIN_MS,
      },
      REMOTE_SCRIPT_REQUEST_TIMEOUT_MS,
    );
    expect(requestNode).toHaveBeenCalledWith(
      REMOTE_SCRIPT_ROUTES.load,
      {
        type: "plugin",
        path: "VST3/FabFilter/Pro-Q 4",
        trackIndex: 1,
        trackName: expect.stringMatching(/^Producer Pal temp \w+$/),
        expiresInMs:
          REMOTE_SCRIPT_REQUEST_TIMEOUT_MS - REMOTE_SCRIPT_EXPIRY_MARGIN_MS,
      },
      REMOTE_SCRIPT_REQUEST_TIMEOUT_MS,
    );
    expect(liveSet.call).toHaveBeenCalledWith("create_midi_track", -1);
    expect(track.properties.devices).toStrictEqual(
      children("existing", "loaded-1"),
    );
    expectCleanedUp();
  });

  it("names the temp track uniquely, so the remote script finds it by name", async () => {
    await createDevice({ device: "Pro-Q 4", path: "t0/d+" });
    await createDevice({ device: "Pro-Q 4", path: "t0/d+" });

    const sent = vi
      .mocked(requestNode)
      .mock.calls.filter(([route]) => route === REMOTE_SCRIPT_ROUTES.load)
      .map(([, args]) => (args as { trackName: string }).trackName);

    expect(tempTrack.set.mock.calls).toStrictEqual(
      sent.map((name) => ["name", name]),
    );
    expect(new Set(sent).size).toBe(2);
  });

  it("inserts at the position the path names", async () => {
    expect(
      await createDevice({ device: "Pro-Q 4", path: "t0/d0" }),
    ).toStrictEqual({ id: "loaded-1", path: "t0/d0" });
    expect(liveSet.call).toHaveBeenCalledWith(
      "move_device",
      "id loaded-1",
      "id track-0",
      0,
    );
  });

  it("refuses past the end of the chain before loading anything", async () => {
    await expect(
      createDevice({ device: "Pro-Q 4", path: "t0/d5" }),
    ).rejects.toThrow(
      '"t0/d5" is past the end of a container holding 1 device',
    );
    expect(capturedWarnings()).toStrictEqual([]);
    expect(requestNode).not.toHaveBeenCalledWith(
      REMOTE_SCRIPT_ROUTES.load,
      expect.anything(),
      expect.anything(),
    );
  });

  it("finds the loaded device among ones a default track preset put there", async () => {
    tempTrack.properties.devices = children("preset");
    registerMockObject("preset", { path: TEMP_TRACK.device(0) });

    expect(
      await createDevice({ device: "Pro-Q 4", path: "t0/d+" }),
    ).toStrictEqual({ id: "loaded-1", path: "t0/d1" });
  });

  it("names the device and applies params", async () => {
    const result = (await createDevice({
      device: "Pro-Q 4",
      path: "t0/d+",
      name: "Main EQ",
      params: [{ name: "Nope", value: "1" }],
    })) as { params?: unknown[] };

    expect(lookupMockObject("loaded-1")?.set).toHaveBeenCalledWith(
      "name",
      "Main EQ",
    );
    expect(result.params).toHaveLength(1);
  });

  it("creates one per path, keeping a failed path's slot", async () => {
    mockNonExistentObjects();

    expect(
      await createDevice({ device: "Pro-Q 4", path: "t0/d+,t9/d+" }),
    ).toStrictEqual([
      { id: "loaded-1", path: "t0/d1" },
      {
        path: "t9/d+",
        ok: false,
        detail: 'container at path "t9/d+" does not exist',
      },
    ]);
    expect(capturedWarnings()).toStrictEqual([]);
    // The bad path fails before it makes a temp track.
    expectCleanedUp(1);
  });

  // A device list can hold both kinds, and only the browser one needs a temp
  // track.
  it("loads one path's device and inserts the next one natively", async () => {
    track.methods.insert_device = () => ["id", "native-1"];
    registerMockObject("native-1", { path: livePath.track(0).device(2) });

    expect(
      await createDevice({ device: "Pro-Q 4,Reverb", path: "t0/d+,t0/d+" }),
    ).toStrictEqual([
      { id: "loaded-1", path: "t0/d1" },
      { id: "native-1", path: "t0/d2" },
    ]);
    expect(track.call).toHaveBeenCalledWith("insert_device", "Reverb");
    expectCleanedUp(1);
  });

  it("says the remote script is out of date when it is too old", async () => {
    answerRemoteScript({
      resolution: { available: false, outdated: OUTDATED },
    });

    await expect(
      createDevice({ device: "Pro-Q 4", path: "t0" }),
    ).rejects.toThrow(`can't load: ${OUTDATED}`);
  });

  it("answers the native invalid device error when the remote script isn't running", async () => {
    answerRemoteScript({ resolution: { available: false } });

    // And says how to get plug-ins and Max for Live devices.
    await expect(
      createDevice({ device: "Pro-Q 4", path: "t0" }),
    ).rejects.toThrow(
      `invalid device "Pro-Q 4". Valid devices - Instruments: ${VALID_DEVICES.instruments.join(", ")} | MIDI Effects: ${VALID_DEVICES.midiEffects.join(", ")} | Audio Effects: ${VALID_DEVICES.audioEffects.join(", ")}. A plug-in or Max for Live device loads only with the Producer Pal remote script, which isn't answering; ${remoteScriptSetup(true)}`,
    );
    // Ahead of the path check, as it always was.
    await expect(createDevice({ device: "Pro-Q 4" })).rejects.toThrow(
      /^invalid device "Pro-Q 4"\. Valid devices - /,
    );
    expect(liveSet.call).not.toHaveBeenCalled();
  });

  it("passes a lookup's error through, touching nothing", async () => {
    const error = 'deviceName "Pro" matches 2 devices; pass one of these';

    answerRemoteScript({ resolution: { available: true, error } });

    await expect(createDevice({ device: "Pro", path: "t0" })).rejects.toThrow(
      error,
    );
    expect(liveSet.call).not.toHaveBeenCalled();
  });

  it("says the lookup ran out of time, and what to do", async () => {
    answerRemoteScript({
      resolution: {
        available: true,
        error: "Live's browser did not answer within 8.5s",
        outOfTime: true,
      },
    });

    await expect(
      createDevice({ device: "Pro-Q 4", path: "t0" }),
    ).rejects.toThrow(
      `could not look up "Pro-Q 4" in Live's browser: the request ran out of ` +
        `time searching Live's browser; nothing was created, re-run it. If it ` +
        `keeps happening, ask the user to raise the Timeout setting`,
    );
    expect(liveSet.call).not.toHaveBeenCalled();
  });

  it("says when the lookup got no answer", async () => {
    vi.mocked(requestNode).mockResolvedValue({
      success: false,
      error: "timed out",
    });

    await expect(
      createDevice({ device: "Pro-Q 4", path: "t0" }),
    ).rejects.toThrow(
      `could not look up "Pro-Q 4" in Live's browser: timed out`,
    );
  });

  it("says so when the lookup fails without saying why", async () => {
    vi.mocked(requestNode).mockResolvedValue({ success: false });

    await expect(
      createDevice({ device: "Pro-Q 4", path: "t0" }),
    ).rejects.toThrow(
      `could not look up "Pro-Q 4" in Live's browser: no answer`,
    );
  });

  it("refuses when Live makes no track to load onto", async () => {
    liveSet.methods.create_midi_track = () => ["id", "0"];

    await expect(
      createDevice({ device: "Pro-Q 4", path: "t0" }),
    ).rejects.toThrow(`could not load "Pro-Q 4": Live made no track`);
    expect(requestNode).toHaveBeenCalledTimes(1);
  });

  describe("refuses to load a second Producer Pal", () => {
    const REFUSAL =
      "cannot create the Producer Pal device: it is already running in this " +
      "Set, and a second copy would break the connection this tool runs on";

    it.each([
      ["by name", "Producer_Pal", "Max Audio Effect/Producer_Pal"],
      ["by a name still carrying .amxd", "producer_pal.amxd", "User Library"],
      ["by the file it sits at", "My Pal", "User Library/Producer_Pal.amxd"],
    ])("%s", async (_case, name, path) => {
      answerRemoteScript({
        resolution: {
          available: true,
          item: { type: "mfl-device", path, name },
        },
      });

      await expect(
        createDevice({ device: name, path: "t0/d+" }),
      ).rejects.toThrow(REFUSAL);
      expect(liveSet.call).not.toHaveBeenCalled();
    });

    it("still loads another Max for Live device", async () => {
      answerRemoteScript({
        resolution: {
          available: true,
          item: {
            type: "mfl-device",
            path: "Max Audio Effect/LFO.amxd",
            name: "LFO",
          },
        },
      });

      expect(
        await createDevice({ device: "LFO", path: "t0/d+" }),
      ).toStrictEqual({ id: "loaded-1", path: "t0/d1" });
    });
  });

  describe("always deletes the temp track", () => {
    it("when the load fails", async () => {
      answerRemoteScript({
        load: {
          success: true,
          result: { available: true, error: "no 'Pro-Q 4' in VST3" },
        },
        arrives: false,
      });

      await expect(
        createDevice({ device: "Pro-Q 4", path: "t0" }),
      ).rejects.toThrow(`could not load "Pro-Q 4": no 'Pro-Q 4' in VST3`);
      expectCleanedUp();
    });

    it("when the remote script stops answering", async () => {
      answerRemoteScript({
        load: { success: true, result: { available: false } },
        arrives: false,
      });

      await expect(
        createDevice({ device: "Pro-Q 4", path: "t0" }),
      ).rejects.toThrow(
        `could not load "Pro-Q 4": Live's browser stopped answering`,
      );
      expectCleanedUp();
    });

    it("when the load returns nothing", async () => {
      answerRemoteScript({ load: { success: true }, arrives: false });

      await expect(
        createDevice({ device: "Pro-Q 4", path: "t0" }),
      ).rejects.toThrow(
        `could not load "Pro-Q 4": the remote script returned nothing`,
      );
      expectCleanedUp();
    });

    it.each([
      ["saying why", { error: "timed out" }, "timed out"],
      ["not saying why", {}, "no answer"],
    ])("when the load gets no answer, %s", async (_label, why, said) => {
      answerRemoteScript({ load: { success: false, ...why }, arrives: false });

      await expect(
        createDevice({ device: "Pro-Q 4", path: "t0" }),
      ).rejects.toThrow(`could not load "Pro-Q 4": ${said}`);
      expectCleanedUp();
    });

    it("saying Live may have loaded it when the load timed out mid-run", async () => {
      const capture = provedUnchangedRequest();

      answerRemoteScript({
        load: {
          success: true,
          result: {
            available: true,
            error: "Live started the request but didn't finish it within 30.0s",
            unfinished: true,
          },
        },
        arrives: false,
      });

      await expect(
        createDevice({ device: "Pro-Q 4", path: "t0" }),
      ).rejects.toThrow(
        /^could not load "Pro-Q 4": Live started the request but didn't finish it within 30\.0s; Live may still have loaded it, but onto the temp track, which is removed; nothing was added at this path, re-run for it$/,
      );
      expectCleanedUp();
      expect(changedNothing(capture)).toBe(false);
    });

    it("keeping a skipped load's own message, which says nothing changed", async () => {
      const capture = provedUnchangedRequest();

      answerRemoteScript({
        load: {
          success: true,
          result: {
            available: true,
            error: "the request expired before Live ran it; nothing changed",
          },
        },
        arrives: false,
      });

      await expect(
        createDevice({ device: "Pro-Q 4", path: "t0" }),
      ).rejects.toThrow(
        /^could not load "Pro-Q 4": the request expired before Live ran it; nothing changed$/,
      );
      expectCleanedUp();
      expect(changedNothing(capture)).toBe(true);
    });

    it("when the device never arrives", async () => {
      answerRemoteScript({ arrives: false });

      await expect(
        createDevice({ device: "Pro-Q 4", path: "t0" }),
      ).rejects.toThrow(`could not load "Pro-Q 4": it never arrived`);
      expectCleanedUp();
    });

    it("when Live drops the move", async () => {
      liveSet.methods.move_device = () => null;

      await expect(
        createDevice({ device: "Pro-Q 4", path: "t0/d+" }),
      ).rejects.toThrow(`could not insert "Pro-Q 4" at end in path "t0/d+"`);
      expectCleanedUp();
    });

    it("naming the chain a c+ made when Live drops the move", async () => {
      liveSet.methods.move_device = () => null;
      registerMockObject("rack", {
        path: livePath.track(0).device(0),
        type: "RackDevice",
        properties: { can_have_chains: 1, can_have_drum_pads: 0, chains: [] },
        methods: { insert_chain: () => ["id", "chain-0"] },
      });
      registerMockObject("chain-0", {
        path: livePath.track(0).device(0).chain(0),
        type: "Chain",
        properties: { devices: [] },
      });

      await expect(
        createDevice({ device: "Pro-Q 4", path: "t0/d0/c+" }),
      ).rejects.toThrow(
        `could not insert "Pro-Q 4" at end in path "t0/d0/c+"; left an empty chain: c0`,
      );
      expectCleanedUp();
    });

    it("naming why Live dropped it, when the move says", async () => {
      // A second instrument on one track: the refusal carries a reason, and
      // the caller gets it rather than a bare "could not insert".
      liveSet.methods.move_device = () => null;
      registerMockObject("existing", {
        path: livePath.track(0).device(0),
        properties: { type: 1, can_have_chains: 0 },
      });
      answerRemoteScript({ instrument: true });

      await expect(
        createDevice({ device: "Pro-Q 4", path: "t0/d+" }),
      ).rejects.toThrow(
        `could not insert "Pro-Q 4" at end in path "t0/d+": the destination ` +
          `already has an instrument, and only one is allowed`,
      );
      expectCleanedUp();
    });
  });

  // V8 must answer before Node's tool timeout, or V8 goes on creating devices
  // after Node has told the caller the call timed out.
  describe("stays inside the request deadline", () => {
    const START = 1_000_000;
    let now = START;

    beforeEach(() => {
      now = START;
      vi.spyOn(Date, "now").mockImplementation(() => now);
    });

    it("waits only as long as the time left", async () => {
      await createDevice(
        { device: "Pro-Q 4", path: "t0/d+" },
        { deadline: START + 10_000 },
      );

      expect(requestNode).toHaveBeenCalledWith(
        REMOTE_SCRIPT_ROUTES.resolve,
        { name: "Pro-Q 4", expiresInMs: 8000 },
        10_000,
      );
      // Less the time the arrival poll can take. The load expires sooner, so
      // Live never runs one V8 stopped waiting for.
      expect(requestNode).toHaveBeenCalledWith(
        REMOTE_SCRIPT_ROUTES.load,
        expect.objectContaining({ expiresInMs: 6000 }),
        8000,
      );
    });

    it("waits its usual time when there's plenty left", async () => {
      await createDevice(
        { device: "Pro-Q 4", path: "t0/d+" },
        { deadline: START + 10 * REMOTE_SCRIPT_REQUEST_TIMEOUT_MS },
      );

      expect(requestNode).toHaveBeenLastCalledWith(
        REMOTE_SCRIPT_ROUTES.load,
        expect.anything(),
        REMOTE_SCRIPT_REQUEST_TIMEOUT_MS,
      );
    });

    it("says the lookup ran out of time when V8 stopped waiting for it", async () => {
      vi.mocked(requestNode).mockImplementation(() => {
        now = START + 10_000;

        return Promise.resolve({ success: false, error: "timed out" });
      });

      await expect(
        createDevice(
          { device: "Pro-Q 4", path: "t0" },
          { deadline: START + 10_000 },
        ),
      ).rejects.toThrow(
        `could not look up "Pro-Q 4" in Live's browser: the request ran out ` +
          `of time searching Live's browser; nothing was created, re-run it`,
      );
      expect(liveSet.call).not.toHaveBeenCalled();
    });

    it("starts no load with less time than a load needs", async () => {
      // 3999ms for the load after the arrival poll's 2s: under the 4s minimum.
      await expect(
        createDevice(
          { device: "Pro-Q 4", path: "t0" },
          { deadline: START + 5999 },
        ),
      ).rejects.toThrow(
        'could not load "Pro-Q 4": the request ran out of time',
      );
      expect(liveSet.call).not.toHaveBeenCalled();
      expect(requestNode).toHaveBeenCalledTimes(1);
    });

    it("starts no load when making the temp track used up the time", async () => {
      // 10s left at the start, but the track takes 7s: 3s is under what a load
      // needs once the arrival poll's 2s is kept back.
      liveSet.methods.create_midi_track = () => {
        now = START + 7000;

        return ["id", "temp-track"];
      };

      await expect(
        createDevice(
          { device: "Pro-Q 4", path: "t0" },
          { deadline: START + 10_000 },
        ),
      ).rejects.toThrow(
        'could not load "Pro-Q 4": the request ran out of time; re-run for this path',
      );
      expect(requestNode).not.toHaveBeenCalledWith(
        REMOTE_SCRIPT_ROUTES.load,
        expect.anything(),
        expect.anything(),
      );
      expectCleanedUp();
    });

    it("starts a load with just the time a load needs", async () => {
      expect(
        await createDevice(
          { device: "Pro-Q 4", path: "t0" },
          { deadline: START + 6000 },
        ),
      ).toStrictEqual({ id: "loaded-1", path: "t0/d1" });
    });

    it("looks nothing up once time is up", async () => {
      await expect(
        createDevice({ device: "Pro-Q 4", path: "t0" }, { deadline: START }),
      ).rejects.toThrow(
        `could not look up "Pro-Q 4" in Live's browser: the request ran out ` +
          `of time; nothing was created`,
      );
      expect(requestNode).not.toHaveBeenCalled();
      expect(liveSet.call).not.toHaveBeenCalled();
    });

    it("starts no load it can't wait out, keeping the loads that landed", async () => {
      // The first load uses up the time.
      answerRemoteScript({ afterLoad: () => (now = START + 9000) });

      expect(
        await createDevice(
          { device: "Pro-Q 4", path: "t0/d+,t0/d+" },
          { timeoutMs: 14_000, deadline: START + 10_000 },
        ),
      ).toStrictEqual([
        { id: "loaded-1", path: "t0/d1" },
        {
          path: "t0/d+",
          ok: false,
          detail:
            'could not load "Pro-Q 4": the request ran out of time; re-run ' +
            "for this path",
        },
      ]);
      expect(
        vi
          .mocked(liveSet.call)
          .mock.calls.filter(([method]) => method === "create_midi_track"),
      ).toHaveLength(1);
      expectCleanedUp(1);
    });

    it("says to raise a Timeout setting too short for any load", async () => {
      await expect(
        createDevice(
          { device: "Pro-Q 4", path: "t0" },
          { timeoutMs: 4000, deadline: START + 2000 },
        ),
      ).rejects.toThrow(
        `could not load "Pro-Q 4": the Timeout setting (4s) is too short to ` +
          `load it; ask the user to raise it`,
      );
      expect(liveSet.call).not.toHaveBeenCalled();
    });

    // The temp track is deleted, and a load that runs later can't find it by
    // name, so nothing reaches the path.
    it("says to re-run a load it stopped waiting for", async () => {
      const capture = provedUnchangedRequest();

      answerRemoteScript({
        load: { success: false, error: "timed out after 8000ms" },
        arrives: false,
        afterLoad: () => (now = START + 8000),
      });

      await expect(
        createDevice(
          { device: "Pro-Q 4", path: "t0" },
          { deadline: START + 10_000 },
        ),
      ).rejects.toThrow(
        /^could not load "Pro-Q 4": timed out after 8000ms; Live may still have loaded it, but onto the temp track, which is removed; nothing was added at this path, re-run for it$/,
      );
      expectCleanedUp();
      expect(changedNothing(capture)).toBe(false);
    });

    it("keeps a failure's own message when it didn't stop waiting", async () => {
      answerRemoteScript({
        load: { success: false, error: "trackName must be a string" },
        arrives: false,
      });

      await expect(
        createDevice(
          { device: "Pro-Q 4", path: "t0" },
          { deadline: START + 10_000 },
        ),
      ).rejects.toThrow(
        /^could not load "Pro-Q 4": trackName must be a string$/,
      );
      expectCleanedUp();
    });
  });

  describe("cleans up what it can", () => {
    it("leaves the selection alone when Live named no selected track", async () => {
      mockNonExistentObjects();
      // No object at the view path, so Live's "nothing is selected" id.
      registerMockObject("0", { path: livePath.view.selectedTrack });

      await createDevice({ device: "Pro-Q 4", path: "t0/d+" });

      expect(liveSet.methods.delete_track).toHaveBeenCalledWith(1);
      expect(songView.set).not.toHaveBeenCalledWith(
        "selected_track",
        expect.anything(),
      );
    });

    it("deletes no track when the temp track is already gone", async () => {
      // The index is read at cleanup time, not at creation: another request
      // may have removed the track while this one waited on the browser.
      const dropTempTrack = () => {
        tempTrack.path = "";
      };

      answerRemoteScript({ afterLoad: dropTempTrack });

      await createDevice({ device: "Pro-Q 4", path: "t0/d+" });

      expect(liveSet.methods.delete_track).not.toHaveBeenCalled();
      expect(songView.set).toHaveBeenCalledWith(
        "selected_track",
        "id selected-track",
      );
    });
  });
});
