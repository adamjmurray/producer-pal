// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, utimesSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { readAls } from "../../../examples/skills/ableton-read-als/read-als.mjs";
import {
  SILENCE,
  SIX_EIGHT,
  THREE_FOUR,
  envelope,
  lanes,
  read,
  record,
  track,
  useFolder,
  volumeSet,
  writeSet,
  type Event,
  type Result,
} from "./read-als-automation-test-helpers.ts";

const SCRIPT = fileURLToPath(
  new URL(
    "../../../examples/skills/ableton-read-als/read-als.mjs",
    import.meta.url,
  ),
);

let dir: string;

beforeAll(() => {
  dir = mkdtempSync(path.join(tmpdir(), "read-als-automation-"));
  useFolder(dir);
});

afterAll(() => {
  rmSync(dir, { recursive: true, force: true });
});

describe("readAls automation", () => {
  it("leaves automation off a track with no lanes, but says it was read", () => {
    const set = read(writeSet([track("Keys")]));

    expect(set.tracks[0]).not.toHaveProperty("automation");
    // The tempo and time signature envelopes hold only the Set's values.
    expect(set.mainTrack).not.toHaveProperty("automation");
    expect(set.automationNote).toBeDefined();
    expect(set.automationError).toBeUndefined();
  });

  it("says the data is as of the last save, with the file's modified time", () => {
    const file = volumeSet([[0, 1]]);
    const modified = new Date("2026-03-04T05:06:07.000Z");

    utimesSync(file, modified, modified);

    expect(read(file).automationNote).toBe(
      "Automation is as of the last save, not what is open in Live now: unsaved changes are missing. File last modified 2026-03-04T05:06:07.000Z (a copy or sync can change this time).",
    );
    expect((readAls(file, { include: ["all"] }) as Result).automationNote).toBe(
      read(file).automationNote,
    );
  });

  it("adds nothing to a read that doesn't ask for it", () => {
    const set = readAls(writeSet([track("Keys")])) as Result;

    expect(set.automationNote).toBeUndefined();
    expect(set.mainTrack.automation).toBeUndefined();
  });

  it("reads volume in dB, pan, and sends named after their return tracks", () => {
    const sends = `<Sends><TrackSendHolder>${record("Send", 3)}</TrackSendHolder></Sends>`;
    const file = writeSet([
      track("Keys", {
        mixer: record("Volume", 1) + record("Pan", 2) + sends,
        envelopes: [
          envelope(1, 1, [
            [0, 0.251188606],
            [4, SILENCE],
          ]),
          envelope(2, 0, [[0, -0.5]]),
          envelope(3, SILENCE, [[0, 0.1000001132]]),
        ],
      }),
      track("Space", { tag: "ReturnTrack" }),
    ]);

    expect(lanes(file)).toStrictEqual([
      {
        parameter: "Volume",
        unit: "dB",
        before: { value: 0 },
        points: [
          { at: "1|1", value: -12 },
          { at: "2|1", value: "-inf" },
        ],
      },
      {
        parameter: "Pan",
        before: { value: 0 },
        points: [{ at: "1|1", value: -0.5 }],
      },
      {
        parameter: "Send",
        to: "Space",
        unit: "dB",
        before: { value: "-inf" },
        points: [{ at: "1|1", value: -20 }],
      },
    ]);
  });

  it("reads the lanes of group, member and return tracks", () => {
    const mixer = record("Volume", 1);
    const lane = [envelope(1, 1, [[0, 1]])];
    const set = read(
      writeSet([
        track("Band", { tag: "GroupTrack", mixer, envelopes: lane }),
        track("Keys", {
          extra: '<TrackGroupId Value="4" />',
          mixer,
          envelopes: lane,
        }),
        track("Space", { tag: "ReturnTrack", mixer, envelopes: lane }),
      ]),
    );

    expect(set.tracks.map((t) => t.automation?.length)).toStrictEqual([
      1, 1, 1,
    ]);
    expect(set.tracks[1]?.group).toBe("Band");
  });

  it.each([
    // [bars, value before, points inside, next]
    ["3-4", "2|1", ["3|1", "4|4"], "5|1"],
    ["5", "4|4", ["5|1"], "7|1"],
    ["6", "5|1", [], "7|1"],
    ["9-12", "7|1", [], undefined],
  ])("cuts a lane to bars %s", (bars, before, inside, next) => {
    // Points at 2|1, 3|1, 4|4, 5|1 and 7|1.
    const file = volumeSet([
      [4, 1],
      [8, 1],
      [15, 1],
      [16, 1],
      [24, 1],
    ]);
    const [lane] = lanes(file, { bars });

    expect(lane?.before.at).toBe(before);
    expect(lane?.points.map((p) => p.at)).toStrictEqual(inside);
    expect(lane?.next?.at).toBe(next);
  });

  it("places a point stored before the song starts in bar 0", () => {
    const [lane] = lanes(volumeSet([[-1, 1]]));

    expect(lane?.before).toStrictEqual({ at: "0|4", value: 0 });
    expect(lane?.points).toStrictEqual([]);
  });

  it("gives the value held before the first point", () => {
    const file = volumeSet([[32, 1]], 0.251188606);
    const [lane] = lanes(file, { bars: "1-4" });

    expect(lane).toStrictEqual({
      parameter: "Volume",
      unit: "dB",
      before: { value: -12 },
      points: [],
      next: { at: "9|1", value: 0 },
    });
  });

  it("keeps a jump's two points in file order, and curves on their start", () => {
    const file = volumeSet([
      [4, 1, [0.0390625, 0.8828125, 0.1171875, 0.9609375]],
      [8, SILENCE],
      [8, 1],
    ]);

    expect(lanes(file)[0]?.points).toStrictEqual([
      { at: "2|1", value: 0, curve: [0.0391, 0.8828, 0.1172, 0.9609] },
      { at: "3|1", value: "-inf" },
      { at: "3|1", value: 0 },
    ]);
  });

  it("reads tempo and time signature lanes, and numbers bars by them", () => {
    // Bars 1-2 in 4/4, bars 3-4 in 3/4 from beat 8, then 6/8 from beat 14.
    const meter: Event[] = [
      [8, THREE_FOUR],
      [14, SIX_EIGHT],
    ];
    const file = writeSet(
      [
        track("Keys", {
          mixer: record("Volume", 1),
          envelopes: [
            envelope(1, 1, [
              [11, 1],
              [15.5, 1],
              [16.999999999, 1],
              [20, 1],
            ]),
          ],
        }),
      ],
      {
        meter,
        tempo: [
          [0, 120],
          [8, 90.5],
        ],
      },
    );
    const set = read(file);

    expect(set.mainTrack.automation).toStrictEqual([
      {
        parameter: "Tempo",
        unit: "BPM",
        before: { value: 120 },
        points: [
          { at: "1|1", value: 120 },
          { at: "3|1", value: 90.5 },
        ],
      },
      {
        parameter: "Time Signature",
        stepped: true,
        before: { value: "4/4" },
        points: [
          { at: "3|1", value: "3/4" },
          { at: "5|1", value: "6/8" },
        ],
      },
    ]);
    // In 6/8 a beat is an eighth, and a time a hair short of a bar line
    // reads as the bar line.
    expect(
      set.tracks[0]?.automation?.[0]?.points.map((p) => p.at),
    ).toStrictEqual(["4|1", "5|4", "6|1", "7|1"]);
    expect(
      lanes(file, { bars: "5-6" })[0]?.points.map((p) => p.at),
    ).toStrictEqual(["5|4", "6|1"]);
    // The point a hair short of bar 6 belongs to bar 6.
    expect(
      lanes(file, { bars: "6" })[0]?.points.map((p) => p.at),
    ).toStrictEqual(["6|1"]);
  });

  it("takes a time signature set at the start of the song", () => {
    const file = writeSet(
      [
        track("Keys", {
          mixer: record("Volume", 1),
          envelopes: [envelope(1, 1, [[3, 1]])],
        }),
      ],
      { meter: [[0, THREE_FOUR]] },
    );

    expect(lanes(file)[0]?.points[0]?.at).toBe("2|1");
  });

  it("reads device switches, parameters and Max for Live choices", () => {
    const eq = `<Eq8 Id="0"><LastPresetRef><Value><Copy>${record("On", 9)}</Copy></Value></LastPresetRef>
      ${record("On", 1)}
      <Bands.0><ParameterA>${record("Freq", 2)}</ParameterA></Bands.0></Eq8>`;
    // The preset (a folder for a stock device) and the source come first.
    // Only PatchSlot's file is the device.
    const folder = '<FileRef><Path Value="/devices/MIDI Effects" /></FileRef>';
    const max = `<MxDeviceMidiEffect Id="1">
      <LastPresetRef><Value><AbletonDefaultPresetRef>${folder}</AbletonDefaultPresetRef></Value></LastPresetRef>
      <UserName Value="" />
      <SourceContext><Value><BranchSourceContext><OriginalFileRef><FileRef><Path Value="/pack/Original Seq.amxd" /></FileRef></OriginalFileRef></BranchSourceContext></Value></SourceContext>
      <PatchSlot><Value><MxPatchRef><FileRef><Path Value="/devices/Gate Seq.amxd" /></FileRef></MxPatchRef></Value></PatchSlot>
      <ParameterList><ParameterList>
        <MxDEnumParameter Id="0"><Name Value="Mode" />
          <Timeable><AutomationTarget Id="3" /></Timeable>
          <Names><Name Id="0"><Name Value="off" /></Name><Name Id="1"><Name Value="on" /></Name></Names>
        </MxDEnumParameter>
        <MxDFloatParameter Id="1"><Name Value="Rate" /><MinValue Value="0" /><MaxValue Value="4" />
          <Timeable><AutomationTarget Id="4" /></Timeable>
        </MxDFloatParameter>
      </ParameterList></ParameterList>
    </MxDeviceMidiEffect>`;
    const file = writeSet([
      track("Keys", {
        devices: max + eq + `<Eq8 Id="6">${record("On", 5)}</Eq8>`,
        envelopes: [
          envelope(1, true, [[4, false]], "BoolEvent"),
          envelope(2, 100, [[4, 2500]]),
          envelope(3, 0, [[4, 1]], "EnumEvent"),
          envelope(4, 1, [[4, 2]]),
          envelope(5, true, [[4, false]], "BoolEvent"),
        ],
      }),
    ]);

    expect(lanes(file)).toStrictEqual([
      {
        device: "Eq8",
        parameter: "Device On",
        stepped: true,
        before: { value: true },
        points: [{ at: "2|1", value: false }],
      },
      {
        device: "Eq8",
        parameter: "Bands.0.ParameterA.Freq",
        before: { value: 100 },
        points: [{ at: "2|1", value: 2500 }],
      },
      {
        device: "Gate Seq",
        parameter: "Mode",
        values: ["off", "on"],
        stepped: true,
        before: { value: 0 },
        points: [{ at: "2|1", value: 1 }],
      },
      {
        device: "Gate Seq",
        parameter: "Rate",
        before: { value: 1 },
        points: [{ at: "2|1", value: 2 }],
      },
      {
        device: "Eq8 (2)",
        parameter: "Device On",
        stepped: true,
        before: { value: true },
        points: [{ at: "2|1", value: false }],
      },
    ]);
  });

  it("shows only the new value where a switch changes", () => {
    // Live stores each change as the old value then the new, at one time.
    const file = writeSet([
      track("Keys", {
        mixer: record("Speaker", 1),
        envelopes: [
          envelope(
            1,
            true,
            [
              [8, true],
              [8, false],
              [16, false],
              [16, true],
            ],
            "BoolEvent",
          ),
        ],
      }),
    ]);

    expect(lanes(file)[0]?.points).toStrictEqual([
      { at: "3|1", value: false },
      { at: "5|1", value: true },
    ]);
    expect(lanes(file, { bars: "1-2" })[0]?.next).toStrictEqual({
      at: "3|1",
      value: false,
    });
  });

  it("names rack macros, chain mixers and nested devices", () => {
    const inner = `<AudioEffectGroupDevice Id="0"><UserName Value="Inner" />
      <MacroControls><MacroControls.0><AutomationTarget Id="7" /></MacroControls.0></MacroControls>
      <MacroDisplayNames.0 Value="Tone" />
      <ChainSelector><Timeable><AutomationTarget Id="8" /></Timeable></ChainSelector>
      <Branches />
    </AudioEffectGroupDevice>`;
    const rack = `<DrumGroupDevice Id="0">
      ${record("MacroControls.1", 1)}
      <Branches><DrumBranch><Name><EffectiveName Value="Kick" /></Name>
        <DeviceChain><MidiToAudioDeviceChain><Devices>
          <OriginalSimpler Id="0">${record("VolumeAndPan", 2)}</OriginalSimpler>${inner}
        </Devices></MidiToAudioDeviceChain></DeviceChain>
        <MixerDevice>${record("Speaker", 3)}${record("Volume", 4)}
          ${record("Panorama", 5)}
          <SendInfos><AudioBranchSendInfo>${record("Send", 6)}</AudioBranchSendInfo></SendInfos>
        </MixerDevice>
      </DrumBranch></Branches>
    </DrumGroupDevice>`;
    const file = writeSet([
      track("Drums", {
        devices: rack,
        envelopes: [1, 2, 3, 4, 5, 6, 7, 8].map((target) =>
          envelope(target, 1, [[0, 1]]),
        ),
      }),
    ]);
    const pad = "DrumGroupDevice > Kick";

    expect(
      lanes(file).map(({ device, parameter, unit }) => [
        device,
        parameter,
        unit,
      ]),
    ).toStrictEqual([
      ["DrumGroupDevice", "Macro 2", undefined],
      [`${pad} > OriginalSimpler`, "VolumeAndPan", undefined],
      [pad, "Chain On", undefined],
      [pad, "Volume", "dB"],
      [pad, "Pan", undefined],
      [pad, "Send 1", "dB"],
      [`${pad} > Inner`, "Tone", undefined],
      [`${pad} > Inner`, "ChainSelector", undefined],
    ]);
  });

  it("reads plug-in parameters, named or not, and unknown targets", () => {
    const slot = (id: number, name: string, target: number): string =>
      `<PluginFloatParameter Id="${id}"><ParameterName Value="${name}" />
        ${record("ParameterValue", target)}</PluginFloatParameter>`;
    const plugin = `<PluginDevice Id="0">
      <PluginDesc><Vst3PluginInfo><Name Value="Synth" /></Vst3PluginInfo></PluginDesc>
      <ParameterList>${slot(0, "Gain", 1)}${slot(1, "", 2)}${slot(2, "Gain", 3)}</ParameterList>
    </PluginDevice>`;
    const file = writeSet([
      track("Keys", {
        devices: plugin,
        envelopes: [1, 2, 3, 99].map((target) =>
          envelope(target, 0, [[0, 6.2]]),
        ),
      }),
    ]);

    expect(
      lanes(file).map(({ device, parameter }) => [device, parameter]),
    ).toStrictEqual([
      ["Synth", "Gain"],
      ["Synth", "unnamed plug-in parameter (slot 1)"],
      ["Synth", "Gain (2)"],
      [undefined, "unknown parameter (target 99)"],
    ]);
  });

  it("names a VST2 plug-in, which the file calls PlugName", () => {
    const file = writeSet([
      track("Keys", {
        devices: `<PluginDevice Id="0">
          <PluginDesc><VstPluginInfo><PlugName Value="Verb" /></VstPluginInfo></PluginDesc>
          ${record("On", 1)}
        </PluginDevice>`,
        envelopes: [envelope(1, true, [[0, false]], "BoolEvent")],
      }),
    ]);

    expect(lanes(file)[0]?.device).toBe("Verb");
  });

  it.each([
    [
      "two devices share",
      `<Eq8 Id="0">${record("On", 1)}</Eq8><Echo Id="1">${record("On", 1)}</Echo>`,
    ],
    [
      "a record and one nested in it share",
      `<Eq8 Id="0"><Band><AutomationTarget Id="1" />${record("Gain", 1)}</Band></Eq8>`,
    ],
    [
      "a device and a copy in its preset share",
      `<Eq8 Id="0">${record("On", 1)}<LastPresetRef>${record("On", 1)}</LastPresetRef></Eq8>`,
    ],
    [
      "only a preset copy has",
      `<Eq8 Id="0"><SourceContext>${record("On", 1)}</SourceContext></Eq8>`,
    ],
    [
      "a device itself holds, with nothing to name it by,",
      '<Eq8 Id="0"><AutomationTarget Id="1" /></Eq8>',
    ],
  ])("leaves a target that %s unnamed", (_, devices) => {
    const file = writeSet([
      track("Keys", { devices, envelopes: [envelope(1, 0, [[0, 1]])] }),
    ]);

    expect(lanes(file)).toStrictEqual([
      {
        parameter: "unknown parameter (target 1)",
        before: { value: 0 },
        points: [{ at: "1|1", value: 1 }],
      },
    ]);
  });

  it("names a record and the record nested in it apart", () => {
    const file = writeSet([
      track("Keys", {
        devices: `<Eq8 Id="0"><Band><AutomationTarget Id="1" />${record("Gain", 2)}</Band></Eq8>`,
        envelopes: [1, 2].map((target) => envelope(target, 0, [[0, 1]])),
      }),
    ]);

    expect(lanes(file).map((lane) => lane.parameter)).toStrictEqual([
      "Band",
      "Band.Gain",
    ]);
  });

  it("names nothing outside the track's mixer and devices", () => {
    const file = writeSet([
      track("Keys", {
        extra: `<MainSequencer>${record("On", 1)}</MainSequencer>`,
        mixer: record("Volume", 2),
        devices: `<Eq8 Id="0">${record("On", 2)}</Eq8>`,
        envelopes: [1, 2].map((target) => envelope(target, 1, [[0, 1]])),
      }),
    ]);

    // Id 2 is on both the fader and a device, so neither claims it.
    expect(lanes(file).map((lane) => lane.parameter)).toStrictEqual([
      "unknown parameter (target 1)",
      "unknown parameter (target 2)",
    ]);
  });

  it("numbers a send instead of naming it when the returns don't match", () => {
    const sends = `<Sends><TrackSendHolder>${record("Send", 1)}</TrackSendHolder></Sends>`;
    const file = writeSet([
      track("Keys", {
        mixer: sends,
        envelopes: [envelope(1, 1, [[0, 1]])],
      }),
      track("Space", { tag: "ReturnTrack" }),
      track("Echoes", { tag: "ReturnTrack" }),
    ]);
    const [lane] = lanes(file);

    expect(lane?.parameter).toBe("Send 1");
    expect(lane?.to).toBeUndefined();
  });

  it("says the opening value is unknown when the file leaves it out", () => {
    const file = writeSet([
      track("Keys", {
        mixer: record("Volume", 1) + record("Speaker", 2),
        envelopes: [
          envelope(1, null, [
            [8, 1],
            [16, SILENCE],
          ]),
          envelope(2, null, [[8, false]], "BoolEvent"),
        ],
      }),
    ]);

    expect(lanes(file).map((lane) => lane.before)).toStrictEqual([
      { value: "unknown" },
      { value: "unknown" },
    ]);
    // A point ahead of the range is still there to report.
    expect(lanes(file, { bars: "4" })[0]?.before).toStrictEqual({
      at: "3|1",
      value: 0,
    });
  });

  it("reads the rest of a Set whose bars can't be numbered", () => {
    const file = writeSet(
      [
        track("Keys", {
          devices: `<Eq8 Id="0">${record("On", 1)}</Eq8>`,
          envelopes: [envelope(1, true, [[4, false]], "BoolEvent")],
        }),
      ],
      { meterOpening: null, meter: [[8, THREE_FOUR]] },
    );
    const set = readAls(file, { include: ["all"] }) as Result & {
      tracks: { devices: { type: string }[] }[];
    };

    expect(set.automationError).toBe(
      "Automation not read: the file doesn't say the opening time signature, so bars can't be numbered.",
    );
    expect(set.automationNote).toBeUndefined();
    expect(set.tracks[0]).not.toHaveProperty("automation");
    expect(set.mainTrack).not.toHaveProperty("automation");
    expect(set.tracks[0]?.devices[0]?.type).toBe("Eq8");
    // A bad option is still the caller's error.
    expect(() => read(file, { bars: "5-3" })).toThrow('Invalid bars "5-3"');
  });

  it("cuts a long lane short and sums up the rest", () => {
    const events = Array.from({ length: 250 }, (_, i): Event => [
      i,
      i === 200 ? SILENCE : 1,
    ]);
    const file = volumeSet(events);
    const [lane] = lanes(file);

    expect(lane?.points).toHaveLength(100);
    expect(lane?.omitted).toStrictEqual({
      count: 150,
      from: "26|1",
      min: "-inf",
      max: 0,
    });
    expect(lanes(file, { maxPoints: 250 })[0]?.points).toHaveLength(250);
    expect(lanes(file, { maxPoints: 250 })[0]?.omitted).toBeUndefined();
  });

  it("bounds the points of a whole Set across its lanes", () => {
    const targets = Array.from({ length: 22 }, (_, i) => i + 1);
    const events = Array.from({ length: 100 }, (_, i): Event => [i, true]);
    const file = writeSet([
      track("Keys", {
        devices: targets
          .map((t) => `<Eq8 Id="${t}">${record("On", t)}</Eq8>`)
          .join(""),
        envelopes: targets.map((t) => envelope(t, true, events, "BoolEvent")),
      }),
    ]);
    const all = lanes(file);

    expect(all.reduce((sum, lane) => sum + lane.points.length, 0)).toBe(2000);
    expect(all.at(-1)?.points).toStrictEqual([]);
    // Switches have no low and high worth naming.
    expect(all.at(-1)?.omitted).toStrictEqual({ count: 100, from: "1|1" });
  });

  it("spends the point budget on tempo and time signature first", () => {
    const targets = Array.from({ length: 22 }, (_, i) => i + 1);
    const events = Array.from({ length: 100 }, (_, i): Event => [i, true]);
    const file = writeSet(
      [
        track("Keys", {
          devices: targets
            .map((t) => `<Eq8 Id="${t}">${record("On", 100 + t)}</Eq8>`)
            .join(""),
          envelopes: targets.map((t) =>
            envelope(100 + t, true, events, "BoolEvent"),
          ),
        }),
      ],
      { tempo: [[4, 90]], meter: [[8, THREE_FOUR]] },
    );
    const set = read(file);

    expect(set.mainTrack.automation?.map((lane) => lane.points)).toStrictEqual([
      [{ at: "2|1", value: 90 }],
      [{ at: "3|1", value: "3/4" }],
    ]);
    expect(
      set.tracks[0]?.automation?.flatMap((lane) => lane.points),
    ).toHaveLength(1998);
    // The main track is still listed after the others.
    expect(Object.keys(set).slice(-2)).toStrictEqual(["tracks", "mainTrack"]);
  });

  it.each([
    [{ bars: "0" }, 'Invalid bars "0"'],
    [{ bars: "5-3" }, 'Invalid bars "5-3"'],
    [{ bars: "intro" }, 'Invalid bars "intro"'],
    [{ maxPoints: 0 }, "maxPoints must be a whole number"],
    [{ maxPoints: Number.NaN }, "maxPoints must be a whole number"],
  ])("refuses %o", (options, message) => {
    const file = writeSet();

    expect(() => read(file, options)).toThrow(message);
  });

  it.each([{ bars: "1" }, { maxPoints: 5 }])(
    "refuses %o without the automation section",
    (options) => {
      const file = writeSet();

      expect(() => readAls(file, options)).toThrow(
        "bars and maxPoints need the automation section",
      );
    },
  );

  it("takes the range and limit from the command line", () => {
    const file = volumeSet([
      [0, 1],
      [4, 1],
      [5, 1],
    ]);
    const run = spawnSync(
      process.execPath,
      [
        SCRIPT,
        file,
        "--include",
        "automation",
        "--bars=2",
        "--max-points",
        "1",
        "--compact",
      ],
      { encoding: "utf8" },
    );
    const set = JSON.parse(run.stdout) as Result;

    expect(set.automationNote).toContain("as of the last save");
    expect(set.tracks[0]?.automation?.[0]).toStrictEqual(
      expect.objectContaining({
        before: { at: "1|1", value: 0 },
        points: [{ at: "2|1", value: 0 }],
        omitted: { count: 1, from: "2|2", min: 0, max: 0 },
      }),
    );
  });
});
