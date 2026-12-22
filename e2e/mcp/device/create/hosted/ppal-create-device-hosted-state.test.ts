// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

/**
 * E2E tests for what a hosted plug-in's wrapper saves with the Set. Uses
 * Serum 2 and FabFilter Pro-Q 4, and skips each test on a machine without its
 * plug-in.
 *
 * "Keeps a write in a copy made right after the call" runs on Serum 2, which
 * shows its state on time. To run it against a plug-in whose state shows a
 * write late (SWAM Violin 3, Crystalline, Super VHS, Comeback Kid), or Atoms,
 * which drops a restore, name one in the environment:
 *   E2E_LATE_PLUGIN  the plug-in's name in Live's browser
 *   E2E_LATE_PARAM   a param of it that takes values like "25%"
 *   E2E_LATE_VALUES  two such values, comma-separated (default "25%,75%")
 *
 * Needs the wrappers installed (`npm run install:plugin-host`), the remote
 * script, and a debug build (`npm run build:debug`) for ppal-live-api and
 * ppal-plugin-host.
 *
 * Uses: e2e-test-set (adds its own MIDI tracks)
 *
 * Run with: npm run e2e:mcp -- e2e/mcp/device/create/hosted/ppal-create-device-hosted-state.test.ts
 */
import { beforeEach, describe, expect, it } from "vitest";
import { hasVst3 } from "#evals/scenarios/run-env/has-vst3.ts";
import {
  setConfig,
  setupMcpTestContext,
  sleep,
} from "../../../mcp-test-helpers";
import {
  type HostedDevice,
  hostedPluginHelpers,
  UNDO_SETTLE_MS,
} from "../../helpers/hosted-plugin-test-helpers";
import {
  REMOTE_SCRIPT_E2E,
  requireRemoteScript,
} from "../../helpers/remote-script-test-helpers";

const LATE_PLUGIN = process.env.E2E_LATE_PLUGIN;
const WRITTEN_PLUGIN = LATE_PLUGIN ?? "Serum 2";
const WRITTEN_PARAM = process.env.E2E_LATE_PARAM ?? "Main Vol";
const [FIRST_VALUE, SECOND_VALUE] = (process.env.E2E_LATE_VALUES ?? "25%,75%")
  .split(",")
  .map((value) => value.trim());

