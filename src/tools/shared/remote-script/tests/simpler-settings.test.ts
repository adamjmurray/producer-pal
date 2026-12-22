// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { beforeEach, describe, expect, it, vi } from "vitest";
import { requestNode } from "#src/live-api-adapter/protocols/node-request-v8-protocol.ts";
import { isStalled } from "#src/tools/shared/remote-script/device-batch-route.ts";
import {
  lookUpSimplerSettings,
  writeSimplerSettings,
} from "#src/tools/shared/remote-script/simpler-settings/simpler-settings.ts";
import { REMOTE_SCRIPT_REQUEST_TIMEOUT_MS } from "#src/tools/device/create/helpers/remote-script-contract.ts";
import { REMOTE_SCRIPT_UNANSWERED } from "#src/tools/shared/remote-script/remote-script-route-contract.ts";
import { remoteScriptExpiry } from "#src/tools/shared/remote-script/remote-script-wait.ts";
import { REQUEST_OUT_OF_TIME } from "#src/tools/shared/validation/lists/named-targets.ts";
import { MAX_SIMPLERS_PER_CALL } from "#src/tools/shared/remote-script/simpler-settings/simpler-settings-contract.ts";

vi.mock(
  import("#src/live-api-adapter/protocols/node-request-v8-protocol.ts"),
  () => ({
    requestNode: vi.fn(),
    handleNodeResponse: vi.fn(),
  }),
);

/**
 * Simplers that only have a path.
 * @param count - How many
 * @returns The Simplers
 */
function simplers(count: number): LiveAPI[] {
  return Array.from({ length: count }, (_, i) => ({
    path: `live_set tracks 0 devices ${String(i)}`,
  })) as unknown as LiveAPI[];
}

describe("isStalled", () => {
  it.each([
    [{ unreadable: REQUEST_OUT_OF_TIME }, true],
    [{ unreadable: REMOTE_SCRIPT_UNANSWERED }, true],
    [{ unreadable: "'Reverb' is not a Simpler" }, false],
    [{ pitchBendRange: 2 }, false],
  ])("%j: %s", (answer, stalled) => {
    expect(isStalled(answer)).toBe(stalled);
  });
});

/**
 * Answer the first call with no Simplers read, then every later call with this.
 * @param later - What the remote script says from the second call on
 */
function answerFirstChunkThen(later: Record<string, unknown>): void {
  let calls = 0;

  vi.mocked(requestNode).mockImplementation(() => {
    calls += 1;

    return Promise.resolve({
      success: true,
      result:
        calls === 1 ? { available: true, result: { simplers: [] } } : later,
    });
  });
}

