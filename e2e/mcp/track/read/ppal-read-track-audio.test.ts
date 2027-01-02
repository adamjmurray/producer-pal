// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

/**
 * E2E test for ppal-read-track's `audio-analysis` include: a PPal Analyzer
 * measures a drum loop while the arrangement plays, the read reports it (a
 * range, a compare, a reference), and ppal-delete takes the analyzer off again.
 * An analyzer keeps itself last: devices of any kind added with `d+` land before
 * it. Moved to another track, it leaves its old track's bars behind.
 * Needs the companion devices installed and the remote script, which loads
 * the analyzer by its browser name.
 *
 * Uses: e2e-test-set (t5 "Audio 2", plus new audio and MIDI tracks)
 *
 * Run with: npm run e2e:mcp -- ppal-read-track-audio
 */
import { describe, expect, it } from "vitest";
import { sleep } from "#evals/shared/sleep.ts";
import { resolveRemoteScriptPort } from "#src/mcp-server/rpc/remote-script/remote-script-client.ts";
import {
  AUDIO_TRACK,
  CHILD_TRACK,
  DRUM_LOOP_FILE_REPORTED,
  KICK_FILE,
  PARENT_TRACK,
} from "../../e2e-test-set.ts";
import {
  createTestDeviceAt,
  type CreateTrackResult,
  parseToolResult,
  parseToolResultWithWarnings,
  setupMcpTestContext,
} from "../../mcp-test-helpers";
import {
  REMOTE_SCRIPT_E2E,
  requireRemoteScript,
} from "../../device/helpers/remote-script-test-helpers";

const ANALYZER = "PPal Analyzer";

// One bar of 4/4 at the test Set's 108 BPM.
const BAR_MS = (4 * 60_000) / 108;
// Four bars, plus time for the stop to land.
const PLAY_MS = Math.ceil(4 * BAR_MS) + 1500;

interface TrackRead {
  audioAnalysis?: string;
  devices?: { id?: string; name: string; path?: string }[];
}

