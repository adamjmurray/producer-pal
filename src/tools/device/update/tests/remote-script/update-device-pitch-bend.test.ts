// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

// A Simpler's `pitchBendRange` and `notePitchBendRange` are `params` entries
// written through the remote script. Each entry comes back like any other
// pseudo-param: its value when it landed, `ok: false` and why when it didn't.

import { beforeEach, describe, expect, it, vi } from "vitest";
import { requestNode } from "#src/live-api-adapter/protocols/node-request-v8-protocol.ts";
import {
  beginWarningCapture,
  changedNothing,
} from "#src/shared/max/v8-warning-capture.ts";
import { clearMockRegistry } from "#src/test/mocks/mock-registry.ts";
import { remoteScriptSetup } from "#src/tools/shared/remote-script/remote-script-setup.ts";
import { REMOTE_SCRIPT_ROUTES } from "#src/tools/device/create/helpers/remote-script-contract.ts";
import { writePitchBendParams } from "#src/tools/device/update/helpers/call/simpler-pitch-bend.ts";
import { SIMPLER_SETTINGS_ROUTES } from "#src/tools/shared/remote-script/simpler-settings/simpler-settings-contract.ts";
import { namedAgain } from "#src/shared/max/named-again-wording.ts";
import {
  bend,
  remoteScriptWrites,
  simplerWritesSent,
} from "../../../tests/helpers/simpler-settings-route-fixtures.ts";
import {
  registerCreatedSimpler,
  registerPadRack,
} from "../params/pad-sample/pad-sample-fixtures.ts";
import {
  children,
  livePath,
  registerMockObject,
  registerSimplerDevice,
  updateDevice,
} from "../update-device-test-helpers.ts";
import { updateAsync } from "./helpers/update-device-async-test-helpers.ts";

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

const FIRST = String(livePath.track(0).device(0));
const SECOND = String(livePath.track(0).device(1));
const PITCH = { name: "pitchBendRange", value: "12" };
const NOTE = { name: "notePitchBendRange", value: "24" };
const HIT = { id: "simpler-1", path: "t0/d0" };
const NEEDS_IT = `needs the Producer Pal remote script, which isn't answering; ${remoteScriptSetup(true)}`;
const NO_ANSWER = "the Producer Pal remote script did not answer in time";

/** Register a second Simpler beside the first. */
function registerSecondSimpler(): void {
  registerMockObject("simpler-2", {
    path: livePath.track(0).device(1),
    type: "SimplerDevice",
    properties: { class_display_name: "Simpler", parameters: [] },
  });
}

/**
 * Answer every remote-script call the same way.
 * @param reply - What `requestNode` resolves with
 */
function remoteScriptAnswers(reply: {
  success: boolean;
  result?: unknown;
}): void {
  vi.mocked(requestNode).mockResolvedValue(
    reply as Awaited<ReturnType<typeof requestNode>>,
  );
}

