// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import vm from "node:vm";
import { describe, expect, it } from "vitest";
import { buildCaptureDevice } from "../capture-device.ts";

type Data = Record<string, unknown>;
const device = buildCaptureDevice();
const { patcher } = JSON.parse(
  device.toString("utf8", 32, device.length - 1),
) as {
  patcher: {
    boxes: {
      box: {
        id: string;
        text: string;
        code: string;
        numinlets: number;
        numoutlets: number;
      };
    }[];
    lines: {
      patchline: { source: [string, number]; destination: [string, number] };
    }[];
  };
};
const boxes = new Map(patcher.boxes.map(({ box }) => [box.id, box]));
const wavPath =
  "/work/ppal-capture-Xa12B3/95cd1e22-9fc6-11ef-b864-0242ac120002.wav";

it("passes Main untouched and records all eight channels with host phase", () => {
  expect(device.toString("latin1", 8, 12)).toBe("aaaa");
  expect(device.readUInt32LE(28)).toBe(device.length - 32);
  const wires = patcher.lines.map(({ patchline: { source, destination } }) => {
    expect(boxes.get(source[0])?.numoutlets).toBeGreaterThan(source[1]);
    expect(boxes.get(destination[0])?.numinlets).toBeGreaterThan(
      destination[1],
    );

    return source.join(":") + "->" + destination.join(":");
  });

  expect(boxes.get("in")?.text).toBe("plugin~ 1 2 3 4 5 6 7 8");
  expect(boxes.get("storage")?.text).toBe(
    "buffer~ ---ppal-capture 100 9 @format float32",
  );
  expect(boxes.get("record")?.text).toBe("record~ ---ppal-capture 9");
  expect(boxes.get("phase")?.text).toBe("plugphasor~");
  expect(boxes.get("req")?.text).toBe("r ppal-plugin-host-req");
  expect(wires.filter((w) => w.includes("->out:"))).toStrictEqual([
    "in:0->out:0",
    "in:1->out:1",
  ]);
  expect(wires).toStrictEqual(
    expect.arrayContaining([
      ...Array.from({ length: 8 }, (_, i) => "in:" + i + "->record:" + i),
      "phase:0->record:8",
      "code:0->record:0",
      "code:1->storage:0",
      "storage:1->saved:0",
      "sync:0->clock:1",
      "sync:6->clock:2",
      "sync:8->clock:3",
      "req:0->code:0",
    ]),
  );
});

const sources = [
  { path: "t0", name: "A", tap: "post-fx" },
  { path: "mt", name: "Main", tap: "main" },
  { path: "rt0", name: "Send", tap: "post-mixer" },
  { path: "t1", name: "B•", tap: "pre-fx" },
];

function option(display_name: string, identifier: number) {
  return { display_name, identifier };
}