describe.skipIf(!REMOTE_SCRIPT_E2E)("ppal-read-track audio-analysis", () => {
  requireRemoteScript();

  const ctx = setupMcpTestContext();

  async function call<T>(name: string, args: object): Promise<T> {
    return parseToolResult<T>(
      await ctx.client!.callTool({ name, arguments: { ...args } }),
    );
  }

  async function readAudio(path: string, args: object = {}): Promise<string> {
    const read = await call<TrackRead>("ppal-read-track", {
      path,
      include: ["audio-analysis"],
      ...args,
    });

    return read.audioAnalysis ?? "";
  }

  // A new track comes with the machine's default track preset, and a device
  // ahead of the analyzer changes what it hears: take them off.
  async function createBareTrack(args: object = {}): Promise<string> {
    const path = (
      await call<CreateTrackResult>("ppal-create-track", {
        type: "audio",
        ...args,
      })
    ).path!;
    const { devices = [] } = await call<TrackRead>("ppal-read-track", {
      path,
      include: ["devices"],
    });

    if (devices.length > 0) {
      await call("ppal-delete", {
        id: devices.map((device) => device.id).join(","),
        type: "device",
      });
    }

    return path;
  }

  // Each device by id, an analyzer as ANALYZER: a read leaves a device's name
  // out when it matches its type.
  async function deviceOrder(path: string): Promise<string[]> {
    const { devices = [] } = await call<TrackRead>("ppal-read-track", {
      path,
      include: ["devices"],
    });

    return devices.map((device) =>
      device.name === ANALYZER ? ANALYZER : (device.id ?? "?"),
    );
  }

  async function create(
    deviceName: string,
    path: string,
  ): Promise<{ id: string; path?: string }> {
    return await call("ppal-create-device", { deviceName, path });
  }

  // The drum loop in bars 1-2, nothing in bars 3-4. Unwarped, since the file is
  // a bar at the Set's tempo and the machine's default warp mode can be
  // Complex, which leaves a mono file's sides a hair apart.
  async function addLoop(track: string): Promise<void> {
    for (const bar of [1, 2]) {
      await call("ppal-create-clip", {
        path: `${track}[${bar}|1]`,
        sampleFile: DRUM_LOOP_FILE_REPORTED,
        warping: false,
      });
    }
  }

  // Set to loop, since Live's "Loop/Warp Short Samples" can make it a one-shot
  // that plays once and stops. create-clip ignores `looping` for audio.
  async function createLoopingClip(path: string): Promise<void> {
    await call("ppal-create-clip", {
      path,
      sampleFile: DRUM_LOOP_FILE_REPORTED,
    });
    await call("ppal-update-clip", { path, looping: true });
  }

  it("measures a playing track, reads it, and deletes the analyzer", async () => {
    const mix = `t${AUDIO_TRACK}`;
    const reference = await createBareTrack();

    await addLoop(mix);
    await addLoop(reference);

    const analyzer = await createTestDeviceAt(ctx.client!, ANALYZER, mix);

    await createTestDeviceAt(ctx.client!, ANALYZER, reference);

    // A track read lists the analyzer like any device.
    const devices = await call<TrackRead>("ppal-read-track", {
      path: mix,
      include: ["devices"],
    });

    expect(devices.devices).toContainEqual(
      expect.objectContaining({ name: ANALYZER, path: analyzer }),
    );

    // The analyzer answers a moment after it loads.
    await expect
      .poll(async () => await readAudio(mix), { timeout: 10_000 })
      .toMatch(/^Analyzer has measured nothing yet/);

    await call("ppal-playback", {
      action: "play-arrangement",
      startTime: "1|1",
      endTime: "5|1",
      loop: false,
    });

    // Every measured bar by default.
    expect(await readAudio(mix)).toMatch(
      /^bars 1-4 \([\d.]+ s\): pk \S+ lufs -[\d.]+ cr /,
    );

    // It says where a change goes, since the fader comes after the analyzer.
    expect(await readAudio(mix)).toContain(
      "use a device before it (a Utility for level or pan): the track's fader, pan and mute come after it.",
    );

    // The silent half is left out of the loudness: all four bars read as loud
    // as the two with the loop.
    const lufs = (text: string): number =>
      Number(/ lufs (-?[\d.]+) /.exec(text)?.[1]);
    const loopOnly = lufs(await readAudio(mix, { analysisRange: "1-2" }));

    expect(Math.abs(lufs(await readAudio(mix)) - loopOnly)).toBeLessThan(1);

    // The level spread: quiet, typical and loud loudness in order, and the
    // share of samples above each level, which grows as the level drops.
    const loop = await readAudio(mix, { analysisRange: "1-2" });
    const spread = /\| spread (-\d+)\/(-\d+)\/(-\d+) \|/.exec(loop);

    expect(spread).not.toBeNull();
    expect(Number(spread![1])).toBeLessThanOrEqual(Number(spread![2]));
    expect(Number(spread![2])).toBeLessThanOrEqual(Number(spread![3]));
    expect(Number(spread![3])).toBeLessThanOrEqual(0);

    const above = /\| above ([^|]+) \|/.exec(loop)?.[1] ?? "";
    const shares = [...above.matchAll(/-\d+dB ([\d.]+)%/g)].map((m) =>
      Number(m[1]),
    );

    expect(shares.length).toBeGreaterThan(0);
    expect(shares).toStrictEqual(shares.toSorted((a, b) => a - b));
    expect(shares.at(-1)).toBeLessThanOrEqual(100);

    // The crest at the loudest peaks: a real level, so well inside this range.
    const spike = Number(/\| spike (-?\d+) \|/.exec(loop)?.[1]);

    expect(spike).toBeGreaterThan(0);
    expect(spike).toBeLessThan(40);

    // The silent half differs from the loop.
    const compared = await readAudio(mix, {
      analysisRange: "1-2",
      analysisCompare: "3-4",
    });

    expect(compared).toMatch(/^bars 1-2 \([\d.]+ s\): pk /);
    expect(compared).toMatch(/\nbars 3-4 \([\d.]+ s\): .*flags silent/);
    expect(compared).toContain("bars 1-2 → bars 3-4");

    // The names these had before read the same.
    const { data, warnings } = parseToolResultWithWarnings<TrackRead>(
      await ctx.client!.callTool({
        name: "ppal-read-track",
        arguments: {
          path: mix,
          include: ["audio"],
          audioRange: "1-2",
          audioCompare: "3-4",
        },
      }),
    );

    expect(data.audioAnalysis).toBe(compared);
    expect(warnings).toHaveLength(2);

    // A bar with nothing in it has no width, rather than reading mono.
    expect(await readAudio(mix, { analysisRange: "4" })).toContain(
      "S/M lo silent mid silent hi silent",
    );

    // The same loop on the reference: no band differs.
    const referenced = await readAudio(mix, {
      analysisRange: "1-2",
      analysisReference: reference,
    });

    expect(referenced).toContain(`vs reference ${reference} bars 1-2`);
    expect(referenced).toContain("no band differs");

    const silent = await readAudio(mix, {
      analysisRange: "1-2",
      analysisReference: reference,
      analysisReferenceRange: "4",
    });

    expect(silent).toContain(`Reference ${reference} bar 4`);
    expect(silent).toContain("is silent");
    expect(silent).not.toContain("level-matched");

    // A change after the bars were heard: the read says so.
    await call("ppal-update-track", { path: mix, gainDb: -3 });

    const stale = await readAudio(mix, { analysisRange: "1-2" });

    expect(stale).toMatch(/^bars 1-2 \([\d.]+ s, before your last change\): /);
    expect(stale).toContain("play them again (ppal-playback");

    // ppal-delete takes it off, and the read asks for one again.
    await call("ppal-delete", { path: analyzer, type: "device" });

    const after = await call<TrackRead>("ppal-read-track", {
      path: mix,
      include: ["devices", "audio-analysis"],
    });

    expect(after.devices ?? []).not.toContainEqual(
      expect.objectContaining({ name: ANALYZER }),
    );
    expect(after.audioAnalysis).toMatch(/^No analyzer on this track/);
  });

  it("credits a measured group once, and says when a bar was partial", async () => {
    const loop = `t${AUDIO_TRACK}`;

    // Its solo in the test Set would keep Parent out of the mix.
    await call("ppal-update-track", { path: loop, solo: false });

    // Inserted before Child, so it joins the Parent group.
    const inner = await createBareTrack({
      path: `t${CHILD_TRACK}`,
      name: "Inner Loop",
    });
    const reference = await createBareTrack({ mute: true });

    await createBareTrack({ name: "Unmeasured" });
    await addLoop(loop);
    await addLoop(inner);

    // A kick alone: its bands differ from the loops', so contributors are named.
    for (const bar of [1, 2]) {
      await call("ppal-create-clip", {
        path: `${reference}[${bar}|1]`,
        sampleFile: KICK_FILE,
      });
    }

    for (const path of ["mt", loop, inner, `t${PARENT_TRACK}`, reference]) {
      await createTestDeviceAt(ctx.client!, ANALYZER, path);
    }

    await expect
      .poll(async () => await readAudio(loop), { timeout: 10_000 })
      .toMatch(/^Analyzer has measured nothing yet/);

    // Two bars, then about half of bar 3. Playback starts late, so wait until
    // bar 2 is filed rather than sleeping a fixed time.
    await call("ppal-playback", {
      action: "play-arrangement",
      startTime: "1|1",
      loop: false,
    });
    await expect
      .poll(async () => await readAudio(loop), {
        timeout: 15_000,
        interval: 100,
      })
      .toMatch(/^bars 1-2 /);
    await sleep(BAR_MS / 2);
    await call("ppal-playback", { action: "stop" });

    const referenced = await readAudio("mt", {
      analysisRange: "1-2",
      analysisReference: reference,
    });

    // The Parent group's analyzer already hears Inner Loop.
    expect(referenced).toMatch(/contributors in the mix: .*Parent/);
    expect(referenced).not.toContain("Inner Loop");
    expect(referenced).toMatch(
      /Not counted \(nothing measured\): .*Unmeasured/,
    );

    // With no reference, mt gives its balance and the tracks behind every band.
    const plain = await readAudio("mt", { analysisRange: "1-2" });

    expect(plain).toMatch(/ \| L-R \w+ /);
    expect(plain).toMatch(
      /^Tracks behind each band \(after fader and pan\): .*Parent/m,
    );
    expect(plain).not.toContain("Inner Loop");

    // The bar it stopped in is filed a moment after the stop.
    await expect
      .poll(async () => await readAudio(loop, { analysisRange: "3" }), {
        timeout: 5_000,
      })
      .toMatch(/^bar 3 \(partial: [\d.]+ of [\d.]+ s\): pk /);
  });

  it("leaves a track silenced by another track's solo out of the main track's shares", async () => {
    const soloed = `t${AUDIO_TRACK}`;
    const silenced = await createBareTrack({ name: "Solo Silenced" });

    // Soloed already in the test Set; said here so the test doesn't lean on it.
    await call("ppal-update-track", { path: soloed, solo: true });
    await addLoop(soloed);
    await addLoop(silenced);

    for (const path of ["mt", soloed, silenced]) {
      await createTestDeviceAt(ctx.client!, ANALYZER, path);
    }

    await expect
      .poll(async () => await readAudio(silenced), { timeout: 10_000 })
      .toMatch(/^Analyzer has measured nothing yet/m);
    await call("ppal-playback", {
      action: "play-arrangement",
      startTime: "1|1",
      loop: false,
    });
    await expect
      .poll(async () => await readAudio(silenced), {
        timeout: 15_000,
        interval: 100,
      })
      .toMatch(/^bars 1-2 /m);
    // Into bar 3, so mt's analyzer has filed bar 2 too.
    await sleep(BAR_MS / 2);
    await call("ppal-playback", { action: "stop" });

    // Its analyzer heard the loop, but the mix didn't.
    expect(await readAudio(silenced, { analysisRange: "1-2" })).toMatch(
      /^Not in the mix right now: another track is soloed\./,
    );

    const shares = await readAudio("mt", { analysisRange: "1-2" });

    expect(shares).toMatch(
      /^Tracks behind each band \(after fader and pan\): \w+ Audio 2 100%/m,
    );
    expect(shares).not.toContain("Solo Silenced");
  });

  it("reads a track whose sides cancel as loud per band as the same track unflipped", async () => {
    const plain = await createBareTrack();
    const flipped = await createBareTrack();

    // A mono file, so flipping one side leaves nothing in the middle.
    await addLoop(plain);
    await addLoop(flipped);
    await call("ppal-update-device", {
      path: await createTestDeviceAt(ctx.client!, "Utility", flipped),
      params: [{ name: "Right Inv", value: "On" }],
    });

    for (const path of [plain, flipped]) {
      await createTestDeviceAt(ctx.client!, ANALYZER, path);
    }

    await expect
      .poll(async () => await readAudio(flipped), { timeout: 10_000 })
      .toMatch(/^Analyzer has measured nothing yet/m);
    await call("ppal-playback", {
      action: "play-arrangement",
      startTime: "1|1",
      loop: false,
    });
    await sleep(PLAY_MS);
    await call("ppal-playback", { action: "stop" });

    const plainRead = await readAudio(plain, { analysisRange: "1-2" });
    const flippedRead = await readAudio(flipped, { analysisRange: "1-2" });

    expect(plainRead).toContain("| corr 1 ");
    expect(plainRead).toContain("S/M lo mono mid mono hi mono");
    expect(flippedRead).toContain("| corr -1 ");
    expect(flippedRead).toContain("S/M lo all-side mid all-side hi all-side");

    // The two snap at slightly different times, so allow a dB either way.
    const levels = (text: string): number[] =>
      [
        ...(/\| dBFS ([^|]+) \| tilt/.exec(text)?.[1] ?? "").matchAll(/-?\d+/g),
      ].map((match) => Number(match[0]));
    const expected = levels(plainRead);

    expect(expected).toHaveLength(7);
    expect(levels(flippedRead)).toHaveLength(7);

    for (const [i, level] of levels(flippedRead).entries()) {
      expect(Math.abs(level - expected[i]!)).toBeLessThanOrEqual(1);
    }
  });

  it("measures two Session clips and compares them", async () => {
    const track = `t${AUDIO_TRACK}`;

    // Both loop: a one-shot clip stops, and the bars after it have no clip.
    for (const slot of ["s1", "s2"]) {
      await createLoopingClip(`${track}/${slot}`);
    }

    await createTestDeviceAt(ctx.client!, ANALYZER, track);

    await expect
      .poll(async () => await readAudio(track), { timeout: 10_000 })
      .toMatch(/^Analyzer has measured nothing yet/);

    // Two bars or more of each clip; a launch waits for the next bar line.
    for (const slot of ["s1", "s2"]) {
      await call("ppal-playback", {
        action: "play-session-clips",
        path: `${track}/${slot}`,
      });
      await expect
        .poll(async () => await readAudio(track, { analysisRange: slot }), {
          timeout: 20_000,
          interval: 200,
        })
        .toMatch(new RegExp(`^clip ${slot} \\(bars \\d+-\\d+, `));
    }

    await call("ppal-playback", { action: "stop" });

    const lines = (
      await readAudio(track, { analysisRange: "s1", analysisCompare: "s2" })
    ).split("\n");

    expect(lines[0]).toMatch(/^clip s1 \(bars \d+-\d+, [\d.]+ s\): pk /);
    expect(lines[1]).toMatch(/^clip s2 \(bars \d+-\d+, [\d.]+ s\): pk /);
    expect(lines[2]).toMatch(/^clip s1 → clip s2 \(each change shown/);
  });

  it("reads a Session clip that was playing before the analyzer was added", async () => {
    const track = `t${AUDIO_TRACK}`;

    await createLoopingClip(`${track}/s1`);
    await call("ppal-playback", {
      action: "play-session-clips",
      path: `${track}/s1`,
    });
    // create-device loads it onto a temp track and then moves it here, so it
    // has to find this track's playing clip after the move.
    await createTestDeviceAt(ctx.client!, ANALYZER, track);

    await expect
      .poll(async () => await readAudio(track, { analysisRange: "s1" }), {
        timeout: 20_000,
        interval: 200,
      })
      .toMatch(/^clip s1 \(bars \d+-\d+, /);

    await call("ppal-playback", { action: "stop" });
  });

  it("reads none of its old track's bars after a move", async () => {
    // A track in the test Set is soloed, so each read of a new track opens with
    // a line saying it isn't in the mix.
    const from = await createBareTrack();
    const to = await createBareTrack();

    await addLoop(from);
    await addLoop(to);

    const analyzer = await createTestDeviceAt(ctx.client!, ANALYZER, from);

    await expect
      .poll(async () => await readAudio(from), { timeout: 10_000 })
      .toMatch(/^Analyzer has measured nothing yet/m);

    // Moved while playing, once bars 1-2 are filed for the first track.
    await call("ppal-playback", {
      action: "play-arrangement",
      startTime: "1|1",
      loop: false,
    });
    await expect
      .poll(async () => await readAudio(from), {
        timeout: 15_000,
        interval: 100,
      })
      .toMatch(/^bars 1-2 /m);
    await call("ppal-update-device", { path: analyzer, toPath: `${to}/d+` });

    expect(await readAudio(to)).toMatch(
      /^Analyzer has measured nothing since it moved here/m,
    );

    await expect
      .poll(async () => await readAudio(to), {
        timeout: 15_000,
        interval: 100,
      })
      .toMatch(/^bars? \d/m);
    await call("ppal-playback", { action: "stop" });

    expect(await readAudio(to, { analysisRange: "1-2" })).toMatch(
      /^bars 1-2: nothing measured \(measured: [3-9]/m,
    );
  });

  it("tells a fader change the analyzer won't show, only on a track that has one", async () => {
    const heard = await createBareTrack();
    const other = await createBareTrack();
    const analyzer = await createTestDeviceAt(ctx.client!, ANALYZER, heard);
    const update = async (path: string, args: object) =>
      await call<{ path?: string; detail?: string }>("ppal-update-track", {
        path,
        ...args,
      });

    expect((await update(heard, { gainDb: -3 })).detail).toBe(
      `the PPal Analyzer at ${analyzer} comes before the track's gainDb, so this change won't show in its readings`,
    );
    expect((await update(other, { gainDb: -3 })).detail).toBeUndefined();
  });

  it("keeps the analyzer last, in Producer Pal's writes and on its own", async () => {
    const track = `t${AUDIO_TRACK}`;
    const order = async (): Promise<string[]> => await deviceOrder(track);

    const analyzer = await createTestDeviceAt(ctx.client!, ANALYZER, track);
    const utility = await create("Utility", `${track}/d+`);

    // d+ would be after the analyzer; the result says where it landed.
    expect(utility.path).toBe(`${track}/d${analyzer.split("/d")[1]}`);
    expect((await order()).slice(-2)).toStrictEqual([utility.id, ANALYZER]);

    const first = await create("EQ Eight", `${track}/d0`);

    expect((await order())[0]).toBe(first.id);

    // A second analyzer goes last, after the first.
    const second = await createTestDeviceAt(ctx.client!, ANALYZER, track);

    expect(second).toBe(`${track}/d${(await order()).length - 1}`);

    // A move from the front to d+ stops before the analyzers.
    await call("ppal-update-device", {
      id: first.id,
      toPath: `${track}/d+`,
    });

    expect((await order()).slice(-4)).toStrictEqual([
      utility.id,
      first.id,
      ANALYZER,
      ANALYZER,
    ]);

    // A device added outside Producer Pal: both analyzers, placed through a
    // temp track, still follow their chain and move back to the end.
    const count = (await order()).length;
    const loaded = await fetch(
      `http://127.0.0.1:${String(await resolveRemoteScriptPort())}/load`,
      {
        method: "POST",
        body: JSON.stringify({
          type: "audio-effect",
          name: "Compressor",
          track_index: AUDIO_TRACK,
        }),
      },
    );

    expect(loaded.ok).toBe(true);
    await expect
      .poll(async () => (await order()).slice(-2), { timeout: 10_000 })
      .toStrictEqual([ANALYZER, ANALYZER]);
    expect(await order()).toHaveLength(count + 1);
  });

  // Renamed, not loaded from the 2.7.0 file, which a clean install doesn't have:
  // this shows that a device on a track counts whatever its name, not that the
  // old file's own script still answers or that loading it by name works.
  it("treats one named PPal Listener the same, beside a new one", async () => {
    // A track in the test Set is soloed, so each read opens with a line saying
    // this one isn't in the mix.
    const track = await createBareTrack();

    await addLoop(track);

    const older = await create(ANALYZER, `${track}/d+`);

    await call("ppal-update-device", { id: older.id, name: "PPal Listener" });

    const utility = await create("Utility", `${track}/d+`);

    expect(await deviceOrder(track)).toStrictEqual([utility.id, older.id]);

    await create(ANALYZER, `${track}/d+`);

    const eq = await create("EQ Eight", `${track}/d+`);

    // Neither moves past the other.
    expect(await deviceOrder(track)).toStrictEqual([
      utility.id,
      eq.id,
      older.id,
      ANALYZER,
    ]);

    await expect
      .poll(async () => await readAudio(track), { timeout: 10_000 })
      .toMatch(/^Analyzer has measured nothing yet/m);
    await call("ppal-playback", {
      action: "play-arrangement",
      startTime: "1|1",
      endTime: "3|1",
      loop: false,
    });

    // The first in the chain answers: the one with the old name, which has one
    // after it.
    const read = await readAudio(track);

    expect(read).toMatch(/^bars 1-2 \([\d.]+ s\): pk /m);
    expect(read).toContain("This analyzer isn't last in the chain");
    expect(await deviceOrder(track)).toStrictEqual([
      utility.id,
      eq.id,
      older.id,
      ANALYZER,
    ]);
  });

  it("appends a MIDI effect, a wrapped one and an instrument beside an analyzer", async () => {
    const track = await createBareTrack({ type: "midi" });
    const synth = await create("Operator", track);

    await createTestDeviceAt(ctx.client!, ANALYZER, track);

    // Live puts these in front of the synth, not at the analyzer's index.
    const arp = await create("Arpeggiator", `${track}/d+`);

    expect(await deviceOrder(track)).toStrictEqual([
      arp.id,
      synth.id,
      ANALYZER,
    ]);

    const rack = await call<{ id: string }>("ppal-update-device", {
      id: arp.id,
      wrapInRack: true,
      toPath: `${track}/d+`,
    });

    expect(await deviceOrder(track)).toStrictEqual([
      rack.id,
      synth.id,
      ANALYZER,
    ]);

    // An instrument goes in front of an audio effect the same way.
    const other = await createBareTrack({ type: "midi" });
    const utility = await create("Utility", other);

    await createTestDeviceAt(ctx.client!, ANALYZER, other);

    const instrument = await create("Operator", `${other}/d+`);

    expect(await deviceOrder(other)).toStrictEqual([
      instrument.id,
      utility.id,
      ANALYZER,
    ]);
  });
});
