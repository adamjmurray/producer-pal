// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  buildGeneratedDevice,
  deviceLabel,
  newObject,
  patchCord,
  v8CodeBox,
} from "../generated-device.ts";

export const CAPTURE_FILE = "PPal Capture.amxd";
export const CAPTURE_DIR = join(
  import.meta.dirname,
  "../../../../max-for-live-device/capture",
);

/**
 * Record Main, three stereo sidechains and beat phase in the same DSP vector.
 * @returns A self-contained Max audio effect
 */
export function buildCaptureDevice(): Buffer {
  const code = ["routing", "transport", "capture"]
    .map((name) => readFileSync(join(CAPTURE_DIR, `${name}.js`), "utf8"))
    .join("\n");
  const channels = Array.from({ length: 8 }, (_, i) => i);
  const buffer = "---ppal-capture";

  return buildGeneratedDevice({
    type: "aaaa",
    boxes: [
      deviceLabel("Producer Pal Capture"),
      newObject(
        "in",
        "plugin~ 1 2 3 4 5 6 7 8",
        8,
        8,
        [20, 20],
        channels.map(() => "signal"),
      ),
      newObject("out", "plugout~", 2, 0, [20, 70]),
      newObject("phase", "plugphasor~", 1, 1, [180, 20], ["signal"]),
      newObject("record", `record~ ${buffer} 9`, 11, 1, [160, 320], ["signal"]),
      newObject(
        "storage",
        `buffer~ ${buffer} 100 9 @format float32`,
        1,
        2,
        [320, 320],
        ["float", "bang"],
      ),
      {
        ...newObject("saved", "flushed", 2, 1, [620, 320]),
        maxclass: "message",
      },
      newObject(
        "dsp",
        "dspstate~",
        1,
        4,
        [280, 20],
        ["int", "float", "int", "int"],
      ),
      newObject("rate", "prepend engineRate", 1, 1, [320, 60]),
      newObject("running", "prepend engineState", 1, 1, [190, 60]),
      newObject(
        "init",
        "live.thisdevice",
        1,
        3,
        [20, 110],
        ["bang", "int", "int"],
      ),
      { ...newObject("on", "1", 2, 1, [20, 150]), maxclass: "message" },
      newObject("timer", "qmetro 40", 2, 1, [20, 190], ["bang"]),
      newObject(
        "sync",
        "plugsync~",
        1,
        9,
        [500, 20],
        ["int", "int", "int", "float", "list", "float", "float", "int", "int"],
      ),

      newObject("clock", "pack 0 0 0. 0", 4, 1, [500, 60]),
      newObject("poll", "prepend poll", 1, 1, [500, 100]),
      newObject("defer", "deferlow", 1, 1, [320, 140]),
      newObject("req", "r ppal-plugin-host-req", 0, 1, [120, 140]),
      {
        ...v8CodeBox("code", code, [160, 200]),
        numoutlets: 2,
        outlettype: ["", ""],
      },
    ],
    lines: [
      patchCord("in", "out"),
      patchCord("in", "out", 1, 1),
      ...channels.map((i) => patchCord("in", "record", i, i)),
      patchCord("phase", "record", 0, 8),
      patchCord("in", "dsp"),
      patchCord("dsp", "rate", 1),
      patchCord("rate", "defer"),
      patchCord("dsp", "running"),
      patchCord("running", "defer"),

      patchCord("init", "on"),
      patchCord("init", "code"),
      patchCord("on", "timer"),
      patchCord("timer", "clock"),
      patchCord("sync", "clock", 0, 1),
      patchCord("sync", "clock", 6, 2),
      patchCord("sync", "clock", 8, 3),
      patchCord("clock", "poll"),
      patchCord("poll", "defer"),
      patchCord("defer", "code"),
      patchCord("req", "code"),

      patchCord("code", "record"),
      patchCord("code", "storage", 1),
      patchCord("storage", "saved", 1),
      patchCord("saved", "defer"),
    ],
  });
}