describe("lookUpSimplerSettings", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("asks in chunks at the remote script's cap", async () => {
    vi.mocked(requestNode).mockResolvedValue({
      success: true,
      result: { available: true, result: { simplers: [] } },
    });

    const answers = await lookUpSimplerSettings(
      simplers(MAX_SIMPLERS_PER_CALL + 1),
      null,
    );

    expect(requestNode).toHaveBeenCalledTimes(2);
    expect(answers).toHaveLength(MAX_SIMPLERS_PER_CALL + 1);
  });

  it("says so for a Simpler the remote script gave no answer for", async () => {
    vi.mocked(requestNode).mockResolvedValue({
      success: true,
      result: { available: true, result: { simplers: [] } },
    });

    expect(await lookUpSimplerSettings(simplers(2), null)).toStrictEqual([
      { unreadable: "the remote script gave no answer for it" },
      { unreadable: "the remote script gave no answer for it" },
    ]);
  });

  it("keeps asking after a plain error, which the next call needn't meet", async () => {
    vi.mocked(requestNode).mockResolvedValue({
      success: true,
      result: { available: true, error: "boom" },
    });

    const answers = await lookUpSimplerSettings(
      simplers(MAX_SIMPLERS_PER_CALL + 1),
      null,
    );

    expect(requestNode).toHaveBeenCalledTimes(2);
    expect(answers).toHaveLength(MAX_SIMPLERS_PER_CALL + 1);
    expect(answers?.every((answer) => !isStalled(answer))).toBe(true);
  });

  it("words a script that went out of date mid-call for a caller without ppal-manage", async () => {
    answerFirstChunkThen({
      available: false,
      outdated: "update it with the tool",
      outdatedWithoutManage: "have the user update it",
    });

    const answers = await lookUpSimplerSettings(
      simplers(MAX_SIMPLERS_PER_CALL + 1),
      null,
    );

    expect(answers?.at(-1)).toStrictEqual({
      unreadable: "have the user update it",
    });
  });

  it("stops asking after a lost connection, and gives every Simpler the reason", async () => {
    const lost =
      "the connection to the Producer Pal remote script was lost before it answered";

    vi.mocked(requestNode).mockResolvedValue({
      success: true,
      result: { available: true, error: lost, unfinished: true },
    });

    const answers = await lookUpSimplerSettings(
      simplers(MAX_SIMPLERS_PER_CALL + 1),
      null,
    );

    expect(requestNode).toHaveBeenCalledTimes(1);
    expect(answers).toStrictEqual(
      Array.from({ length: MAX_SIMPLERS_PER_CALL + 1 }, () => ({
        unreadable: lost,
      })),
    );
  });

  it("gives the reason for a Simpler the remote script can't read", async () => {
    vi.mocked(requestNode).mockResolvedValue({
      success: true,
      result: {
        available: true,
        result: { simplers: [{ error: "'Reverb' is not a Simpler" }] },
      },
    });

    expect(await lookUpSimplerSettings(simplers(1), null)).toStrictEqual([
      { unreadable: "'Reverb' is not a Simpler" },
    ]);
  });

  it("keeps the first chunk's answers when the remote script is gone for the next", async () => {
    vi.mocked(requestNode)
      .mockResolvedValueOnce({
        success: true,
        result: {
          available: true,
          result: {
            simplers: Array.from({ length: MAX_SIMPLERS_PER_CALL }, () => ({
              pitch_bend_range: 5,
              note_pitch_bend_range: 48,
            })),
          },
        },
      })
      .mockResolvedValue({
        success: true,
        result: { available: false, outdated: "too old" },
      });

    const answers = await lookUpSimplerSettings(
      simplers(MAX_SIMPLERS_PER_CALL * 2 + 1),
      null,
    );

    expect(requestNode).toHaveBeenCalledTimes(2);
    expect(answers).toHaveLength(MAX_SIMPLERS_PER_CALL * 2 + 1);
    expect(answers?.[0]).toStrictEqual({
      pitchBendRange: 5,
      notePitchBendRange: 48,
    });
    expect(answers?.[MAX_SIMPLERS_PER_CALL - 1]).toStrictEqual({
      pitchBendRange: 5,
      notePitchBendRange: 48,
    });
    expect(answers?.slice(MAX_SIMPLERS_PER_CALL)).toStrictEqual(
      Array.from({ length: MAX_SIMPLERS_PER_CALL + 1 }, () => ({
        unreadable: "too old",
      })),
    );
  });

  it("marks the rest unreadable, not stalled, when the script is gone mid-call", async () => {
    answerFirstChunkThen({ available: false });

    const answers = await lookUpSimplerSettings(
      simplers(MAX_SIMPLERS_PER_CALL + 1),
      null,
    );

    expect(answers?.at(-1)).toStrictEqual({
      unreadable: "the Producer Pal remote script isn't running",
    });
    expect(answers?.some(isStalled)).toBe(false);
  });

  it("keeps the first chunk's answers when a later chunk stalls", async () => {
    vi.mocked(requestNode)
      .mockResolvedValueOnce({
        success: true,
        result: {
          available: true,
          result: {
            simplers: Array.from({ length: MAX_SIMPLERS_PER_CALL }, () => ({
              pitch_bend_range: 2,
              note_pitch_bend_range: 48,
            })),
          },
        },
      })
      .mockResolvedValue({ success: false, error: "x" });

    const answers = await lookUpSimplerSettings(
      simplers(MAX_SIMPLERS_PER_CALL * 2 + 1),
      null,
    );

    expect(requestNode).toHaveBeenCalledTimes(2);
    expect(answers?.[0]).toStrictEqual({
      pitchBendRange: 2,
      notePitchBendRange: 48,
    });
    expect(answers?.slice(MAX_SIMPLERS_PER_CALL).every(isStalled)).toBe(true);
  });

  it("gives null when the remote script is out of date", async () => {
    vi.mocked(requestNode).mockResolvedValue({
      success: true,
      result: { available: false, outdated: "too old" },
    });

    expect(await lookUpSimplerSettings(simplers(1), null)).toBeNull();
  });

  it("gives null when the remote script isn't running", async () => {
    vi.mocked(requestNode).mockResolvedValue({
      success: true,
      result: { available: false },
    });

    expect(await lookUpSimplerSettings(simplers(1), null)).toBeNull();
  });
});