describe("updateDevice pitch bend params", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    clearMockRegistry();
    registerSimplerDevice();
  });

  it("writes both through the remote script and reports what they read back", async () => {
    remoteScriptWrites(bend(12, 24));

    expect(
      await updateAsync({ id: "simpler-1", params: [PITCH, NOTE] }),
    ).toStrictEqual({
      ...HIT,
      params: [
        { name: "pitchBendRange", value: 12 },
        { name: "notePitchBendRange", value: 24 },
      ],
    });
    expect(simplerWritesSent()).toStrictEqual([
      { devicePath: FIRST, pitchBendRange: 12, notePitchBendRange: 24 },
    ]);
  });

  it("copies from another Simpler as usual, and writes the pitch bend too", async () => {
    registerSecondSimpler();
    remoteScriptWrites(bend(12, 48));

    expect(
      await updateAsync({
        id: "simpler-1",
        copyParamsFrom: "t0/d1",
        params: [PITCH],
      }),
    ).toStrictEqual({
      ...HIT,
      params: [{ name: "pitchBendRange", value: 12 }],
      copied: { params: 0 },
    });
  });

  it("sends only the setting named, whatever the case or spacing", async () => {
    remoteScriptWrites(bend(5, 0));

    await updateAsync({
      id: "simpler-1",
      params: [{ name: "  NOTEpitchBENDrange ", value: " 0 " }],
    });

    expect(simplerWritesSent()).toStrictEqual([
      { devicePath: FIRST, notePitchBendRange: 0 },
    ]);
  });

  it("writes only the last entry for a setting named twice", async () => {
    remoteScriptWrites(bend(12, 48));

    expect(
      await updateAsync({
        id: "simpler-1",
        params: [{ name: "pitchBendRange", value: "3" }, PITCH],
      }),
    ).toStrictEqual({
      ...HIT,
      params: [
        { name: "pitchBendRange", detail: namedAgain('"pitchBendRange"') },
        { name: "pitchBendRange", value: 12 },
      ],
    });
    expect(simplerWritesSent()).toHaveLength(1);
  });

  it("goes along with the rest of the update, one write per Simpler", async () => {
    registerSecondSimpler();
    remoteScriptWrites(bend(12, 48));

    expect(
      await updateAsync({
        id: "simpler-1,simpler-2",
        name: "Lead",
        params: [PITCH],
      }),
    ).toStrictEqual([
      { ...HIT, params: [{ name: "pitchBendRange", value: 12 }] },
      {
        id: "simpler-2",
        path: "t0/d1",
        params: [{ name: "pitchBendRange", value: 12 }],
      },
    ]);
    expect(simplerWritesSent().map((write) => write.devicePath)).toStrictEqual([
      FIRST,
      SECOND,
    ]);
  });

  it("refuses a value that isn't a whole number in range, and doesn't send it", async () => {
    remoteScriptWrites(bend(12, 48));

    expect(
      await updateAsync({
        id: "simpler-1",
        params: [PITCH, { name: "notePitchBendRange", value: "49" }],
      }),
    ).toStrictEqual({
      ...HIT,
      params: [
        { name: "pitchBendRange", value: 12 },
        {
          name: "notePitchBendRange",
          ok: false,
          detail: 'notePitchBendRange must be an integer 0-48 (got "49")',
        },
      ],
    });
    expect(simplerWritesSent()).toStrictEqual([
      { devicePath: FIRST, pitchBendRange: 12 },
    ]);
    await expect(
      updateAsync({
        id: "simpler-1",
        params: [{ name: "pitchBendRange", value: "1.5" }],
      }),
    ).rejects.toThrow('pitchBendRange must be an integer 0-24 (got "1.5")');
  });

  it("says where a setting landed when it reads back different", async () => {
    remoteScriptWrites(bend(11, 24));

    expect(
      await updateAsync({ id: "simpler-1", params: [PITCH, NOTE] }),
    ).toStrictEqual({
      ...HIT,
      params: [
        { name: "pitchBendRange", ok: false, detail: "landed at 11, not 12" },
        { name: "notePitchBendRange", value: 24 },
      ],
    });
  });

  it("writes them after loading a preset in the same call", async () => {
    vi.mocked(requestNode).mockImplementation(async (route) => ({
      success: true,
      result:
        route === REMOTE_SCRIPT_ROUTES.resolvePreset
          ? {
              available: true,
              item: {
                type: "instrument",
                path: "Simpler/A.adv",
                name: "A.adv",
              },
            }
          : route === SIMPLER_SETTINGS_ROUTES.write
            ? { available: true, result: bend(12, 48) }
            : { available: true, replaced: false },
    }));

    expect(
      await updateAsync({ id: "simpler-1", preset: "A", params: [PITCH] }),
    ).toStrictEqual({
      ...HIT,
      params: [{ name: "pitchBendRange", value: 12 }],
    });
    expect(
      vi.mocked(requestNode).mock.calls.map(([route]) => route),
    ).toStrictEqual([
      REMOTE_SCRIPT_ROUTES.resolvePreset,
      REMOTE_SCRIPT_ROUTES.hotswap,
      SIMPLER_SETTINGS_ROUTES.write,
    ]);
  });
});

