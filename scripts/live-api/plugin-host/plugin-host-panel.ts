// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import {
  FLOAT_RANGE,
  type Json,
  type Patchline,
  patchCord,
} from "./plugin-host-patch.ts";

type Rect = [x: number, y: number, width: number, height: number];

// Keep KNOBS in step with KNOB_COUNT in wrapper.js
const KNOBS = 16;
const COLUMNS = 8;

interface Layout {
  cellWidth: number;
  cellHeight: number;
  gridTop: number;
  nameHeight: number;
}

// Keep NAME_LINE_PT in wrapper.js in step with the cell widths
export const CELL_WIDTH = 56;
const SLOT_LAYOUT: Layout = {
  cellWidth: CELL_WIDTH,
  cellHeight: 74,
  gridTop: 24,
  nameHeight: 24, // two lines
};
// A generated device: wider cells, with one line under each knob for the
// plug-in's value text.
const MENU_LAYOUT: Layout = {
  cellWidth: 64,
  cellHeight: 68,
  gridTop: 30,
  nameHeight: 13,
};
const LABEL_HEIGHT = 13;
const KNOB_TOP = LABEL_HEIGHT + 2;
const KNOB_SIZE = 28;
const TAB_WIDTH = 26;
const MENU_WIDTH = 120;
const OPEN_WIDTH = 72;
const MAP_WIDTH = 32;
const TOP_HEIGHT = 16;
const MARGIN = 4;
// Knobs and tabs are Live parameters set to Hidden: Live neither stores nor
// automates them, and they add no undo steps. Without parameter mode, live.tab
// shows no tabs and live.dial ignores its range.
const HIDDEN = 2;
// In the patcher, each control sits at its panel position plus this offset.
const PATCH_X = 1300;
const PATCH_Y = 20;
const PREPEND_Y = PATCH_Y + 180;
const OPEN_HELP = "Opens the plug-in's own window.";
const MAP_TITLE = "Map Mode";
const MAP_HELP =
  "Links slots to plug-in controls by hand. Turn it on, click a knob, then move a control in the plug-in's window.";
const ARMED_COLOR = [1, 0.6, 0, 1];
const TABS_TITLE = "Automation Slots";
const TABS_HELP =
  "Picks which 16 automation slots the knobs show. Each tab is named for its first slot.";

const MENU_TITLE = "Knob Page";
const MENU_HELP = "Picks which parameters the knobs show.";

const KNOB_TITLE = "Automation Slot";

// Keep the knob help in wrapper.js in step: it rewrites this text as slots are
// mapped and unmapped.
export const KNOB_HELP =
  "Shows and sets the plug-in parameter this slot automates. Inactive until a parameter is assigned to the slot, by Producer Pal or with Map.";
const PANEL_BOX =
  /^(pluginname|openeditor|openprep|mapmode|mapprep|knobpage|knobpageprep|knob(prep|clickprep|label|name|help|arm)?\d+)$/;

/**
 * Whether a box belongs to the device panel this module builds.
 *
 * @param id - Box id
 * @returns True for the name row, the Open button, the tabs and the knobs
 */
export function isPanelBox(id: string): boolean {
  return PANEL_BOX.test(id);
}

/**
 * The device panel: an Open button, a Map toggle, the plug-in's name (shown by
 * the wrapper only when it differs from the device's), tabs, and a page of
 * knobs that mirror the automation slots. A generated device has too many pages
 * for tabs, so it gets a menu and its own layout, and no Map toggle: its slots
 * are fixed.
 *
 * @param slots - Number of automation slots
 * @param nameWidth - Digits in a slot number
 * @param menuPages - A generated device's page names
 * @returns The panel's boxes
 */
export function panelBoxes(
  slots: number,
  nameWidth: number,
  menuPages?: string[],
): Json[] {
  const knobs = Array.from({ length: KNOBS }, (_, i) => i + 1);
  const label = (n: number): string =>
    `Slot ${String(n).padStart(nameWidth, "0")}`;
  const layout = menuPages ? MENU_LAYOUT : SLOT_LAYOUT;
  const pagesLeft = menuPages ? menuLeft() : tabsLeft(slots);

  return [
    pluginName(pagesLeft, !menuPages),
    openButton(),
    openPrepend(),
    ...(menuPages ? [] : mapBoxes(knobs, layout)),
    menuPages ? pageMenu(menuPages) : pageTabs(slots),
    prependBox("knobpageprep", "prepend knobpage", [PATCH_X + 400, PREPEND_Y]),
    ...knobs.flatMap((i) => [
      knob(i, layout),
      prependBox(`knobprep${i}`, `prepend knob ${i}`, [
        PATCH_X + ((i - 1) % 4) * 100,
        PREPEND_Y + 30 + Math.floor((i - 1) / 4) * 30,
      ]),
      text(`knoblabel${i}`, label(i), cellRect(layout, i, 0, LABEL_HEIGHT)),
      text(
        `knobname${i}`,
        "—",
        cellRect(layout, i, KNOB_TOP + KNOB_SIZE, layout.nameHeight),
      ),
      knobHelp(i, layout),
    ]),
  ];
}