describe("writeSimplerSettings", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  const [simpler] = simplers(1) as [LiveAPI];

  it("hands back both settings in this tool's spelling", async () => {
    vi.mocked(requestNode).mockResolvedValue({
      success: true,
      result: {
        available: true,
        result: { pitch_bend_range: 12, note_pitch_bend_range: 48 },
      },
    });

    expect(
      await writeSimplerSettings(simpler, { pitchBendRange: 12 }, null, true),
    ).toStrictEqual({
      ok: true,
      result: { pitchBendRange: 12, notePitchBendRange: 48 },
    });
  });

  it("says nothing was sent when the request is out of time", async () => {
    expect(
      await writeSimplerSettings(
        simpler,
        { pitchBendRange: 12 },
        Date.now() - 1,
        true,
      ),
    ).toStrictEqual({
      ok: false,
      reason: REQUEST_OUT_OF_TIME,
      available: true,
      stalled: "out-of-time",
    });
    expect(requestNode).not.toHaveBeenCalled();
  });

  it("calls a route that throws unanswered, since the write may have landed", async () => {
    vi.mocked(requestNode).mockRejectedValue(new Error("channel closed"));

    expect(
      await writeSimplerSettings(simpler, { pitchBendRange: 12 }, null, true),
    ).toStrictEqual({
      ok: false,
      reason:
        "the Producer Pal remote script did not answer in time (channel closed)",
      available: true,
      stalled: "unanswered",
    });
  });

  it("sends the expiry a change needs, a bit under its wait", async () => {
    vi.mocked(requestNode).mockResolvedValue({
      success: true,
      result: { available: true, result: {} },
    });

    await writeSimplerSettings(simpler, { pitchBendRange: 12 }, null, true);

    const [, args, waitMs] = vi.mocked(requestNode).mock.calls[0] ?? [];

    expect(args).toStrictEqual({
      devicePath: simpler.path,
      pitchBendRange: 12,
      expiresInMs: remoteScriptExpiry(waitMs as number),
    });
    expect(waitMs).toBe(REMOTE_SCRIPT_REQUEST_TIMEOUT_MS);
  });

  it("calls a write that failed after Live may have started it unanswered", async () => {
    vi.mocked(requestNode).mockResolvedValue({
      success: true,
      result: {
        available: true,
        error:
          "the connection to the Producer Pal remote script was lost before it answered",
        unfinished: true,
      },
    });

    expect(
      await writeSimplerSettings(simpler, { pitchBendRange: 12 }, null, true),
    ).toStrictEqual({
      ok: false,
      reason:
        "the connection to the Producer Pal remote script was lost before it answered",
      available: true,
      stalled: "unanswered",
    });
  });

  it("calls a write the remote script skipped a plain failure", async () => {
    vi.mocked(requestNode).mockResolvedValue({
      success: true,
      result: {
        available: true,
        error: "the request expired before Live ran it; nothing changed",
      },
    });

    expect(
      await writeSimplerSettings(simpler, { pitchBendRange: 12 }, null, true),
    ).toStrictEqual({
      ok: false,
      reason: "the request expired before Live ran it; nothing changed",
      available: true,
    });
  });
});