describe("updateDevice pitch bend params without a good answer", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    clearMockRegistry();
    registerSimplerDevice();
  });

  it("refuses a lone target without the remote script, saying what it needs", async () => {
    remoteScriptAnswers({ success: true, result: { available: false } });

    await expect(
      updateAsync({ id: "simpler-1", params: [PITCH] }),
    ).rejects.toThrow(`no param landed — "pitchBendRange": ${NEEDS_IT}`);
  });

  it("sends a caller without ppal-manage to the chat UI", async () => {
    remoteScriptAnswers({ success: true, result: { available: false } });

    const refused = updateAsync(
      { id: "simpler-1", params: [PITCH] },
      { manageAvailable: false },
    );

    await expect(refused).rejects.toThrow(
      `needs the Producer Pal remote script, which isn't answering; ${remoteScriptSetup(false)}`,
    );
    await expect(refused).rejects.not.toThrow("ppal-manage");
  });

  it("says when the remote script is out of date", async () => {
    remoteScriptAnswers({
      success: true,
      result: { available: false, outdated: OUTDATED },
    });

    await expect(
      updateAsync({ id: "simpler-1", params: [PITCH] }),
    ).rejects.toThrow(`no param landed — "pitchBendRange": ${OUTDATED}`);
  });

  it("keeps the rest of the update and says so in the entry", async () => {
    remoteScriptAnswers({ success: true, result: { available: false } });

    expect(
      await updateAsync({ id: "simpler-1", name: "Lead", params: [PITCH] }),
    ).toStrictEqual({
      ...HIT,
      params: [{ name: "pitchBendRange", ok: false, detail: NEEDS_IT }],
    });
  });

  it("says why when the remote script refuses", async () => {
    remoteScriptAnswers({
      success: true,
      result: { available: true, error: "'Reverb' is not a Simpler" },
    });

    await expect(
      updateAsync({ id: "simpler-1", params: [NOTE] }),
    ).rejects.toThrow(
      `"notePitchBendRange": not set: 'Reverb' is not a Simpler`,
    );
  });

  it("names the params, not the remote script's fields, in a refusal", async () => {
    remoteScriptAnswers({
      success: true,
      result: {
        available: true,
        error: "Live refused to set pitch_bend_range and note_pitch_bend_range",
      },
    });

    const capture = beginWarningCapture();

    await expect(
      updateAsync({ id: "simpler-1", params: [PITCH, NOTE] }),
    ).rejects.toThrow(
      "not set: Live refused to set pitchBendRange and notePitchBendRange",
    );
    expect(changedNothing(capture)).toBe(true);
  });

  it("reports the one that landed when Live refused the other", async () => {
    remoteScriptWrites({
      ...bend(12, 48),
      refused: ["note_pitch_bend_range"],
    });

    const capture = beginWarningCapture();

    expect(
      await updateAsync({ id: "simpler-1", params: [PITCH, NOTE] }),
    ).toStrictEqual({
      ...HIT,
      params: [
        { name: "pitchBendRange", value: 12 },
        {
          name: "notePitchBendRange",
          ok: false,
          detail: "not set: Live refused it",
        },
      ],
    });
    expect(changedNothing(capture)).toBe(false);
  });

  it("says a value landed when only reading it back failed", async () => {
    remoteScriptWrites({ ...bend(12, 48), pitch_bend_range: null });

    const capture = beginWarningCapture();

    expect(
      await updateAsync({ id: "simpler-1", params: [PITCH] }),
    ).toStrictEqual({
      ...HIT,
      params: [
        {
          name: "pitchBendRange",
          value: null,
          detail: "set to 12, but Live couldn't read it back",
        },
      ],
    });
    expect(changedNothing(capture)).toBe(false);
  });

  it("keeps the entry and says the write may have landed when it times out", async () => {
    remoteScriptAnswers({ success: false });

    expect(
      await updateAsync({ id: "simpler-1", params: [PITCH, NOTE] }),
    ).toStrictEqual({
      ...HIT,
      detail: expect.stringContaining("already changed: pitch bend range"),
    });
  });

  it("keeps the entry when the route throws", async () => {
    vi.mocked(requestNode).mockRejectedValue(new Error("channel closed"));

    expect(
      await updateAsync({ id: "simpler-1", params: [PITCH] }),
    ).toStrictEqual({
      ...HIT,
      detail: expect.stringContaining(
        `may have changed: ${NO_ANSWER} (channel closed); read the device to check`,
      ),
    });
  });

  it("keeps the entry when the write failed after Live may have started it", async () => {
    remoteScriptAnswers({
      success: true,
      result: {
        available: true,
        error:
          "the connection to the Producer Pal remote script was lost before it answered",
        unfinished: true,
      },
    });

    expect(
      await updateAsync({ id: "simpler-1", params: [PITCH] }),
    ).toStrictEqual({
      ...HIT,
      detail: expect.stringContaining(
        "may have changed: the connection to the Producer Pal remote script was lost before it answered; read the device to check",
      ),
    });
  });

  it("doesn't ask again for the Simplers after one that got no answer", async () => {
    registerSecondSimpler();
    remoteScriptAnswers({ success: false });

    const result = (await updateAsync({
      id: "simpler-1,simpler-2",
      name: "Lead",
      params: [PITCH],
    })) as Array<{ params: unknown[] }>;

    expect(vi.mocked(requestNode)).toHaveBeenCalledTimes(1);
    expect(result[0]?.params).toStrictEqual([
      {
        name: "pitchBendRange",
        ok: false,
        detail: `may have changed: ${NO_ANSWER}; read the device to check`,
      },
    ]);
    expect(result[1]?.params).toStrictEqual([
      {
        name: "pitchBendRange",
        ok: false,
        detail:
          "not set: the remote script didn't answer an earlier Simpler's write; re-run for this target",
      },
    ]);
  });
});