describe.skipIf(!REMOTE_SCRIPT_E2E)("hosted plug-in state", () => {
  requireRemoteScript();

  const ctx = setupMcpTestContext();

  const { call, hostOnNewTrack, readDevice, duplicateTrack, readDeviceOnCopy } =
    hostedPluginHelpers(ctx);

  beforeEach(async () => {
    await setConfig({ liveApiEnabled: true });
  });

  /**
   * Read or set the Set's tempo through ppal-live-api.
   * @param value - A tempo to set, or nothing to read it
   * @returns The tempo
   */
  async function tempo(value?: number): Promise<number> {
    const operation =
      value == null
        ? { type: "get-property", property: "tempo" }
        : { type: "set-property", property: "tempo", value };
    const { results } = await call<{ results: number[] }>("ppal-live-api", {
      path: "live_set",
      operations: [operation, { type: "get-property", property: "tempo" }],
    });

    return Number(results.at(-1));
  }

  /**
   * Make a session clip with a note and an envelope.
   * @param clip - The clip's path
   * @param length - The clip's length, like "4bar"
   * @param envelopes - The envelope line to write
   */
  async function clipWithEnvelope(
    clip: string,
    length: string,
    envelopes: string,
  ): Promise<void> {
    await call("ppal-create-clip", { path: clip, notes: "C3 1|1", length });
    await call("ppal-update-clip", { path: clip, envelopes });
  }

  /**
   * Mark the undo history with a tempo change, then play the clip.
   * @param clip - The clip's path
   * @param before - The tempo before the marker
   */
  async function markAndPlay(clip: string, before: number): Promise<void> {
    await tempo(before + 7);
    await sleep(UNDO_SETTLE_MS);
    await call("ppal-playback", { action: "play-session-clips", path: clip });
  }

  /**
   * Undo or redo once, through ppal-live-api.
   * @param method - Which one
   */
  async function history(method: "undo" | "redo"): Promise<void> {
    await call("ppal-live-api", {
      path: "live_set",
      operations: [{ type: "call", method }],
    });
  }

  const undo = (): Promise<void> => history("undo");

  /**
   * Wait for Live to close the undo step, undo once, and check that it took
   * back the tempo marker: anything else means the test added an undo step.
   * @param before - The tempo before the marker
   */
  async function expectUndoRestoresTempo(before: number): Promise<void> {
    await sleep(UNDO_SETTLE_MS);
    await undo();

    expect(await tempo()).toBe(before);
  }

  /**
   * Read one hosted param through ppal-plugin-host.
   * @param deviceId - The wrapper's device id
   * @param name - The param's exact name
   * @returns Its index and raw value
   */
  async function hostedParam(
    deviceId: string,
    name: string,
  ): Promise<{ index: number; value: number }> {
    const { params } = await call<{
      params: { index: number; value: number }[];
    }>("ppal-plugin-host", { deviceId, action: "params", names: [name] });

    return params[0]!;
  }

  /**
   * Host Serum 2 on a new track, with a session clip whose envelope ramps
   * "Env 1 Decay" over 16 s (about 0.06 a second).
   * @returns The device's path and id, and the clip's path
   */
  async function serumWithDecayRamp(): Promise<{
    path: string;
    deviceId: string;
    clip: string;
  }> {
    const { track, path } = await hostOnNewTrack("Serum 2");
    const deviceId = (await readDevice(path)).id;
    const clip = `t${track}/s0`;
    const { index } = await hostedParam(deviceId, "Env 1 Decay");

    await clipWithEnvelope(clip, "8bar", `${path}/h${index}: 1|1 0 / 9|1 1`);

    return { path, deviceId, clip };
  }

  it.skipIf(!hasVst3("Serum2.vst3"))(
    "adds no undo step when reading a hosted plug-in",
    async () => {
      const { track, path } = await hostOnNewTrack("Serum 2");
      const deviceId = (await readDevice(path)).id;
      const before = await tempo();

      // Let the load's own saves land before the marker.
      await sleep(UNDO_SETTLE_MS);

      try {
        // A tempo change is the marker: if a read added an undo step, one undo
        // would take that back instead of the tempo.
        await tempo(before + 7);
        await sleep(UNDO_SETTLE_MS);

        await readDevice(path, "Main Vol");
        await call("ppal-read-track", {
          path: `t${track}`,
          include: ["devices"],
        });

        for (const action of ["info", "params", "slots"]) {
          await call("ppal-plugin-host", { deviceId, action });
        }

        await expectUndoRestoresTempo(before);
      } finally {
        await tempo(before);
      }
    },
    60_000,
  );

  // Slots reach vst~ without the wrapper's script, which learns of their writes
  // from vst~'s echo. If it took them for window edits, it would save the state
  // and add undo steps while automation plays.
  it.skipIf(!hasVst3("Serum2.vst3"))(
    "moves a hosted param from clip automation without adding an undo step",
    async () => {
      const { track, path } = await hostOnNewTrack("Serum 2");
      const deviceId = (await readDevice(path)).id;
      const clip = `t${track}/s0`;
      const { index } = await hostedParam(deviceId, "Filter 1 Freq");
      const readFreq = async () =>
        (await hostedParam(deviceId, "Filter 1 Freq")).value;

      await clipWithEnvelope(
        clip,
        "4bar",
        `${path}/h${index}: 1|1 0 / 3|1 1 / 5|1 0`,
      );

      const before = await tempo();

      await sleep(UNDO_SETTLE_MS);

      try {
        await markAndPlay(clip, before);
        await sleep(1000);

        const first = await readFreq();

        await sleep(1000);
        expect(await readFreq()).not.toBe(first);

        await sleep(3000);
        await call("ppal-playback", { action: "stop" });
        // The wait inside also outlasts the wrapper's 2 s poll, which would save
        // a state it took for an edit.
        await expectUndoRestoresTempo(before);
      } finally {
        await call("ppal-playback", { action: "stop" });
        await tempo(before);
      }
    },
    90_000,
  );

  // The wrapper moves the slot's dial with the write, so Live overrides the
  // clip's envelope as it does a native param's, until the clip is relaunched.
  it.skipIf(!hasVst3("Serum2.vst3"))(
    "keeps a write over a playing clip's envelope until the clip is relaunched",
    async () => {
      const { path, deviceId, clip } = await serumWithDecayRamp();
      const readDecay = async () =>
        (await hostedParam(deviceId, "Env 1 Decay")).value;
      const before = await tempo();

      await sleep(UNDO_SETTLE_MS);

      try {
        await markAndPlay(clip, before);
        await sleep(1500);

        const written = await call<{
          params?: { id: string; detail?: string }[];
        }>("ppal-update-device", {
          path,
          params: [{ name: "Env 1 Decay", value: "4 s" }],
        });

        expect(written.params?.[0]?.detail).toContain("automation overridden");

        const held = await readDecay();

        await sleep(1000);
        expect(Math.abs((await readDecay()) - held)).toBeLessThan(0.001);

        await call("ppal-playback", { action: "stop-all-session-clips" });
        await call("ppal-playback", {
          action: "play-session-clips",
          path: clip,
        });
        // The relaunch waits for the next bar (about 2 s here), and the param
        // holds the written value until then.
        await expect
          .poll(async () => Math.abs((await readDecay()) - held), {
            timeout: 6000,
            interval: 250,
          })
          .toBeGreaterThan(0.001);

        const first = await readDecay();

        await sleep(1000);
        expect(Math.abs((await readDecay()) - first)).toBeGreaterThan(0.01);

        await call("ppal-playback", { action: "stop" });
        await sleep(UNDO_SETTLE_MS);

        // The write is two steps (the save, then the slot's dial); the third
        // undo takes back the tempo marker.
        await undo();
        await undo();
        expect(await tempo()).toBe(before + 7);
        await undo();
        expect(await tempo()).toBe(before);
      } finally {
        await call("ppal-playback", { action: "stop" });
        await tempo(before);
      }
    },
    120_000,
  );

  // The dial's own send changes Serum 2's state once more. A save that read
  // before it left the change to a later save, a third undo step.
  it.skipIf(!hasVst3("Serum2.vst3"))(
    "makes a write that moves a slot's dial exactly two undo steps",
    async () => {
      const { path } = await hostOnNewTrack("Serum 2");
      const deviceId = (await readDevice(path)).id;
      const before = await tempo();

      await call("ppal-plugin-host", {
        deviceId,
        action: "map",
        slot: 1,
        name: "Env 1 Decay",
      });
      await sleep(UNDO_SETTLE_MS);

      try {
        await tempo(before + 7);
        await sleep(UNDO_SETTLE_MS);

        for (const value of ["500 ms", "1.5 s", "2.5 s"]) {
          await call("ppal-update-device", {
            path,
            params: [{ name: "Env 1 Decay", value }],
          });
          // Lets Live close each write's steps (and outlasts the 2 s poll).
          await sleep(UNDO_SETTLE_MS);
        }

        for (let i = 0; i < 6; i++) {
          await undo();
        }

        expect(await tempo()).toBe(before + 7);
        await undo();
        expect(await tempo()).toBe(before);
      } finally {
        await tempo(before);
      }
    },
    120_000,
  );

  // Serum 2 ignores the restore an undo or redo makes about half the time.
  // While a slot plays, its state moves anyway, so the wrapper tells an ignored
  // restore by the params no slot wrote, and retries it. Each step is a fresh
  // chance to ignore one; 2 s outlasts the third quick retry (about 1.75 s).
  it.skipIf(!hasVst3("Serum2.vst3"))(
    "applies an undo of a hosted write while clip automation plays",
    async () => {
      const { path, clip } = await serumWithDecayRamp();
      const attack = "Env 1 Attack";
      const writeAttack = (value: string) =>
        call("ppal-update-device", { path, params: [{ name: attack, value }] });

      try {
        await writeAttack("1 s");
        await sleep(UNDO_SETTLE_MS);
        await writeAttack("2 s");
        await sleep(UNDO_SETTLE_MS);
        await call("ppal-playback", {
          action: "play-session-clips",
          path: clip,
        });
        await sleep(2500);

        for (const [method, value] of [
          ["undo", "1.00 s"],
          ["redo", "2.00 s"],
          ["undo", "1.00 s"],
        ] as const) {
          await history(method);
          await sleep(2000);

          const shown = (await readDevice(path, attack)).parameters ?? [];

          expect(shown.find(({ name }) => name === attack)?.value).toBe(value);
        }
      } finally {
        await call("ppal-playback", { action: "stop" });
      }
    },
    90_000,
  );

  // The first write to a plug-in finds out whether its state shows a write
  // late; the second goes by what it learned. A copy made right after each
  // must hold the value.
  it.skipIf(LATE_PLUGIN == null && !hasVst3("Serum2.vst3"))(
    "keeps a write in a copy made right after the call",
    async () => {
      const { track, path } = await hostOnNewTrack(WRITTEN_PLUGIN);

      for (const value of [FIRST_VALUE, SECOND_VALUE]) {
        await call("ppal-update-device", {
          path,
          params: [{ name: WRITTEN_PARAM, value }],
        });

        // The original shows it, so a copy that doesn't is the save's fault.
        const [written] =
          (await readDevice(path, WRITTEN_PARAM)).parameters ?? [];
        const [copied] =
          (await readDeviceOnCopy(track, path, WRITTEN_PARAM)).parameters ?? [];

        expect(copied?.value).toBe(written?.value);
      }
    },
    120_000,
  );

  // Right after a load, vst~ can report the file without its numeric id, so
  // "Pro-Q 4" reads like file "Pro-Q" with id 4. Live lists it by that name,
  // not by its bundle's file name.
  it.skipIf(!hasVst3("FabFilter Pro-Q 4.vst3"))(
    "keeps the name and slots of a plug-in whose file ends in a number",
    async () => {
      const { track, path } = await hostOnNewTrack("Pro-Q 4", {
        name: "My EQ",
      });
      const deviceId = (await readDevice(path)).id;

      await call("ppal-plugin-host", {
        deviceId,
        action: "map",
        slot: 2,
        index: 1,
      });

      const copy = await duplicateTrack(track);
      const copyDevice = await readDevice(`${copy}/${path.split("/").at(-1)}`);

      expect(copyDevice).toStrictEqual<HostedDevice>({
        id: expect.any(String),
        path: expect.any(String),
        type: "audio-effect: Pro-Q 4",
        hosted: true,
        format: "VST3",
        name: "My EQ",
        paramCount: expect.any(Number),
      });
      expect(
        await call("ppal-plugin-host", {
          deviceId: copyDevice.id,
          action: "slots",
        }),
      ).toStrictEqual(
        expect.objectContaining({
          slots: [
            { slot: 2, index: expect.any(Number), name: expect.any(String) },
          ],
        }),
      );
    },
  );
});