function mockLive() {
  const song = {
    current_song_time: 12,
    start_time: 11,
    loop: 1,
    is_playing: 0,
    tempo: 120,
    signature_numerator: 4,
    signature_denominator: 4,
    record_mode: 0,
    session_record: 0,
    back_to_arranger: 0,
    master_track: ["id", 2],
    tracks: ["id", 3, "id", 4],
    return_tracks: ["id", 5],
  };
  const self = {
    is_active: 1,
    canonical_parent: ["id", 2],
    audio_inputs: ["id", 6, "id", 7, "id", 8, "id", 9],
  };
  const objects = new Map<number, Data>([
    [1, song],
    [10, self],
  ]);

  for (const [i, name] of ["Main", "A", "B•", "Send"].entries()) {
    objects.set(i + 2, { name, has_audio_output: 1, has_audio_input: 1 });
  }

  const types = ["None", "A", "Bu2022", "Send"].map(option);
  const channels = ["Pre FX", "Post FX", "Post Mixer"].map(option);
  const ports = Array.from({ length: 3 }, (_, i) => {
    const port = {
      available_routing_types: types,
      available_routing_channels: channels,
      routing_type: option("None", 0),
      routing_channel: option("Pre FX", 0),
    };

    objects.set(i + 7, port);

    return port;
  });
  const handles = new Set<LiveAPI>();
  const calls: string[] = [];
  const channelChanges = new Map<number, ReturnType<typeof option>>();
  const meters = [{ from: 0, bar: 1, beats: 4, width: 1 }];

  class LiveAPI {
    id = 0;
    constructor(_: null, path: string) {
      this.goto(path);
      handles.add(this);
    }

    set path(value: string) {
      this.goto(value);
    }

    goto(path: string) {
      if (path === "this_device") {
        this.id = 10;
      } else if (path === "live_set") {
        this.id = 1;
      } else {
        this.id = Number(path.slice(3));
      }
    }

    get(key: string) {
      const value = objects.get(this.id)?.[key];

      if (key.includes("routing_")) {
        return [JSON.stringify({ [key]: value })];
      }

      return Array.isArray(value) ? (value as unknown[]) : [value];
    }

    set(key: string, value: string | number) {
      const target = objects.get(this.id);

      if (!target) {
        throw Error("Unknown target");
      }

      if (typeof value === "string") {
        const dict = JSON.parse(value) as Record<
          string,
          { identifier: number }
        >;
        const options = key === "routing_type" ? types : channels;

        target[key] = options.find(
          (c) => c.identifier === dict[key]?.identifier,
        );
        const changed = channelChanges.get(this.id);

        if (key === "routing_channel" && changed) {
          target.routing_type = changed;
          channelChanges.delete(this.id);
        }
      } else {
        target[key] = value;
      }
    }

    call(method: string) {
      calls.push(method);

      if (method === "start_playing") {
        song.is_playing = 1;
      }

      if (method === "get_current_beats_song_time") {
        const q = song.current_song_time;

        const meter = meters.findLast(({ from }) => q >= from);

        if (!meter) {
          throw Error("No meter");
        }

        const tick = (q - meter.from) / meter.width;

        song.signature_numerator = meter.beats;
        song.signature_denominator = 4 / meter.width;

        return [
          Math.floor(tick / meter.beats) + meter.bar,
          Math.floor(tick % meter.beats) + 1,
          1,
          1,
        ].join(".");
      }

      return null;
    }
  }

  return {
    LiveAPI,
    song,
    self,
    handles,
    meters,
    calls,
    objects,
    ports,
    types,
    channels,
    channelChanges,
  };
}

interface Codebox {
  bang: () => void;
  engineRate: (rate: number) => void;
  engineState: (on: number) => void;
  request: (id: string, json: string) => void;
  poll: (unused: number, running: number, ppq: number, flags: number) => void;
  flushed: () => void;
}

function rig() {
  const live = mockLive();
  const replies = new Map<string, Data>();
  const out: unknown[][] = [];
  const errors: string[] = [];
  let now = 1000;
  const host = {
    LiveAPI: live.LiveAPI,
    Date: { now: () => now },
    outlet: (...args: unknown[]) => out.push(args),
    error: (s: string) => errors.push(s),
    messnamed: (bus: string, op: string, id: string, json: string) => {
      expect(bus).toBe("ppal-plugin-host-res");
      expect(op).toBe("plugin_host_response");
      replies.set(id, JSON.parse(json) as Data);
    },
  };

  vm.runInNewContext(boxes.get("code")?.code ?? "", host);
  const code = host as unknown as Codebox;

  code.bang();
  code.engineRate(48000);
  const state: Data = {};
  let seq = 0;

  const send = (action: string, extra: Data = {}) => {
    const id = String(++seq);

    code.request(
      id,
      JSON.stringify({
        op: "capture",
        deviceId: "10",
        owner: "us",
        ...state,
        action,
        deadline: now + 15000,
        ...extra,
      }),
    );

    return id;
  };

  const ask = (action: string, extra?: Data) =>
    replies.get(send(action, extra));

  state.setId = ask("status")?.setId;

  function tick(ms = 40, flags = 18) {
    now += ms;

    if (live.song.is_playing) {
      live.song.current_song_time += ms / 500;
    }

    code.poll(0, live.song.is_playing, live.song.current_song_time, flags);
  }

  function arm(extra: Data = {}) {
    const id = send("arm", {
      sources,
      wavPath,
      bar: 2,
      beat: 1.5,
      bars: 0,
      lengthQ: 1,
      preQ: 0,
      preBars: 0,
      tail: 0,
      idleMs: 500,
      ...extra,
    });

    tick();
    tick(80);

    return replies.get(id);
  }

  function start() {
    const armId = arm()?.armId;

    return send("start", { armId });
  }

  return { ...live, code, tick, send, ask, replies, out, errors, arm, start };
}

