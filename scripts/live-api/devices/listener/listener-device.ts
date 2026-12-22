// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import {
  type Box,
  buildGeneratedDevice,
  deviceLabel,
  MAX_VERSION,
  newObject,
  parameterToggle,
  patchCord,
  presentationLabel,
  v8CodeBox,
} from "../generated-device.ts";

/** The Keep Last toggle's varname, which listener.js reads it by. */
export const KEEP_LAST_VARNAME = "keeplast";

/** The device's file name, which is also the name Live's browser shows. */
export const LISTENER_FILE = "PPal Listener.amxd";

/**
 * Build the listener audio effect: gen~ measures the audio, and the v8 code
 * files it by bar, answers Producer Pal's requests and, with the Keep Last
 * toggle on, keeps the device last in its chain. Audio passes through
 * unchanged.
 *
 * @param genCode - listener.genexpr, the gen~ codebox's DSP
 * @param code - listener.js, embedded in the device's v8.codebox
 * @returns The device file
 */
export function buildListenerDevice(genCode: string, code: string): Buffer {
  return buildGeneratedDevice({
    type: "aaaa",
    boxes: [
      newObject("in", "plugin~", 2, 2, [20, 20], ["signal", "signal"]),
      {
        ...newObject("dsp", "gen~", 2, 2, [20, 80], ["signal", "signal"]),
        varname: "dsp",
        patcher: genPatcher(genCode),
      },
      newObject("out", "plugout~", 2, 0, [20, 140]),
      newObject(
        "thisdevice",
        "live.thisdevice",
        1,
        3,
        [300, 20],
        ["bang", "int", "int"],
      ),
      newObject("req", "r ppal-plugin-host-req", 0, 1, [520, 20]),
      v8CodeBox("code", code, [300, 60]),
      deviceLabel("Producer Pal Listener"),
      presentationLabel("keeplastlabel", "Keep Last", [20, 280], [8, 34]),
      // listener.js reads it by this varname.
      parameterToggle(
        KEEP_LAST_VARNAME,
        "Keep Last",
        true,
        [100, 280],
        [78, 37],
      ),
    ],
    lines: [
      patchCord("in", "dsp"),
      patchCord("in", "dsp", 1, 1),
      patchCord("dsp", "out"),
      patchCord("dsp", "out", 1, 1),
      patchCord("thisdevice", "code"),
      patchCord("req", "code"),
    ],
  });
}

function genPatcher(code: string): Box {
  const boxes: Box[] = [
    newObject("gin1", "in 1", 0, 1, [20, 20]),
    newObject("gin2", "in 2", 0, 1, [240, 20]),
    {
      id: "gcode",
      maxclass: "codebox",
      code,
      fontface: 0,
      fontname: "<Monospaced>",
      fontsize: 11,
      numinlets: 2,
      numoutlets: 2,
      outlettype: ["", ""],
      patching_rect: [20, 60, 500, 300],
    },
    newObject("gout1", "out 1", 1, 0, [20, 380]),
    newObject("gout2", "out 2", 1, 0, [240, 380]),
  ];

  return {
    fileversion: 1,
    appversion: MAX_VERSION,
    classnamespace: "dsp.gen",
    rect: [100, 100, 600, 450],
    boxes: boxes.map((box) => ({ box })),
    lines: [
      patchCord("gin1", "gcode"),
      patchCord("gin2", "gcode", 0, 1),
      patchCord("gcode", "gout1"),
      patchCord("gcode", "gout2", 1, 0),
    ],
  };
}