/**
 * Cords from the panel's controls to the code box.
 *
 * @param mapping - Whether the panel has the Map toggle
 * @returns The panel's patchlines
 */
export function panelLines(mapping: boolean): Patchline[] {
  const knobs = Array.from({ length: KNOBS }, (_, i) => i + 1);
  const mapLines = [
    patchCord("mapmode", "mapprep"),
    patchCord("mapprep", "code"),
    ...knobs.flatMap((i) => [
      patchCord(`knobhelp${i}`, `knobclickprep${i}`),
      patchCord(`knobclickprep${i}`, "code"),
    ]),
  ];

  return [
    patchCord("openeditor", "openprep"),
    patchCord("openprep", "code"),
    patchCord("knobpage", "knobpageprep"),
    patchCord("knobpageprep", "code"),
    ...knobs.flatMap((i) => [
      patchCord(`knob${i}`, `knobprep${i}`),
      patchCord(`knobprep${i}`, "code"),
    ]),
    ...(mapping ? mapLines : []),
  ];
}

// Between the buttons and the tabs or menu. The wrapper hides it while the
// device is named after the plug-in.
function pluginName(pagesLeft: number, mapping: boolean): Json {
  const left =
    MARGIN + OPEN_WIDTH + MARGIN + (mapping ? MAP_WIDTH + MARGIN : 0);
  const right = pagesLeft - MARGIN;

  return {
    ...text("pluginname", "No plug-in loaded", [
      left,
      MARGIN,
      right - left,
      TOP_HEIGHT,
    ]),
    ...help(
      "Plug-in",
      "The plug-in loaded in this device. Hidden while the device is named after it.",
    ),
    textjustification: 0,
    fontsize: 10,
  };
}

function tabsLeft(slots: number): number {
  return MARGIN + COLUMNS * CELL_WIDTH - pageCount(slots) * TAB_WIDTH;
}

function menuLeft(): number {
  return MARGIN + COLUMNS * MENU_LAYOUT.cellWidth - MENU_WIDTH;
}

function pageCount(slots: number): number {
  return Math.ceil(slots / KNOBS);
}

// What Live's Info View shows for a control. Max keeps it as annotation_name
// and annotation on the box, and for a parameter-enabled box also in its
// valueof block as parameter_annotation_name and parameter_info.
function help(title: string, info: string): Json {
  return { annotation_name: title, annotation: info };
}

function parameterHelp(title: string, info: string): Json {
  return { parameter_annotation_name: title, parameter_info: info };
}

// A button, not a Live parameter: no automation, no undo step.
function openButton(): Json {
  return {
    id: "openeditor",
    maxclass: "live.text",
    varname: "openeditor",
    mode: 0, // button; live.text defaults to a toggle
    numinlets: 1,
    numoutlets: 2,
    outlettype: ["", ""],
    parameter_enable: 0,
    ...placed([MARGIN, MARGIN, OPEN_WIDTH, TOP_HEIGHT]),
    ...help("Open Plug-in", OPEN_HELP),
    text: "Open Plug-in",
  };
}

function openPrepend(): Json {
  return prependBox("openprep", "prepend openeditor", [PATCH_X, PREPEND_Y]);
}

// The Map toggle, and a prepend per knob cell for its clicks. The toggle is a
// Hidden Live parameter, like the tabs: without parameter mode a live.text
// toggle never lit in Live and couldn't be turned off. A click reaches the cell's ubutton only where the knob ignores the mouse, and
// the wrapper makes every knob do so in map mode.
function mapBoxes(knobs: number[], layout: Layout): Json[] {
  return [
    {
      id: "mapmode",
      maxclass: "live.text",
      varname: "mapmode",
      mode: 1, // toggle
      numinlets: 1,
      numoutlets: 2,
      outlettype: ["", ""],
      parameter_enable: 1,
      ...placed([MARGIN + OPEN_WIDTH + MARGIN, MARGIN, MAP_WIDTH, TOP_HEIGHT]),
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
    },
    prependBox("mapprep", "prepend mapmode", [PATCH_X + 200, PREPEND_Y]),
    ...knobs.map((i) =>
      prependBox(`knobclickprep${i}`, `prepend knobclick ${i}`, [
        PATCH_X + ((i - 1) % 4) * 100,
        PREPEND_Y + 160 + Math.floor((i - 1) / 4) * 30,
      ]),
    ),
    ...knobs.map((i) => armedBorder(i, layout)),
  ];
}

// A border around a knob's cell, shown by the wrapper while its slot is armed.
function armedBorder(i: number, layout: Layout): Json {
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
    ...placed(cellRect(layout, i, 0, KNOB_TOP + KNOB_SIZE + layout.nameHeight)),
  };
}

