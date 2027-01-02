// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  failureExitCode,
  lengthInQuarters,
  parseArgs,
  positionInQuarters,
  recordAudio,
} from "../../../examples/skills/ableton-record-audio/record-audio.mjs";
import { argsOf, fakeLive, steps } from "./record-audio-test-helpers.ts";

const SCRIPT = fileURLToPath(
  new URL(
    "../../../examples/skills/ableton-record-audio/record-audio.mjs",
    import.meta.url,
  ),
);

const RECORD = {
  track: "Bass",
  start: "1|1",
  end: "2|1",
  tap: "post-fx",
  tapGiven: false,
};

/** The cleanup a run that changed everything ends with */
const CLEANUP = [
  "ppal-update-track", // re-arm Keys
  "ppal-read-live-set",
  "ppal-playback update-arrangement",
  "ppal-delete", // last, so another run is refused until cleanup is done
];

describe("record-audio", () => {
  beforeEach(() => {
    vi.spyOn(process.stderr, "write").mockReturnValue(true);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("records the range through a temp track and puts everything back", async () => {
    const calls = fakeLive();
    const { result, cleanupErrors } = await recordAudio(RECORD);

    expect(result).toStrictEqual({
      audio: "/rec/Bass.wav",
      track: "Bass",
      tap: "Post FX",
      start: "1|1",
      end: "2|1",
    });
    expect(cleanupErrors).toStrictEqual([]);
    expect(steps(calls)).toStrictEqual([
      "ppal-read-live-set",
      "ppal-playback play-arrangement", // reads the start position
      "ppal-create-track",
      "ppal-read-track",
      "ppal-update-track", // input type
      "ppal-read-track",
      "ppal-update-track", // channel, monitoring
      "ppal-read-track", // verify both before arming
      "ppal-update-track", // disarm Keys
      "ppal-update-track", // arm the capture track
      "ppal-read-live-set",
      "ppal-playback play-arrangement",
      "ppal-read-track",
      "ppal-read-clip",
      "ppal-playback play-arrangement", // where the take should start
      ...CLEANUP,
    ]);

    const updates = argsOf(calls, "ppal-update-track");

    expect(updates[0]).toStrictEqual({ id: "9", inputRoutingType: "Bass" });
    expect(updates[1]).toStrictEqual({
      id: "9",
      inputRoutingChannel: "Post FX",
      monitoringState: "off",
    });
    expect(updates.slice(2)).toStrictEqual([
      { id: "2", arm: false },
      { id: "9", arm: true },
      { id: "2", arm: true },
    ]);
    expect(argsOf(calls, "ppal-playback")[1]).toStrictEqual({
      action: "play-arrangement",
      startTime: "1|1",
      endTime: "2|1",
      record: true,
    });
    expect(argsOf(calls, "ppal-playback").at(-1)).toStrictEqual({
      action: "update-arrangement",
      startTime: "3|1",
    });
    expect(calls[7]?.args).toStrictEqual({ id: "9", include: ["routings"] });
    expect(calls[11]?.url).toContain("?timeoutMs=55000");
    expect(calls.at(-1)?.url).toContain("?timeoutMs=55000");
    expect(argsOf(calls, "ppal-delete")).toStrictEqual([
      { type: "track", id: "9" },
    ]);
  });

  it("holds with wait-for-stop until a long range has stopped", async () => {
    const calls = fakeLive({
      autoStops: [
        "playing, about 40s left; wait-for-stop holds until it stops",
        "playing, about 10s left; wait-for-stop holds until it stops",
        "stopped at 20|1",
      ],
      takes: [{ length: "19bar+n/64" }],
    });

    await recordAudio({ ...RECORD, end: "20|1" });

    expect(
      argsOf(calls, "ppal-playback").filter(
        (a) => a.action === "wait-for-stop",
      ),
    ).toHaveLength(2);
    expect(steps(calls)).not.toContain("ppal-playback stop");
  });

  it("turns the loop off when it would wrap, and back on after", async () => {
    const calls = fakeLive({
      fail: (tool, args) =>
        tool === "ppal-playback" && args.record === true && args.loop == null
          ? "endTime 9|1 is not before the loop end 5|1, so playback would loop back before stopping; send loop:false"
          : undefined,
    });

    await recordAudio(RECORD);

    const playback = argsOf(calls, "ppal-playback");

    expect(playback.findLast((a) => a.record === true)?.loop).toBe(false);
    expect(playback).toContainEqual({
      action: "update-arrangement",
      loop: true,
    });
  });

  it("cleans up and passes on the error when recording is refused", async () => {
    const countIn = "record can't start with Count-In on in Live";
    const calls = fakeLive({
      fail: (tool, args) =>
        tool === "ppal-playback" && args.record === true ? countIn : undefined,
    });

    await expect(recordAudio(RECORD)).rejects.toThrow(countIn);
    expect(steps(calls).slice(-7)).toStrictEqual([
      "ppal-playback play-arrangement",
      "ppal-playback stop",
      "ppal-read-live-set",
      ...CLEANUP,
    ]);
  });

  it.each([
    "stopped early at 1|3",
    "cancelled: the playhead was moved back to 1|1",
    "no stop armed",
  ])("fails and cleans up when the stop says %j", async (line) => {
    const calls = fakeLive({ autoStops: [line] });

    await expect(recordAudio(RECORD)).rejects.toThrow(
      `The recording didn't stop at 2|1: ${line}`,
    );
    expect(steps(calls).slice(-6)).toStrictEqual([
      "ppal-playback stop",
      "ppal-read-live-set",
      ...CLEANUP,
    ]);
  });

  it.each([
    [{ length: "n2/4" }, /The take is n2\/4 long, shorter than 1\|1 to 2\|1/],
    [{ start: "1|2" }, /The take starts at 1\|2, not at 1\|1/],
  ])(
    "fails on a take that doesn't cover the range: %j",
    async (take, message) => {
      const calls = fakeLive({ takes: [take] });

      await expect(recordAudio(RECORD)).rejects.toThrow(message);
      expect(steps(calls).slice(-4)).toStrictEqual(CLEANUP);
    },
  );

  it.each([
    ["stop refused", { recordMode: false }],
    ["read failed", { recordMode: false }],
    ["still playing", { recordMode: false, isPlaying: true }],
    ["record switch on", { recordMode: true }],
    ["unknown record state", {}],
  ] as const)(
    "leaves tracks disarmed after a timeout and %s",
    async (failure, afterStop) => {
      const calls = fakeLive({
        afterStop,
        fail: (tool, args) => {
          if (args.record === true) {
            return "record timed out";
          }

          if (args.action === "stop" && failure === "stop refused") {
            return failure;
          }

          if (
            tool === "ppal-read-live-set" &&
            Array.isArray(args.include) &&
            args.include[0] === "recording" &&
            failure === "read failed"
          ) {
            return failure;
          }

          return undefined;
        },
      });

      // The stop check retries on a timer before it gives up.
      vi.useFakeTimers();

      await Promise.all([
        expect(recordAudio(RECORD)).rejects.toThrow(
          /record timed out[\s\S]*re-arm "Keys"/,
        ),
        vi.runAllTimersAsync(),
      ]);
      expect(argsOf(calls, "ppal-update-track")).not.toContainEqual({
        id: "2",
        arm: true,
      });
      expect(steps(calls).slice(-2)).toStrictEqual([
        "ppal-playback update-arrangement",
        "ppal-delete",
      ]);
    },
  );

  it("checks the stop after an interrupt before re-arming", async () => {
    const interrupt = new AbortController();
    const calls = fakeLive({
      abortOnRecord: interrupt,
      afterStop: { recordMode: false },
    });

    await expect(
      recordAudio(RECORD, { signal: interrupt.signal }),
    ).rejects.toThrow("Interrupted");
    expect(calls.at(-5)?.args).toStrictEqual({ include: ["recording"] });
    expect(steps(calls).slice(-6)).toStrictEqual([
      "ppal-playback stop",
      "ppal-read-live-set",
      ...CLEANUP,
    ]);
  });

  it("re-arms after stopping a Set that was playing before the run", async () => {
    const calls = fakeLive({
      transport: { recordMode: false, isPlaying: true },
      fail: (_tool, args) =>
        args.record === true ? "record timed out" : undefined,
    });

    await expect(recordAudio(RECORD)).rejects.toThrow(/record timed out$/);
    expect(argsOf(calls, "ppal-update-track")).toContainEqual({
      id: "2",
      arm: true,
    });
  });

  it("waits for a stop that Live reports late before re-arming", async () => {
    const calls = fakeLive({
      afterStop: [{ recordMode: true, isPlaying: true }, { recordMode: false }],
      fail: (_tool, args) =>
        args.record === true ? "record timed out" : undefined,
    });

    await expect(recordAudio(RECORD)).rejects.toThrow(/record timed out$/);
    expect(argsOf(calls, "ppal-update-track")).toContainEqual({
      id: "2",
      arm: true,
    });
  });

  it("fails when the recording made more than one take", async () => {
    fakeLive({ takes: [{}, {}] });

    await expect(recordAudio(RECORD)).rejects.toThrow(
      "Expected one take, but the recording made 2",
    );
  });

  it("refuses before any write when the start position can't be read", async () => {
    const calls = fakeLive({
      fail: (tool) => (tool === "ppal-playback" ? "nothing useful" : undefined),
    });

    await expect(recordAudio(RECORD)).rejects.toThrow(
      /Couldn't read the arrangement start position.*nothing useful/,
    );
    expect(steps(calls)).toStrictEqual([
      "ppal-read-live-set",
      "ppal-playback play-arrangement",
    ]);
  });

  it("reports a failed cleanup step beside the error that caused it", async () => {
    fakeLive({
      fail: (tool) =>
        tool === "ppal-read-clip"
          ? "clip gone"
          : tool === "ppal-delete"
            ? "delete refused"
            : undefined,
    });

    await expect(recordAudio(RECORD)).rejects.toThrow(
      /clip gone\nCleanup also failed: delete the capture track "PPAL-RECORD-TEMP-[0-9a-f]{6}": .*delete refused/,
    );
  });

  it("reports a track that arming again left disarmed", async () => {
    fakeLive({ stayDisarmed: ["2"] });

    const { result, cleanupErrors } = await recordAudio(RECORD);

    expect(result).toHaveProperty("audio", "/rec/Bass.wav");
    expect(cleanupErrors).toStrictEqual([
      're-arm "Keys": still disarmed: "Keys"; arm them by hand',
    ]);
  });

  it("deletes a track an interrupted create made, by its name", async () => {
    const interrupt = new AbortController();
    const calls = fakeLive({ abortOnCreate: interrupt });

    await expect(
      recordAudio(RECORD, { signal: interrupt.signal }),
    ).rejects.toThrow("Interrupted");
    expect(argsOf(calls, "ppal-delete")).toStrictEqual([
      { type: "track", id: "9" },
    ]);
  });

  it.each([1, 2])(
    "refuses %i existing temp track(s) before probing playback",
    async (count) => {
      const temps = [
        { id: "5", path: "t1", name: "PPAL-RECORD-TEMP-a1b2c3" },
        { id: "6", path: "t2", name: "PPAL-RECORD-TEMP-123456" },
      ].slice(0, count);
      const calls = fakeLive({
        tracks: [{ id: "1", path: "t0", name: "Bass" }, ...temps],
      });

      await expect(recordAudio(RECORD)).rejects.toThrow(
        temps.map((t) => `"${t.name}"`).join(", "),
      );
      expect(steps(calls)).toStrictEqual(["ppal-read-live-set"]);
    },
  );

  it("leaves similarly named tracks alone", async () => {
    const calls = fakeLive({
      tracks: [
        { id: "1", path: "t0", name: "Bass" },
        { id: "5", path: "t1", name: "PPAL-RECORD-TEMP-a1b2c3 copy" },
        { id: "6", path: "t2", name: "PPAL-RECORD-TEMP-a1b2" },
      ],
    });

    await recordAudio(RECORD);

    expect(argsOf(calls, "ppal-delete")).toStrictEqual([
      { type: "track", id: "9" },
    ]);
  });

  it("fails loudly when another track recorded too", async () => {
    const calls = fakeLive({ armed: [{ id: "9" }, { id: "2" }] });

    await expect(recordAudio(RECORD)).rejects.toThrow(
      /ran on other armed tracks too/,
    );
    expect(steps(calls)).toContain("ppal-delete");
  });

  it.each([
    ["missing", "Drums", /No track named "Drums"\. Tracks: Bass, Bass/],
    [
      "shared",
      "Bass",
      /More than one track is named "Bass", ignoring case \(t0, t1\)/,
    ],
  ])(
    "refuses a %s track name before changing anything",
    async (_, track, message) => {
      const calls = fakeLive({
        tracks: [
          { id: "1", path: "t0", name: "Bass" },
          { id: "2", path: "t1", name: "Bass" },
        ],
      });

      await expect(recordAudio({ ...RECORD, track })).rejects.toThrow(message);
      expect(steps(calls)).toStrictEqual(["ppal-read-live-set"]);
    },
  );

  // Routing matches a name ignoring case and takes the first, so "KICK" would
  // record "Kick".
  it("refuses a track name another differs from only by case", async () => {
    const calls = fakeLive({
      tracks: [
        { id: "1", path: "t0", name: "Kick" },
        { id: "2", path: "t1", name: "KICK" },
      ],
    });

    await expect(recordAudio({ ...RECORD, track: "KICK" })).rejects.toThrow(
      /More than one track is named "KICK", ignoring case \(t0, t1\)/,
    );
    expect(steps(calls)).toStrictEqual(["ppal-read-live-set"]);
  });

  it("routes by the track's own spelling of its name", async () => {
    const calls = fakeLive();

    await recordAudio({ ...RECORD, track: "bass" });

    expect(calls.flatMap((c) => c.args.inputRoutingType ?? [])).toStrictEqual([
      "Bass",
    ]);
  });

  it("refuses a track named like one of Live's own inputs, and cleans up", async () => {
    const calls = fakeLive({
      tracks: [{ id: "1", path: "t0", name: "resampling" }],
      inputs: ["Resampling", "resampling", "Main"],
    });

    await expect(
      recordAudio({ ...RECORD, track: "resampling" }),
    ).rejects.toThrow(
      /Inputs \["Resampling","resampling"\] differ only by case/,
    );
    expect(calls.some((c) => c.args.inputRoutingType != null)).toBe(false);
    expect(steps(calls)).toContain("ppal-delete");
  });

  it("fails when the routing landed on another input", async () => {
    const calls = fakeLive({ routesTo: "Keys" });

    await expect(recordAudio(RECORD)).rejects.toThrow(
      /records from "Keys", not "Bass"/,
    );
    expect(calls.some((c) => c.args.record === true)).toBe(false);
    expect(steps(calls)).toContain("ppal-delete");
  });

  it.each([
    { inputRoutingChannel: { name: "Post Mixer" } },
    { inputRoutingChannel: null },
    { inputRoutingType: { name: "Keys" } },
    { inputRoutingType: null },
    { monitoringState: "auto" },
    { monitoringState: undefined },
  ])(
    "refuses a changed or missing routing before arming: %j",
    async (finalRouting) => {
      const calls = fakeLive({ finalRouting });

      await expect(recordAudio(RECORD)).rejects.toThrow(/capture track/);
      expect(calls.some((c) => c.args.arm != null)).toBe(false);
      expect(calls.some((c) => c.args.record === true)).toBe(false);
      expect(steps(calls)).toContain("ppal-delete");
    },
  );

  it("reports the channel read back for Main when the default is unavailable", async () => {
    fakeLive({
      channels: ["1/2"],
      finalRouting: { inputRoutingChannel: { name: "1/2" } },
    });

    const { result } = await recordAudio({ ...RECORD, track: "Main" });

    expect(result).toHaveProperty("tap", "1/2 (Live's choice: no Post FX)");
  });

  it("refuses an unreadable list of taps", async () => {
    fakeLive({ channels: null });

    await expect(recordAudio(RECORD)).rejects.toThrow(/input channels/);
  });

  it("refuses an unavailable explicit tap", async () => {
    const calls = fakeLive({ channels: ["Post Mixer"] });

    await expect(recordAudio({ ...RECORD, tapGiven: true })).rejects.toThrow(
      /has no Post FX input/,
    );
    expect(calls.some((c) => c.args.record === true)).toBe(false);
  });

  it.each([{ recordMode: true, isPlaying: true }, { recordMode: true }, {}])(
    "refuses before probing playback when recording may be active: %j",
    async (transport) => {
      const calls = fakeLive({ transport });

      await expect(recordAudio(RECORD)).rejects.toThrow(/Arrangement Record/);
      expect(steps(calls)).toStrictEqual(["ppal-read-live-set"]);
      expect(calls[0]?.args.include).toStrictEqual(["tracks", "recording"]);
    },
  );

  it("says to update a Producer Pal that rejects the recording include", async () => {
    vi.stubGlobal("fetch", () =>
      Promise.resolve({
        ok: false,
        status: 400,
        text: () => Promise.resolve('{"error":"Validation failed"}'),
      }),
    );

    await expect(recordAudio(RECORD)).rejects.toThrow(/Update it to 2\.7\.0/);
  });

  it("still interrupts ordinary playback", async () => {
    fakeLive({ transport: { recordMode: false, isPlaying: true } });

    await expect(recordAudio(RECORD)).resolves.toHaveProperty(
      "cleanupErrors",
      [],
    );
  });

  it("refuses while Session clips are playing", async () => {
    const calls = fakeLive({
      tracks: [{ id: "1", path: "t0", name: "Bass", playingSlotIndex: 2 }],
    });

    await expect(recordAudio(RECORD)).rejects.toThrow(
      /Session clips are playing on "Bass"\. Recording would stop them/,
    );
    expect(steps(calls)).toStrictEqual(["ppal-read-live-set"]);
  });

  it("records the Main mix by its input name", async () => {
    const calls = fakeLive();

    await recordAudio({ ...RECORD, track: "Main" });

    expect(argsOf(calls, "ppal-update-track")[0]).toStrictEqual({
      id: "9",
      inputRoutingType: "Main",
    });
  });
});

describe("record-audio parseArgs", () => {
  it("reads the range and defaults the tap", () => {
    expect(
      parseArgs(["--track", "A, B", "--start", "1|1", "--end", "3|1"]),
    ).toStrictEqual({ ...RECORD, track: "A, B", end: "3|1" });
  });

  const range = ["--start", "1|1", "--end", "2|1"];

  it.each([
    [["--track", "Bass", "--start", "1|1"], "--end is required"],
    [["--track", "--start", "1|1"], "Missing value for --track"],
    [
      ["--track", "B", ...range, "--tap", "pre"],
      '--tap must be pre-fx, post-fx, post-mixer; got "pre"',
    ],
    [["--out", "x"], 'Unknown argument "--out"'],
  ])("refuses %j", (argv, message) => {
    expect(() => parseArgs(argv)).toThrow(message);
  });

  it.each([
    ["SIGINT", 130],
    ["SIGTERM", 143],
    ["SIGHUP", 129],
    [undefined, 1],
  ])("exits a run stopped by %s with %i", (signal, code) => {
    expect(failureExitCode(signal)).toBe(code);
  });

  it("prints its help", () => {
    const run = spawnSync(process.execPath, [SCRIPT, "--help"], {
      encoding: "utf8",
    });

    expect(run.status).toBe(0);
    expect(run.stdout).toContain("Usage: node record-audio.mjs");
  });
});

describe("record-audio positions and lengths", () => {
  const sixEight = { num: 6, den: 8 };

  it.each([
    ["1|1", 0],
    ["2|1", 3],
    ["3|2.5", 6.75],
    ["loc:Verse", null],
    ["1|1+n/4", null],
  ])("reads position %s in 6/8", (position, quarters) => {
    expect(positionInQuarters(position, sixEight)).toBe(quarters);
  });

  it.each([
    ["2bar", 6],
    ["2bar+n/8", 6.5],
    ["n8.05/4", 8.05],
    ["n3/8d", 2.25],
    ["n/4t", 2 / 3],
  ])("reads length %j in 6/8", (length, quarters) => {
    expect(lengthInQuarters(length, sixEight)).toBeCloseTo(quarters);
  });

  it.each(["", "2 bars"])("reads no length from %j", (length) => {
    expect(lengthInQuarters(length, sixEight)).toBeNull();
  });
});