describe("Capture routing", () => {
  it("only answers addressed requests on its own protocol", () => {
    const r = rig();

    r.code.request("bad", "{");
    expect(r.replies.has("bad")).toBe(false);
    expect(r.ask("status", { op: "listener_info" })).toBeUndefined();
    expect(
      r.ask("status", { op: "capture_info", deviceId: "11" }),
    ).toBeUndefined();
    expect(r.ask("status", { op: "capture_info" })).toStrictEqual({
      success: true,
      capture: true,
    });
    expect(r.ask("status")).toStrictEqual(
      expect.objectContaining({
        sampleRate: 48000,
        active: false,
        owned: false,
      }),
    );
    r.self.is_active = 0;
    expect(r.ask("status")?.success).toBe(false);
    r.self.canonical_parent = ["id", 3];
    expect(r.ask("status")?.error).toMatch(/Main/);
  });

  it("keeps Main at pair zero, separates returns and releases only owned routes", () => {
    const r = rig();

    expect(r.arm()).toStrictEqual(
      expect.objectContaining({
        ready: true,
        inputs: [
          {
            path: "t0",
            pair: 1,
            changed: true,
            trackName: "A",
            tap: "post-fx",
          },
          {
            path: "mt",
            pair: 0,
            changed: false,
            trackName: "Main",
            tap: "main",
          },
          {
            path: "rt0",
            pair: 2,
            trackName: "Send",
            tap: "post-mixer",
            changed: true,
          },
          {
            path: "t1",
            pair: 3,
            trackName: "B•",
            tap: "pre-fx",
            changed: true,
          },
        ],
      }),
    );
    expect(r.ports.map((p) => p.routing_type.display_name)).toStrictEqual([
      "A",
      "Send",
      "Bu2022",
    ]);
    expect(r.ports.map((p) => p.routing_channel.display_name)).toStrictEqual([
      "Post FX",
      "Post Mixer",
      "Pre FX",
    ]);
    expect(r.ask("cancel", { owner: "them" })?.success).toBe(false);
    expect(r.ask("status", { owner: "them" })).toStrictEqual(
      expect.objectContaining({
        active: true,
        owned: false,
      }),
    );
    expect(r.ask("end", { setId: "foreign" })?.success).toBe(false);
    Object.assign(r.ports[0] ?? {}, { routing_type: option("Edited", 19) });
    expect(r.ask("end")).toStrictEqual(
      expect.objectContaining({ released: true }),
    );
    expect(r.ports.map((p) => p.routing_type.display_name)).toStrictEqual([
      "Edited",
      "None",
      "None",
    ]);
    expect(r.song.current_song_time).toBe(12);
    expect([...r.handles].every((h) => h.id === 0)).toBe(true);
  });

  it("rejects ambiguous names, missing taps, bad files and partial routes", () => {
    const r = rig();

    expect(r.arm({ wavPath: "/work/out.wav" })?.success).toBe(false);
    r.types.push(option("Send", 4));
    expect(r.arm()?.error).toMatch(/Ambiguous/);
    expect(r.ports[0]?.routing_type.display_name).toBe("None");
    r.types.pop();
    r.channels.pop();
    expect(r.arm()?.error).toMatch(/missing tap/);
    expect(r.ask("status")?.owned).toBe(false);
    expect([...r.handles].every((h) => h.id === 0)).toBe(true);
  });

  it("refuses a source substituted while selecting the tap", () => {
    const r = rig();

    r.channelChanges.set(7, option("Send", 3));
    expect(r.arm()?.success).toBe(false);
    expect(r.ports[0]?.routing_type.display_name).toBe("None");
    expect(r.out).not.toContainEqual([0, 1]);
    expect(r.ask("status")?.owned).toBe(false);
  });

  it("reports a source substituted while restoring the tap", () => {
    const r = rig();

    r.arm();
    r.channelChanges.set(7, option("Send", 3));
    expect(r.ask("end")?.released).toBe(false);
    expect(r.ports[1]?.routing_type.display_name).toBe("None");
  });

  it("switches A to B and back on the same port, then restores its original route", () => {
    const r = rig();

    for (const index of [0, 3, 0]) {
      const armed = r.arm({ sources: [sources[index]] });

      expect(r.ports[0]?.routing_type.display_name).toBe(
        index === 0 ? "A" : "Bu2022",
      );
      const id = r.send("start", { armId: armed?.armId });

      r.tick(50);
      r.tick(450);
      r.tick(250);
      r.song.is_playing = 0;
      r.tick();
      expect(r.replies.has(id)).toBe(false);
      r.code.flushed();
      r.tick();
      expect(r.replies.get(id)?.complete).toBe(true);
    }

    expect(r.ask("end")?.released).toBe(true);
    expect(r.ports[0]?.routing_type.display_name).toBe("None");
  });

  it("reports a failed restoration and leaves manual changes in place", () => {
    const r = rig();

    r.arm();
    r.types.shift();
    expect(r.ask("end")).toStrictEqual({
      success: true,
      released: false,
      warnings: [1, 2, 3].map(
        (i) => "Check input " + i + ": Live rejected routing_type",
      ),
    });
  });

  it("rechecks the local source before starting", () => {
    const r = rig();
    const armId = r.arm()?.armId;

    r.objects.set(20, { ...r.objects.get(3) });
    r.song.tracks[1] = 20;
    expect(r.ask("start", { armId })?.error).toMatch(/source changed/);
    expect(r.calls).not.toContain("start_playing");
  });
});

