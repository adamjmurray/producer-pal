// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import {
  HIDDEN,
  PATCH_X,
  PREPEND_Y,
  type Rect,
  help,
  parameterHelp,
  placed,
  prependBox,
} from "./plugin-host-panel-box.ts";
import { type Json, type Patchline, patchCord } from "../plugin-host-patch.ts";

const MAP_TITLE = "Map Mode";
const MAP_HELP =
  "Links slots to plug-in controls by hand. Turn it on, click a knob, then move a control in the plug-in's window.";
const ARMED_COLOR = [1, 0.6, 0, 1];
const UNMAP_WIDTH = 16;
const UNMAP_HEIGHT = 22;
const UNMAP_TOP = 9; // under the slot label, beside the knob
const UNMAP_COLOR = [1, 0.25, 0.25, 1];
const UNMAP_TITLE = "Unmap";
const UNMAP_HELP = "Unlinks this slot from its plug-in control.";

/**
 * The panel's map mode boxes: the Map toggle, and for each knob cell a prepend
 * for its clicks, an unmap button and an armed border.
 *
 * A click reaches a cell's ubutton only where the knob ignores the mouse, and
 * the wrapper makes every knob do so in map mode.
 *
 * @param toggle - The Map toggle's panel rectangle
 * @param cells - Each knob cell's panel rectangle, in knob order
 * @returns The boxes, to go in front of the knobs
 */
export function mapModeBoxes(toggle: Rect, cells: Rect[]): Json[] {
  return [
    mapToggle(toggle),
    prependBox("mapprep", "prepend mapmode", [PATCH_X + 200, PREPEND_Y]),
    ...cells.flatMap((cell, i) => [
      prependBox(
        `knobclickprep${i + 1}`,
        `prepend knobclick ${i + 1}`,
        prependAt(i, 160),
      ),
      ...unmapButton(i + 1, cell),
      prependBox(
        `knobunmapprep${i + 1}`,
        `prepend knobunmap ${i + 1}`,
        prependAt(i, 290),
      ),
    ]),
    ...cells.map((cell, i) => armedBorder(i + 1, cell)),
  ];
}

/**
 * @param knobs - Number of knobs
 * @returns The patchlines from the map mode boxes to the code box
 */
export function mapModeLines(knobs: number): Patchline[] {
  return [
    patchCord("mapmode", "mapprep"),
    patchCord("mapprep", "code"),
    ...Array.from({ length: knobs }, (_, k) => k + 1).flatMap((i) => [
      patchCord(`knobhelp${i}`, `knobclickprep${i}`),
      patchCord(`knobclickprep${i}`, "code"),
      patchCord(`knobunmap${i}`, `knobunmapprep${i}`),
      patchCord(`knobunmapprep${i}`, "code"),
    ]),
  ];
}

// Where a knob's prepend sits in the patcher: rows of four.
function prependAt(i: number, top: number): [number, number] {
  return [PATCH_X + (i % 4) * 100, PREPEND_Y + top + Math.floor(i / 4) * 30];
}

// A Hidden Live parameter, like the tabs: without parameter mode a live.text
// toggle never lit in Live and couldn't be turned off.
function mapToggle(rect: Rect): Json {
  return {
    id: "mapmode",
    maxclass: "live.text",
    varname: "mapmode",
    mode: 1, // toggle
    numinlets: 1,
    numoutlets: 2,
    outlettype: ["", ""],
    parameter_enable: 1,
    ...placed(rect),
    ...help(MAP_TITLE, MAP_HELP),
    text: "Map",
    texton: "Map",
    saved_attribute_attributes: {
      valueof: {
        ...parameterHelp(MAP_TITLE, MAP_HELP),
        parameter_longname: "mapmode",
        parameter_shortname: "mapmode",
        parameter_enum: ["off", "on"],
        parameter_mmax: 1,
        parameter_type: 2,
        parameter_invisible: HIDDEN,
      },
    },
  };
}

// A red X beside a knob, shown by the wrapper while its slot is armed and
// mapped: a comment, and over it a ubutton for the click and the Info View
// text. A textbutton showed no text at this size. Both sit in front of the
// cell's ubutton, so the X gets its own clicks.
function unmapButton(i: number, [x, y, width]: Rect): Json[] {
  const at = placed([
    x + width - UNMAP_WIDTH - 2, // clear of the armed border
    y + UNMAP_TOP,
    UNMAP_WIDTH,
    UNMAP_HEIGHT,
  ]);

  return [
    {
      id: `knobunmap${i}`,
      maxclass: "ubutton",
      varname: `knobunmap${i}`,
      numinlets: 1,
      numoutlets: 4,
      outlettype: ["bang", "bang", "", "int"],
      hltcolor: [0, 0, 0, 0],
      hidden: 1,
      ...at,
      ...help(UNMAP_TITLE, UNMAP_HELP),
    },
    {
      id: `knobunmapx${i}`,
      maxclass: "live.comment",
      varname: `knobunmapx${i}`,
      numinlets: 1,
      numoutlets: 0,
      fontsize: 18,
      textjustification: 1,
      textcolor: UNMAP_COLOR,
      hidden: 1,
      ...at,
      text: "×",
    },
  ];
}

// A border around a knob's cell, shown by the wrapper while its slot is armed.
function armedBorder(i: number, cell: Rect): Json {
  return {
    id: `knobarm${i}`,
    maxclass: "panel",
    varname: `knobarm${i}`,
    numinlets: 1,
    numoutlets: 0,
    mode: 0,
    bgcolor: [0, 0, 0, 0],
    border: 1,
    bordercolor: ARMED_COLOR,
    rounded: 4,
    ignoreclick: 1,
    hidden: 1,
    ...placed(cell),
  };
}