describe("writePitchBendParams out of time", () => {
  it("writes nothing, and holds back the Simplers after it", async () => {
    const stall: { reason?: string } = {};
    const simpler = {
      type: "SimplerDevice",
      path: FIRST,
    } as unknown as LiveAPI;
    const entry = { name: "pitchBendRange", value: "12" };
    const settled = await writePitchBendParams(simpler, [entry], stall, {
      deadline: Date.now() - 1,
      manage: true,
      landed: vi.fn(),
    });

    expect(settled?.get(entry)).toStrictEqual([
      {
        name: "pitchBendRange",
        ok: false,
        detail: "not set: the request ran out of time; re-run for this target",
      },
    ]);
    expect(stall.reason).toBe(
      "not set: the request ran out of time; re-run for this target",
    );
    expect(requestNode).not.toHaveBeenCalled();
  });
});

describe("pitch bend params on a target that isn't a Simpler", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    clearMockRegistry();
  });

  it("isn't asked of the remote script on a device that has no such param", () => {
    registerMockObject("synth", {
      path: livePath.track(0).device(0),
      type: "WavetableDevice",
      properties: { class_display_name: "Wavetable", parameters: [] },
    });

    expect(() => updateDevice({ id: "synth", params: [PITCH] })).toThrow(
      /pitchBendRange/,
    );
    expect(requestNode).not.toHaveBeenCalled();
  });

  it("is refused on a pad, which isn't a device", () => {
    registerPadRack();

    expect(() => updateDevice({ path: "t0/d0/pC1", params: [PITCH] })).toThrow(
      /pitchBendRange/,
    );
    expect(requestNode).not.toHaveBeenCalled();
  });

  it("is refused through a rack's pad shortcut, naming where to set it", () => {
    const [chain] = registerPadRack();

    (chain as { properties: Record<string, unknown> }).properties.devices =
      children("new-simpler");
    registerCreatedSimpler();

    expect(() =>
      updateDevice({
        path: "t0/d0",
        params: [
          { name: "pC1/d0/pitchBendRange", value: "12" },
          { name: "pC1/d0/notePitchBendRange", value: "12" },
        ],
      }),
    ).toThrow(
      /no param landed — all 2: can only be set with ppal-update-device on the Simpler's own path, and needs the Producer Pal remote script$/,
    );
    expect(requestNode).not.toHaveBeenCalled();
  });
});
