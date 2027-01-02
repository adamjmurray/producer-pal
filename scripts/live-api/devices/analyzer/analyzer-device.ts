// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import {
  type Box,
  buildGeneratedDevice,
  deviceTitle,
  launchBrowserMessage,
  MAX_VERSION,
  newObject,
  parameterToggle,
  patchCord,
  picture,
  presentationLabel,
  textButton,
  v8CodeBox,
} from "../generated-device.ts";

/** The Keep Last toggle's varname, which analyzer.js reads it by. */
export const KEEP_LAST_VARNAME = "keeplast";

/** The device's file name, which is also the name Live's browser shows. */
export const ANALYZER_FILE = "PPal Analyzer.amxd";

/** The logo's file name in max-for-live-device/, and inside the device. */
export const LOGO_FILE = "producer-pal-logo.svg";

/** The docs page the device face links to. */
export const ANALYZER_DOCS_URL =
  "https://producer-pal.org/features#ppal-analyzer";

/**
 * Build the PPal Analyzer audio effect: gen~ measures the audio beat by beat, told
 * where the song is by plugphasor~ and plugsync~, and the v8 code files it by
 * bar, answers Producer Pal's requests and, with the Keep Last toggle on, keeps
 * the device last in its chain. Audio passes through unchanged.
 *
 * @param genCode - analyzer.genexpr, the gen~ codebox's DSP
 * @param code - analyzer.js, embedded in the device's v8.codebox
 * @param logo - The logo's SVG, stored inside the device
 * @returns The device file
 */
export function buildAnalyzerDevice(
  genCode: string,
  code: string,
  logo: Buffer,
): Buffer {
  return buildGeneratedDevice({
    type: "aaaa",
    boxes: [
      newObject("in", "plugin~", 2, 2, [20, 20], ["signal", "signal"]),
      {
        ...newObject("dsp", "gen~", 3, 2, [20, 80], ["signal", "signal"]),
        varname: "dsp",
        patcher: genPatcher(genCode),
      },
      newObject("out", "plugout~", 2, 0, [20, 140]),
      newObject("ramp", "plugphasor~", 1, 1, [160, 20], ["signal"]),
      newObject("sync", "plugsync~", 1, 9, [20, 180]),
      newObject("beats", "prepend beats", 1, 1, [20, 210]),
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
      picture("logo", LOGO_FILE, [520, 240], [12, 24, 70, 49]),
      // Its right edge sets the device's width. Any narrower and Live's title
      // bar cuts the name short.
      deviceTitle(["Producer Pal", "Audio", "Analyzer"], [92, 22, 98, 52]),
      presentationLabel("keeplastlabel", "Keep Last", [20, 300], [52, 92]),
      // analyzer.js reads it by this varname.
      parameterToggle(
        KEEP_LAST_VARNAME,
        "Keep Last",
        true,
        [100, 300],
        [122, 95],
      ),
      textButton(
        "docs",
        "📚  Docs",
        "Open the PPal Analyzer documentation website",
        [300, 240],
        [55, 128, 80, 20],
      ),
      launchBrowserMessage("opendocs", ANALYZER_DOCS_URL, [300, 280]),
    ],
    lines: [
      patchCord("in", "dsp"),
      patchCord("in", "dsp", 1, 1),
      patchCord("ramp", "dsp", 0, 2),
      // Its seventh outlet: the song position in quarter notes.
      patchCord("sync", "beats", 6),
      // Straight to gen~, not through the script: this keeps time even while
      // Live's main thread is busy.
      patchCord("beats", "dsp"),
      patchCord("dsp", "out"),
      patchCord("dsp", "out", 1, 1),
      patchCord("thisdevice", "code"),
      patchCord("req", "code"),
      patchCord("docs", "opendocs"),
    ],
    frozen: {
      fileName: ANALYZER_FILE,
      files: [{ name: LOGO_FILE, data: logo }],
    },
  });
}

function genPatcher(code: string): Box {
  const boxes: Box[] = [
    newObject("gin1", "in 1", 0, 1, [20, 20]),
    newObject("gin2", "in 2", 0, 1, [240, 20]),
    newObject("gin3", "in 3", 0, 1, [460, 20]),
    {
      id: "gcode",
      maxclass: "codebox",
      code,
      fontface: 0,
      fontname: "<Monospaced>",
      fontsize: 11,
      numinlets: 3,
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
      patchCord("gin3", "gcode", 0, 2),
      patchCord("gcode", "gout1"),
      patchCord("gcode", "gout2", 1, 0),
    ],
  };
}
