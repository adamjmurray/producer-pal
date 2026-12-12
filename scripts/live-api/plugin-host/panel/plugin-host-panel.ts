// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import {
  FLOAT_RANGE,
  type Json,
  type Patchline,
  patchCord,
} from "../plugin-host-patch.ts";
import { mapModeBoxes, mapModeLines } from "./plugin-host-map-mode.ts";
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
const OPEN_HELP = "Opens the plug-in's own window.";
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
  /^(pluginname|openeditor|openprep|mapmode|mapprep|knobpage|knobpageprep|knob(prep|clickprep|label|name|help|arm|unmap|unmapx|unmapprep)?\d+)$/;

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
    ...(menuPages
      ? []
      : mapModeBoxes(
          [MARGIN + OPEN_WIDTH + MARGIN, MARGIN, MAP_WIDTH, TOP_HEIGHT],
          // Taller than the cell's boxes: Max grows a two-line name past its
          // box. The bottom row's border ends at the panel's bottom edge.
          knobs.map((i) => cellRect(layout, i, 0, layout.cellHeight - 3)),
        )),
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

  return [
    patchCord("openeditor", "openprep"),
    patchCord("openprep", "code"),
    patchCord("knobpage", "knobpageprep"),
    patchCord("knobpageprep", "code"),
    ...knobs.flatMap((i) => [
      patchCord(`knob${i}`, `knobprep${i}`),
      patchCord(`knobprep${i}`, "code"),
    ]),
    ...(mapping ? mapModeLines(KNOBS) : []),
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
    ...placed(wholeCell(layout, i)),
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

function wholeCell(layout: Layout, i: number): Rect {
  return cellRect(layout, i, 0, KNOB_TOP + KNOB_SIZE + layout.nameHeight);
}