describe("Capture transport", () => {
  it("arms before play, waits for tail, flush and host stop, then expires the lease", () => {
    const r = rig();
    const armed = r.arm({ preBars: 1, tail: 0.5 });

    expect(armed?.range).toStrictEqual(
      expect.objectContaining({
        begin: 4.5,
        end: 5.5,
        from: 0.5,
        tempo: 120,
      }),
    );
    expect(r.out.at(-1)).toStrictEqual([0, 1]);
    expect(r.calls).not.toContain("start_playing");
    const id = r.send("start", { armId: armed?.armId });

    expect(r.song).toStrictEqual(
      expect.objectContaining({ is_playing: 1, loop: 0, start_time: 0.5 }),
    );
    r.tick(50);
    r.tick(2450);
    r.tick(749);
    expect(r.calls).not.toContain("stop_playing");
    r.tick(1);
    expect(r.calls).toContain("stop_playing");
    expect(r.out.slice(-2)).toStrictEqual([
      [0, 0],
      [1, "writewave", wavPath],
    ]);
    r.code.flushed();
    r.tick();
    expect(r.replies.has(id)).toBe(false);
    r.song.is_playing = 0;
    r.tick();
    expect(r.replies.get(id)).toStrictEqual(
      expect.objectContaining({
        success: true,
        complete: true,
        firstClock: { ppq: 0.6, flags: 18, running: 1 },
        lastClock: { ppq: 7, flags: 18, running: 1 },
      }),
    );
    expect(r.song).toStrictEqual(
      expect.objectContaining({
        loop: 1,
        current_song_time: 12,
        start_time: 11,
      }),
    );
    expect(r.ask("status")).toStrictEqual(
      expect.objectContaining({ active: false, owned: true }),
    );
    r.tick(501);
    expect(r.ask("status")?.owned).toBe(false);
    expect(r.ports[0]?.routing_type.display_name).toBe("None");
    expect([...r.handles].every((h) => h.id === 0)).toBe(true);
  });

  it("locates real bar lines through 4/4, 5/4 and 7/8 changes", () => {
    const r = rig();

    r.meters.push(
      { from: 8, bar: 3, beats: 5, width: 1 },
      { from: 13, bar: 4, beats: 7, width: 0.5 },
    );
    expect(
      r.arm({ bar: 2, beat: 1, bars: 3, lengthQ: 0 })?.range,
    ).toStrictEqual(
      expect.objectContaining({ bars: [4, 8, 13, 16.5], end: 16.5 }),
    );
  });

  it("refuses unknown playback or recording state", () => {
    for (const key of ["record_mode", "is_playing"] as const) {
      const r = rig();

      r.song[key] = Number.NaN;
      expect(r.arm()?.error).toContain(key);
      expect(r.calls).not.toContain("start_playing");
    }
  });

  it("allows Live to move the start marker with a stopped seek", () => {
    const r = rig();
    const armed = r.arm();

    r.song.start_time = r.song.current_song_time;
    r.send("start", { armId: armed?.armId });
    expect(r.calls).toContain("start_playing");
  });

  it("refuses an independent start marker edit", () => {
    const r = rig();
    const armed = r.arm();

    r.song.start_time = 34;
    expect(r.ask("start", { armId: armed?.armId })?.success).toBe(false);
    expect(r.calls).not.toContain("start_playing");
    expect(r.song.start_time).toBe(34);
  });

  it("refuses a busy transport, including a late user start", () => {
    const r = rig();

    r.song.session_record = 1;
    expect(r.arm()?.success).toBe(false);
    r.song.session_record = 0;
    const armId = r.arm()?.armId;

    r.song.is_playing = 1;
    expect(r.ask("start", { armId })?.success).toBe(false);
    expect(r.calls).not.toContain("stop_playing");
    expect(r.song.is_playing).toBe(1);
  });

  it("does not overwrite a user seek or stop user recording", () => {
    for (const edit of [{ current_song_time: 30 }, { record_mode: 1 }]) {
      const r = rig();
      const id = r.start();

      r.tick();
      Object.assign(r.song, edit);
      r.tick();
      expect(r.replies.get(id)?.success).toBe(false);
      expect(r.calls).not.toContain("stop_playing");
      expect(r.song.is_playing).toBe(1);
    }
  });

  it("rejects a changed clock, DSP or deadline and releases the routes", () => {
    for (const failure of ["clock", "rate", "engine", "deadline"]) {
      const r = rig();
      const id = r.start();

      r.tick();

      if (failure === "rate") {
        r.code.engineRate(44100);
      }

      if (failure === "engine") {
        r.code.engineState(0);
      }

      if (failure === "clock") {
        r.tick(40, 0);
      }

      if (failure === "deadline") {
        r.tick(16000);
      }

      expect(r.replies.get(id)?.success).toBe(false);
      expect(r.calls).toContain("stop_playing");
      expect(r.ports[0]?.routing_type.display_name).toBe("None");
      expect([...r.handles].every((h) => h.id === 0)).toBe(true);
    }
  });

  it("cancels the pending start and refuses a new arm until the stop lands", () => {
    const r = rig();
    const id = r.start();

    r.tick();
    const cancel = r.send("cancel");

    expect(r.replies.has(cancel)).toBe(false);
    expect(r.ask("status")?.active).toBe(true);
    expect(r.ask("end", { owner: "them" })?.success).toBe(false);
    r.song.is_playing = 0;
    expect(r.arm()?.error).toMatch(/in progress/);
    expect(r.replies.get(id)?.error).toMatch(/cancelled/);
    expect(r.replies.get(cancel)?.released).toBe(true);
    expect(r.song.current_song_time).toBe(12);
    expect(r.arm({ preSec: 1 })?.range).toStrictEqual(
      expect.objectContaining({ from: 2.5 }),
    );
  });

  it("reports a failed stop to every caller without retrying or moving markers", () => {
    const r = rig();
    const id = r.start();
    const end = r.send("end");
    const cancel = r.send("cancel");

    expect(r.replies.has(end)).toBe(false);
    expect(r.replies.has(cancel)).toBe(false);
    r.song.start_time = 31;
    r.tick(501);
    expect(r.replies.get(id)?.error).toMatch(/Transport still busy/);

    for (const key of [end, cancel]) {
      expect(r.replies.get(key)).toStrictEqual({
        success: true,
        released: false,
        warnings: ["Transport still busy, check loop and markers"],
      });
    }

    expect(r.calls.filter((c) => c === "stop_playing")).toHaveLength(1);
    expect(r.song.is_playing).toBe(1);
    expect(r.song.start_time).toBe(31);
    expect(r.ports.every((p) => p.routing_type.display_name === "None")).toBe(
      true,
    );
    expect(r.ask("status")?.owned).toBe(false);
    r.song.is_playing = 0;
    expect(r.arm({ owner: "them" })?.ready).toBe(true);
  });
});
