// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

/**
 * E2E tests for ppal-select tool
 * Tests view state reading, view switching, selection controls,
 * ID auto-detection, slot, devicePath, and openPluginWindow.
 * Uses: e2e-test-set (t8 is the empty MIDI track, t3/d0 is Drift)
 * See: e2e/live-sets/specs/e2e-test-set-spec.md
 *
 * Run with: npm run e2e:mcp -- control/ppal-select
 */
import { describe, expect, it } from "vitest";
import {
  createTestDevice,
  getToolErrorMessage,
  parseAliasedToolResult,
  getToolWarnings,
  isToolError,
  parseToolResult,
  parseToolResultWithWarnings,
  setConfig,
  setupMcpTestContext,
  sleep,
} from "../mcp-test-helpers";
import { liveApi } from "../clip/helpers/arrangement-lane-test-helpers.ts";
import { EMPTY_MIDI_TRACK } from "../e2e-test-set.ts";

const ctx = setupMcpTestContext();

async function select(args: Record<string, unknown>): Promise<SelectResult> {
  return parseToolResult<SelectResult>(
    await ctx.client!.callTool({ name: "ppal-select", arguments: args }),
  );
}

async function createClip(path: string): Promise<string> {
  const result = await ctx.client!.callTool({
    name: "ppal-create-clip",
    arguments: { path, notes: "C3 1|1", length: "1bar" },
  });

  return parseToolResult<{ id: string }>(result).id;
}

/**
 * The arrangement start marker, which only a play-arrangement reports back.
 * @returns Where the next play would begin, in bar|beat
 */
async function arrangementStartTime(): Promise<string | undefined> {
  const playing = parseToolResult<{ startTime?: string }>(
    await ctx.client!.callTool({
      name: "ppal-playback",
      arguments: { action: "play-arrangement" },
    }),
  );

  await ctx.client!.callTool({
    name: "ppal-playback",
    arguments: { action: "stop" },
  });

  return playing.startTime;
}

async function expectRefusal(
  args: Record<string, unknown>,
  message: string,
): Promise<void> {
  const result = await ctx.client!.callTool({
    name: "ppal-select",
    arguments: args,
  });

  expect(isToolError(result), `expected ${JSON.stringify(args)} to fail`).toBe(
    true,
  );
  expect(getToolErrorMessage(result)).toContain(message);
}

