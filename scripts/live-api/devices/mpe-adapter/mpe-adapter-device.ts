// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import {
  type Box,
  buildGeneratedDevice,
  deviceLabel,
  newObject,
  patchCord,
  v8CodeBox,
} from "../generated-device.ts";
import { mpeParamBoxes } from "./mpe-param-boxes.ts";

/** The device's file name, which is also the name Live's browser shows. */
export const MPE_ADAPTER_FILE = "PPal MPE Adapter.amxd";

/**
 * Build the MPE adapter .amxd from its code. The whole patch is generated, so
 * there is nothing to edit in Max.
 *
 * @param code - adapter.js source, embedded in the device's v8.codebox
 * @returns The device file
 */
export function buildMpeAdapterDevice(code: string): Buffer {
  return buildGeneratedDevice({
    type: "mmmm",
    boxes: boxes(code),
    lines: [patchCord("midiin", "code"), patchCord("code", "midiout")],
    // Without this Live sends every note on channel 1, and a bend hits them all.
    isMpe: true,
  });
}

function boxes(code: string): Box[] {
  return [
    newObject("midiin", "midiin", 1, 1, [20, 20]),
    v8CodeBox("code", code, [20, 60]),
    newObject("midiout", "midiout", 1, 0, [20, 160]),
    deviceLabel("Producer Pal MPE Adapter"),
    ...mpeParamBoxes(),
  ];
}
