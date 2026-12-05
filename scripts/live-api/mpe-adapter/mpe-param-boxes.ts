// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { midiToNoteName } from "#src/shared/pitch.ts";

type Box = Record<string, unknown>;

/** The per-note expression kinds, each one parameter per MIDI pitch. */
export const MPE_KINDS = ["bend", "pressure", "slide"] as const;

export type MpeKind = (typeof MPE_KINDS)[number];

/** The device-wide setting that converts bend semitones to MIDI. */
export const BEND_RANGE_NAME = "Bend Range";

const KIND_LABELS: Record<MpeKind, string> = {
  bend: "Bend",
  pressure: "Pressure",
  slide: "Slide",
};

// Bend is in semitones, pressure and slide 0 to 1.
const KIND_RANGES: Record<MpeKind, [number, number]> = {
  bend: [-48, 48],
  pressure: [0, 1],
  slide: [0, 1],
};

const FLOAT = 0;
const INT = 1;
const FLOAT_STYLE = 1;
const CUSTOM_STYLE = 9;

/**
 * The device's parameter boxes: Bend Range with its label, then one hidden
 * parameter per pitch and kind.
 *
 * @returns The boxes
 */
export function mpeParamBoxes(): Box[] {
  return [...bendRangeBoxes(), ...expressionBoxes()];
}

/**
 * The Live parameter name for one pitch and kind, e.g. 64 + "bend" →
 * "E3 Bend". Named as Producer Pal names notes: flats, MIDI 60 is C3.
 *
 * @param pitch - MIDI pitch, 0 to 127
 * @param kind - Which expression
 * @returns The parameter name
 */
export function mpeParamName(pitch: number, kind: MpeKind): string {
  return `${midiToNoteName(pitch) ?? String(pitch)} ${KIND_LABELS[kind]}`;
}

// adapter.js finds each by its varname, `<kind><pitch>` (e.g. `bend64`).
function expressionBoxes(): Box[] {
  const boxes: Box[] = [];

  for (let pitch = 0; pitch < 128; pitch++) {
    for (const [column, kind] of MPE_KINDS.entries()) {
      const [min, max] = KIND_RANGES[kind];

      boxes.push({
        ...numbox(`${kind}${pitch}`, [460 + column * 60, 20 + pitch * 20]),
        saved_attribute_attributes: {
          valueof: {
            ...valueof(mpeParamName(pitch, kind), FLOAT, min, max, 0),
            parameter_unitstyle: FLOAT_STYLE,
          },
        },
      });
    }
  }

  return boxes;
}

// Integer semitones. 48 is Live's default per-note range, and the most a
// Bend param can reach.
// adapter.js reads it by the varname `bendrange`.
function bendRangeBoxes(): Box[] {
  return [
    {
      id: "bendrangelabel",
      maxclass: "comment",
      text: BEND_RANGE_NAME,
      numinlets: 1,
      numoutlets: 0,
      patching_rect: [20, 280, 80, 20],
      presentation: 1,
      presentation_rect: [8, 34, 70, 20],
    },
    {
      ...numbox("bendrange", [100, 280]),
      presentation: 1,
      presentation_rect: [80, 36, 44, 15],
      saved_attribute_attributes: {
        valueof: {
          ...valueof(BEND_RANGE_NAME, INT, 1, 48, 48),
          parameter_unitstyle: CUSTOM_STYLE,
          parameter_units: "st",
        },
      },
    },
  ];
}

function numbox(varname: string, [x, y]: [number, number]): Box {
  return {
    id: varname,
    maxclass: "live.numbox",
    varname,
    numinlets: 1,
    numoutlets: 2,
    outlettype: ["", "float"],
    parameter_enable: 1,
    patching_rect: [x, y, 44, 15],
  };
}

// Without an initial value, inserting the device adds an undo step per
// parameter.
function valueof(
  name: string,
  type: number,
  min: number,
  max: number,
  initial: number,
): Box {
  return {
    parameter_longname: name,
    parameter_shortname: name,
    parameter_type: type,
    parameter_mmin: min,
    parameter_mmax: max,
    parameter_initial_enable: 1,
    parameter_initial: [initial],
  };
}
