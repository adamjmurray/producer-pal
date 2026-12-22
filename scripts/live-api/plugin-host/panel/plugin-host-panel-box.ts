// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { type Json } from "../plugin-host-patch.ts";

export type Rect = [x: number, y: number, width: number, height: number];

// Knobs and tabs are Live parameters set to Hidden: Live neither stores nor
// automates them, and they add no undo steps. Without parameter mode, live.tab
// shows no tabs and live.dial ignores its range.
export const HIDDEN = 2;
// In the patcher, each control sits at its panel position plus this offset.
export const PATCH_X = 1300;
const PATCH_Y = 20;

export const PREPEND_Y = PATCH_Y + 180;

/**
 * A `prepend` box in the patcher, outside the panel.
 *
 * @param id - Box id
 * @param value - The box's text
 * @param at - Patcher position
 * @returns The box
 */
export function prependBox(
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

/**
 * Shows a box in the panel at rect, and at the same spot (offset) in the
 * patcher.
 *
 * @param rect - Panel rectangle
 * @returns The box's placement attributes
 */
export function placed(rect: Rect): Json {
  return {
    patching_rect: [PATCH_X + rect[0], PATCH_Y + rect[1], rect[2], rect[3]],
    presentation: 1,
    presentation_rect: rect,
  };
}

/**
 * What Live's Info View shows for a box. Max keeps it as annotation_name and
 * annotation on the box.
 *
 * @param title - Info View title
 * @param info - Info View text
 * @returns The box's annotation attributes
 */
export function help(title: string, info: string): Json {
  return { annotation_name: title, annotation: info };
}

/**
 * The Info View text of a parameter-enabled box, which Max also keeps in its
 * valueof block.
 *
 * @param title - Info View title
 * @param info - Info View text
 * @returns The valueof block's annotation attributes
 */
export function parameterHelp(title: string, info: string): Json {
  return { parameter_annotation_name: title, parameter_info: info };
}
