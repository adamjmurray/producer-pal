// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

/**
 * What an update can change that Live renders into a frozen track's audio, by
 * what its write tells `noteLanded`. The rest is heard (a trim plays another
 * slice of that audio) or makes no sound. A new change of this kind goes here,
 * or a frozen track's entry won't say it isn't heard.
 */
export const RENDERED_CHANGES = {
  notes: "notes",
  loopDoubled: "loop doubled",
  quantize: "quantize",
  audioParams: "audio params",
  warpMarkers: "warp markers",
} as const;