describe("ppal-select", () => {
  it("reads the current state with no arguments", async () => {
    expect((await select({})).view).toBeDefined();
  });

  it("switches views, and a view-only change returns only the view", async () => {
    expect((await select({ view: "session" })).view).toBe("session");

    const arrangement = await select({ view: "arrangement" });

    expect(arrangement.view).toBe("arrangement");
    expect(arrangement.selectedTrack).toBeUndefined();
    expect(arrangement.selectedScene).toBeUndefined();
  });

  it("selects regular, return and master tracks", async () => {
    const regular = await select({ path: "t0" });

    expect(regular.selectedTrack!.type).toBe("midi");
    expect(regular.selectedTrack!.path).toBe("t0");
    expect(regular.selectedTrack!.id).toBeDefined();

    const returnTrack = await select({ path: "rt0" });

    expect(returnTrack.selectedTrack!.path).toBe("rt0");

    const master = await select({ path: "mt" });

    expect(master.selectedTrack!.path).toBe("mt");
  });

  it("selects a scene by path, switching to session view for it", async () => {
    const scene = await select({ path: "s0" });

    expect(scene.selectedScene!.path).toBe("s0");
    expect(scene.selectedScene!.id).toBeDefined();
    expect(scene.view).toBe("session");
  });

  it("selects a track by id, spelled the way a model guesses it", async () => {
    // "trackId" is a permanent alias that folds onto id, so the type still
    // comes from the object — this checks the select and the steer.
    const trackId = (await select({ path: "t0" })).selectedTrack!.id;
    const result = await ctx.client!.callTool({
      name: "ppal-select",
      arguments: { trackId: `id ${trackId}` },
    });
    const byId = parseAliasedToolResult<SelectResult>(result, "trackId", "id");

    expect(byId.selectedTrack!.id).toBe(trackId);
  });

  // The aliases are the only way to name two objects by id at once, and reading
  // just the first used to drop the rest while the migration notice said every
  // one had been honored. Live is read back: the response naming both is not
  // proof both landed.
  it("selects a track and a scene named by separate id aliases", async () => {
    const trackId = (await select({ path: "t2" })).selectedTrack!.id;
    const sceneId = (await select({ path: "s1" })).selectedScene!.id;

    await select({ path: "t0" });
    await select({ path: "s0" });

    const { data, warnings } = parseToolResultWithWarnings<SelectResult>(
      await ctx.client!.callTool({
        name: "ppal-select",
        arguments: { trackId: `id ${trackId}`, sceneId: `id ${sceneId}` },
      }),
    );

    expect(data.selectedTrack!.id).toBe(trackId);
    expect(data.selectedScene!.id).toBe(sceneId);
    // Aliases onto one canonical are named in a single steer, and that steer
    // says the value was honored — which is only true now both are.
    expect(warnings).toStrictEqual([
      'WARNING: "trackId", "sceneId" accepted as fallbacks; "id" names one object, so keep them as they are for several',
    ]);

    const state = await select({});

    expect(state.selectedTrack!.id).toBe(trackId);
    expect(state.selectedScene!.id).toBe(sceneId);
  });

  // Each of these writes the other's selection as a side effect, so honoring
  // both would report one object while Live sits on another.
  it("refuses two ids Live can't hold selected at once", async () => {
    const trackId = (await select({ path: "t2" })).selectedTrack!.id;
    const sceneId = (await select({ path: "s1" })).selectedScene!.id;
    // t0/s0 "Beat" is on neither of those.
    const clipId = (await select({ path: "t0/s0" })).selectedClip!.id;
    const padId = (await select({ path: "t0/d0/pC1" })).selectedDrumPad!.id;
    const driftId = (await select({ path: "t3/d0" })).selectedDevice!.id;

    await expectRefusal(
      { trackId: `id ${trackId}`, clipId: `id ${clipId}` },
      "trackId and clipId name different tracks",
    );
    await expectRefusal(
      { sceneId: `id ${sceneId}`, clipId: `id ${clipId}` },
      "sceneId and clipId name different scenes",
    );
    await expectRefusal(
      { id: `id ${padId}`, deviceId: `id ${driftId}` },
      "deviceId and id name different devices",
    );
    const otherTrackId = (await select({ path: "t0" })).selectedTrack!.id;

    await expectRefusal(
      { id: `id ${trackId}`, trackId: `id ${otherTrackId}` },
      "id and trackId name different tracks",
    );
  });

  // A drum pad and the rack it sits in are one selection, not two, so the
  // deviceId that names that rack is the one pairing select allows. (A pad
  // *path* beside any deviceId is refused before this: id and path never name
  // a device together.)
  it("takes a deviceId naming the rack a pad sits in", async () => {
    const padId = (await select({ path: "t0/d0/pC1" })).selectedDrumPad!.id;
    const rackId = (await select({ path: "t0/d0" })).selectedDevice!.id;
    const { data } = parseToolResultWithWarnings<SelectResult>(
      await ctx.client!.callTool({
        name: "ppal-select",
        arguments: { id: `id ${padId}`, deviceId: `id ${rackId}` },
      }),
    );

    expect(data.selectedDrumPad!.path).toBe("t0/d0/pC1");
  });

  it("selects a clip by id and by slot path", async () => {
    const clipId = await createClip(`t${EMPTY_MIDI_TRACK}/s0`);

    const byId = await select({ id: `id ${clipId}` });

    expect(byId.selectedClip!.id).toBe(clipId);
    expect(byId.selectedClip!.path).toBe(`t${EMPTY_MIDI_TRACK}/s0`);

    const bySlot = await select({ path: `t${EMPTY_MIDI_TRACK}/s0` });

    expect(bySlot.selectedClip!.path).toBe(`t${EMPTY_MIDI_TRACK}/s0`);
  });

  it("infers the view from a clip's own location when none is requested", async () => {
    const sessionClipId = await createClip(`t${EMPTY_MIDI_TRACK}/s0`);
    const arrangementClipId = await createClip(`t${EMPTY_MIDI_TRACK}[5|1]`);

    await select({ view: "arrangement" });
    expect((await select({ id: `id ${sessionClipId}` })).view).toBe("session");

    await select({ view: "session" });
    expect((await select({ id: `id ${arrangementClipId}` })).view).toBe(
      "arrangement",
    );
  });

  it("keeps an explicit view even when it conflicts with the clip's own", async () => {
    const clipId = await createClip(`t${EMPTY_MIDI_TRACK}/s0`);

    const result = await select({ id: `id ${clipId}`, view: "arrangement" });

    expect(result.view).toBe("arrangement");
    expect(result.selectedClip!.id).toBe(clipId);
  });

  // A spot on the timeline is a target of its own: the start marker goes there,
  // and the clip covering it comes along.
  it("selects an arrangement position and the clip covering it", async () => {
    const clipId = await createClip(`t${EMPTY_MIDI_TRACK}[5|1]`);

    await select({ view: "session" });

    const result = await select({ path: `t${EMPTY_MIDI_TRACK}[5|1]` });

    expect(result.view).toBe("arrangement");
    expect(result.selectedTrack!.path).toBe(`t${EMPTY_MIDI_TRACK}`);
    expect(result.selectedClip).toStrictEqual({
      id: clipId,
      path: `t${EMPTY_MIDI_TRACK}[5|1]`,
    });
    expect(await arrangementStartTime()).toBe("5|1");

    // The clip covers bar 5 beat 3 too, so the same clip answers from inside it.
    const inside = await select({ path: `t${EMPTY_MIDI_TRACK}[5|3]` });

    expect(inside.selectedClip!.id).toBe(clipId);
  });

  // An empty spot is a success, not a near miss — the marker is the point of
  // the call. parseToolResult throws on any warning, so this also proves none.
  it("moves the start marker where no clip is, and reports no clip", async () => {
    const result = await select({ path: `t${EMPTY_MIDI_TRACK}[33|1]` });

    expect(result.view).toBe("arrangement");
    expect(result.selectedTrack!.path).toBe(`t${EMPTY_MIDI_TRACK}`);
    expect(result.selectedClip).toBeUndefined();
    expect(await arrangementStartTime()).toBe("33|1");
  });

  // A lane the track doesn't have holds no clip, so the empty result would
  // otherwise read as "nothing recorded there". The spot itself is still a
  // target, so the call lands and its result says what it couldn't reach.
  it("says so on the result for a take lane the track doesn't have, and still moves the marker", async () => {
    const { data, warnings } = parseToolResultWithWarnings<SelectResult>(
      await ctx.client!.callTool({
        name: "ppal-select",
        arguments: { path: `t${EMPTY_MIDI_TRACK}/l9[17|1]` },
      }),
    );

    expect(data.view).toBe("arrangement");
    expect(data.selectedTrack!.path).toBe(`t${EMPTY_MIDI_TRACK}`);
    expect(data.selectedClip).toBeUndefined();
    expect(data.detail).toBe(
      `take lane "l9" does not exist on track "t${EMPTY_MIDI_TRACK}"; ` +
        "selected the track and moved the start marker to 17|1",
    );
    // About the target, so it is the result's to say and nothing warns it.
    expect(warnings).toStrictEqual([]);
    expect(await arrangementStartTime()).toBe("17|1");
  });

  // Live ignores a start position past song_length without a word.
  it("says the start marker didn't move past the end of the song, and still selects the track", async () => {
    // The config resets before each test, which hides ppal-live-api.
    await setConfig({ liveApiEnabled: true });
    await sleep(50);
    await select({ path: "t0[3|1]" });

    const { results } = await liveApi(ctx.client!, "live_set", [
      { type: "get-property", property: "song_length" },
    ]);
    const pastEnd = `${Math.ceil((results[0] as number) / 4) + 2}|1`;
    const notMoved = `the start marker did not move to ${pastEnd}, past the end of the song; it is at 3|1`;

    const result = await select({ path: `t${EMPTY_MIDI_TRACK}[${pastEnd}]` });

    expect(result.view).toBe("arrangement");
    expect(result.selectedTrack!.path).toBe(`t${EMPTY_MIDI_TRACK}`);
    expect(result.detail).toBe(notMoved);

    const noLane = await select({
      path: `t${EMPTY_MIDI_TRACK}/l9[${pastEnd}]`,
    });

    expect(noLane.detail).toBe(
      `take lane "l9" does not exist on track "t${EMPTY_MIDI_TRACK}"; ` +
        `selected the track, but ${notMoved}`,
    );
    expect(await arrangementStartTime()).toBe("3|1");
  });

  // A blank one reads as unset, so the other carries the call — but nothing in
  // the result would say what the caller sent was dropped.
  it("warns once when a blank id or path rides along with the one that names the selection", async () => {
    const blankId = parseToolResultWithWarnings<SelectResult>(
      await ctx.client!.callTool({
        name: "ppal-select",
        arguments: { id: "   ", path: "t0" },
      }),
    );

    expect(blankId.data.selectedTrack!.path).toBe("t0");
    expect(blankId.warnings).toStrictEqual([
      'WARNING: blank id ignored: "path" names the selection',
    ]);

    const trackId = blankId.data.selectedTrack!.id;
    const blankPath = parseToolResultWithWarnings<SelectResult>(
      await ctx.client!.callTool({
        name: "ppal-select",
        arguments: { id: `id ${trackId}`, path: "" },
      }),
    );

    expect(blankPath.data.selectedTrack!.id).toBe(trackId);
    expect(blankPath.warnings).toStrictEqual([
      'WARNING: blank path ignored: "id" names the selection',
    ]);
  });

  it("refuses a position that names no lane, and a lane with no position", async () => {
    await expectRefusal({ path: "[5|1]" }, "a song position with no lane");
    await expectRefusal(
      { path: `t${EMPTY_MIDI_TRACK}/l0` },
      "a take lane is not selectable",
    );
  });

  it("selects a device by id and by path", async () => {
    const deviceId = await createTestDevice(ctx.client!, "Compressor", "t0");

    const byId = await select({ id: `id ${deviceId}` });

    expect(byId.selectedDevice!.id).toBe(deviceId);
    expect(byId.selectedDevice!.path).toBeDefined();

    const byPath = await select({ path: "t0/d0" });

    expect(byPath.selectedDevice!.path).toBe("t0/d0");
  });

  // Live's own device selection leaves another track on screen.
  it.each([
    ["t1/d0", "t1", "t1/d0"],
    ["t1/d0/c0/d1", "t1", "t1/d0/c0/d1"],
    ["t1/d0/c0", "t1", "t1/d0"],
    ["t0/d0/pC1", "t0", "t0/d0"],
    ["rt0/d0", "rt0", "rt0/d0"],
    ["mt/d0", "mt", "mt/d0"],
  ])("shows the track %s is on", async (path, trackPath, devicePath) => {
    await select({ path: `t${EMPTY_MIDI_TRACK}` });
    await select({ path });

    const state = await select({});

    expect(state.selectedTrack!.path).toBe(trackPath);
    expect(state.selectedDevice!.path).toBe(devicePath);
  });

  // Live ignored the second track selection when the clip's own track was
  // never selected.
  it("goes back to a track after an arrangement clip elsewhere", async () => {
    const clipId = await createClip(`t${EMPTY_MIDI_TRACK}[5|1]`);

    await select({ path: "t1/d0" });
    await select({ id: `id ${clipId}` });
    expect((await select({})).selectedTrack!.path).toBe(`t${EMPTY_MIDI_TRACK}`);

    await select({ path: "t1/d0" });
    expect((await select({})).selectedTrack!.path).toBe("t1");
  });

  it("selects a scene by id", async () => {
    const sceneId = (await select({ path: "s0" })).selectedScene!.id;
    const byId = await select({ id: `id ${sceneId}` });

    expect(byId.selectedScene!.id).toBe(sceneId);
  });

  it("refuses a target that isn't there, in the same words either way", async () => {
    await expectRefusal({ id: "id 999999" }, "does not exist");
    await expectRefusal({ path: "t99" }, 'no track at "t99"');
    await expectRefusal({ trackIndex: 99 }, 'no track at "t99"');
    await expectRefusal(
      { trackIndex: 99, trackType: "return" },
      'no track at "rt99"',
    );
    await expectRefusal({ path: "s99" }, 'no scene at "s99"');
    await expectRefusal({ sceneIndex: 99 }, 'no scene at "s99"');
    await expectRefusal({ path: "t0/s99" }, 'no scene at "s99"');
    await expectRefusal({ path: "t0/d99" }, 'no device at "t0/d99"');
  });

  it("refuses a path sent with trackIndex or sceneIndex, even one that agrees", async () => {
    await expectRefusal(
      { path: "t0/s0", trackIndex: 0, sceneIndex: 0 },
      "path names the target on its own - don't send trackIndex or sceneIndex with it",
    );
    await expectRefusal(
      { path: "s1", sceneIndex: 1 },
      "path names the target on its own - don't send sceneIndex with it",
    );
    await expectRefusal(
      { path: "t1", trackIndex: 2 },
      "path names the target on its own - don't send trackIndex with it",
    );
  });

  it("refuses the deprecated slot and devicePath sent with an index", async () => {
    await expectRefusal(
      { slot: "0/0", trackIndex: 0, sceneIndex: 0 },
      "slot names the target on its own - don't send trackIndex or sceneIndex with it",
    );
    await expectRefusal(
      { devicePath: "t3/d0", trackIndex: 3 },
      "devicePath names the target on its own - don't send trackIndex with it",
    );
  });

  it("changes nothing when the select is refused", async () => {
    // A scene selection would have switched to session view before it ever
    // looked for the scene.
    await select({ view: "arrangement" });
    await expectRefusal({ sceneIndex: 99 }, 'no scene at "s99"');

    expect((await select({})).view).toBe("arrangement");
  });

  // The deprecated devicePath naming a chain was rejected only after the view
  // had already switched.
  it("refuses a devicePath that names a chain, leaving the view alone", async () => {
    await select({ view: "session" });
    await expectRefusal(
      { devicePath: "t7/d0/c0", view: "arrangement" },
      'devicePath "t7/d0/c0" does not resolve to a device',
    );

    expect((await select({})).view).toBe("session");
  });

  // The success path needs a VST/AU installed, which no machine is guaranteed
  // to have, so only the two refusals are covered here.
  it("warns when openPluginWindow names nothing to open", async () => {
    const result = await ctx.client!.callTool({
      name: "ppal-select",
      arguments: { openPluginWindow: true },
    });

    expect(getToolWarnings(result).join("\n")).toContain(
      "openPluginWindow ignored: it needs a plug-in device",
    );
  });

  it("says on the device's entry that openPluginWindow did nothing", async () => {
    const result = await ctx.client!.callTool({
      name: "ppal-select",
      arguments: { path: "t3/d0", openPluginWindow: true },
    });
    const selected = parseToolResult<SelectResult>(result).selectedDevice;

    // It's about the one device, so the entry carries it, not a warning.
    expect(selected?.path).toBe("t3/d0");
    expect(selected?.detail).toBe(
      "openPluginWindow ignored: not a plug-in (VST/AU)",
    );
    expect(getToolWarnings(result)).toStrictEqual([]);
  });

  // Every other tool takes a comma-separated list, so a model sends one here.
  it("refuses a list of paths, saying select takes one target", async () => {
    await expectRefusal(
      { path: `t${EMPTY_MIDI_TRACK},t0` },
      "select takes one target per call (Live holds one selection)",
    );
  });

  it("refuses a list of ids the same way, under any spelling", async () => {
    const first = (await select({ path: "t0" })).selectedTrack!.id;
    const second = (await select({ path: `t${EMPTY_MIDI_TRACK}` }))
      .selectedTrack!.id;

    await expectRefusal(
      { id: `id ${first},id ${second}` },
      "select takes one target per call (Live holds one selection)",
    );
    await expectRefusal(
      { trackId: `id ${first},id ${second}` },
      "select takes one target per call (Live holds one selection)",
    );
  });

  it("sends an s+ path to the tool that takes it", async () => {
    const result = await ctx.client!.callTool({
      name: "ppal-select",
      arguments: { path: "s+" },
    });

    expect(isToolError(result)).toBe(true);
    expect(getToolErrorMessage(result)).toContain(
      '"s+" adds a scene, which only ppal-create-scene does; ' +
        "select names something that exists",
    );
  });
});

interface SelectResult {
  view?: string;
  /** What the call couldn't reach when it still did the rest */
  detail?: string;
  selectedTrack?: {
    id: string;
    path: string;
    // Only a regular track reports its signal type; "rt0"/"mt" already say what
    // a return or the main track carries. See trackTypeField.
    type?: string;
  };
  selectedScene?: {
    id: string;
    path: string;
  };
  selectedClip?: {
    id: string;
    path?: string;
  };
  selectedDevice?: {
    id: string;
    path: string;
    detail?: string;
  };
  selectedDrumPad?: {
    id: string;
    path: string;
  };
}