// Hidden, so the page isn't saved and adds no undo step.
function pageTabs(slots: number): Json {
  const pages = pageCount(slots);
  // Each tab is named for its first slot.
  const names = Array.from({ length: pages }, (_, p) => String(p * KNOBS + 1));

  return {
    id: "knobpage",
    maxclass: "live.tab",
    varname: "knobpage",
    num_lines_patching: 1,
    num_lines_presentation: 1,
    numinlets: 1,
    numoutlets: 3,
    outlettype: ["", "", "float"],
    parameter_enable: 1,
    ...placed([tabsLeft(slots), MARGIN, pages * TAB_WIDTH, TOP_HEIGHT]),
    ...help(TABS_TITLE, TABS_HELP),
    saved_attribute_attributes: {
      valueof: {
        ...parameterHelp(TABS_TITLE, TABS_HELP),
        parameter_longname: "knobpage",
        parameter_shortname: "knobpage",
        parameter_enum: names,
        parameter_mmax: pages - 1,
        parameter_type: 2,
        parameter_invisible: HIDDEN,
      },
    },
  };
}

// Hidden, like the tabs.
function pageMenu(pages: string[]): Json {
  return {
    id: "knobpage",
    maxclass: "live.menu",
    varname: "knobpage",
    numinlets: 1,
    numoutlets: 3,
    outlettype: ["", "", "float"],
    parameter_enable: 1,
    ...placed([menuLeft(), MARGIN, MENU_WIDTH, TOP_HEIGHT]),
    ...help(MENU_TITLE, MENU_HELP),
    saved_attribute_attributes: {
      valueof: {
        ...parameterHelp(MENU_TITLE, MENU_HELP),
        parameter_longname: "knobpage",
        parameter_shortname: "knobpage",
        parameter_enum: pages,
        parameter_mmax: pages.length - 1,
        parameter_type: 2,
        parameter_invisible: HIDDEN,
      },
    },
  };
}

function knob(i: number, layout: Layout): Json {
  const { x, y } = cell(layout, i);

  return {
    id: `knob${i}`,
    maxclass: "live.dial",
    varname: `knob${i}`,
    numinlets: 1,
    numoutlets: 2,
    outlettype: ["", "float"],
    parameter_enable: 1,
    active: 0,
    showname: 0,
    shownumber: 0,
    ...placed([
      x + (layout.cellWidth - KNOB_SIZE) / 2,
      y + KNOB_TOP,
      KNOB_SIZE,
      KNOB_SIZE,
    ]),
    ...help(KNOB_TITLE, KNOB_HELP),
    saved_attribute_attributes: {
      valueof: {
        ...parameterHelp(KNOB_TITLE, KNOB_HELP),
        parameter_longname: `knob${i}`,
        parameter_shortname: `knob${i}`,
        ...FLOAT_RANGE,
        parameter_invisible: HIDDEN,
      },
    },
  };
}

// An invisible box behind a knob's whole cell, with the knob's Info View text.
// It gets the hover over the labels, and over an unmapped knob, which ignores
// the mouse. A ubutton, because a transparent panel shows no Info View text.
function knobHelp(i: number, layout: Layout): Json {
  return {
    id: `knobhelp${i}`,
    maxclass: "ubutton",
    varname: `knobhelp${i}`,
    numinlets: 1,
    numoutlets: 4,
    outlettype: ["bang", "bang", "", "int"],
    hltcolor: [0, 0, 0, 0],
    ...placed(cellRect(layout, i, 0, KNOB_TOP + KNOB_SIZE + layout.nameHeight)),
    ...help(KNOB_TITLE, KNOB_HELP),
  };
}

function text(id: string, value: string, rect: Rect): Json {
  return {
    id,
    maxclass: "live.comment",
    varname: id,
    numinlets: 1,
    numoutlets: 0,
    fontsize: 9,
    textjustification: 1,
    ...placed(rect),
    text: value,
  };
}

function prependBox(
  id: string,
  value: string,
  at: [x: number, y: number],
): Json {
  return {
    id,
    maxclass: "newobj",
    text: value,
    numinlets: 1,
    numoutlets: 1,
    outlettype: [""],
    patching_rect: [at[0], at[1], 100, 22],
  };
}

// Shown in the panel at rect, and at the same spot (offset) in the patcher.
function placed(rect: Rect): Json {
  return {
    patching_rect: [PATCH_X + rect[0], PATCH_Y + rect[1], rect[2], rect[3]],
    presentation: 1,
    presentation_rect: rect,
  };
}

function cell(layout: Layout, i: number): { x: number; y: number } {
  const col = (i - 1) % COLUMNS;
  const row = Math.floor((i - 1) / COLUMNS);

  return {
    x: MARGIN + col * layout.cellWidth,
    y: layout.gridTop + row * layout.cellHeight,
  };
}

function cellRect(
  layout: Layout,
  i: number,
  top: number,
  height: number,
): Rect {
  const { x, y } = cell(layout, i);

  return [x, y + top, layout.cellWidth, height];
}
