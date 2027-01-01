// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { z } from "zod";
import { addressingAliases } from "#src/tools/shared/schema/addressing-params.ts";
import { defineTool } from "#src/tools/shared/tool-framework/define-tool.ts";
import { deprecatedParam } from "#src/tools/shared/tool-framework/hidden-param.ts";
import { actionReadsTimeline } from "./helpers/playback/playback-action-params.ts";
import { scenePathFromIndex } from "#src/tools/shared/validation/helpers/path-from-index.ts";

const PLAY_SYNCED = "play-session-clips-synced";

export const toolDefPlayback = defineTool("ppal-playback", {
  title: "Playback",
  description: "Control playback of the arrangement and session scenes/clips.",

  annotations: {
    readOnlyHint: false,
    destructiveHint: true,
  },

  // Firing and stopping session clips leave the Set alone, except a synced
  // launch: it may write launch quantizations, which Live logs as an undo step.
  // It says at run time whether it did. The timeline actions write the
  // arrangement start or loop, a scene can carry its own tempo or time
  // signature, and recording into a slot makes a clip, so those may change it.
  changesSet: ({ action, record }) =>
    typeof action !== "string" ||
    action === "play-scene" ||
    action === PLAY_SYNCED ||
    (action === "play-session-clips" && record === true) ||
    actionReadsTimeline(action),

  // These answer once the transport has stopped. A read sent along with one is
  // of what it played, so it has to wait. Not a synced launch, which is queued as
  // a write: a stop sent before its clips fire would end its wait for the loop
  // start, and the clips would then fire and play.
  holdsQueue: ({ action, endTime, endAfter }) =>
    action === "wait-for-stop" ||
    ((endTime != null || endAfter != null) && action !== PLAY_SYNCED),

  // Not stop-all-session-clips: the transport would run on to the end of the
  // hold, and its result would claim a full play of clips that were silenced.
  skipsHold: ({ action }) => action === "stop",

  startsPlayback: ({ action }) =>
    typeof action === "string" && action.startsWith("play-"),

  inputSchema: {
    action: z
      .enum([
        "play-arrangement",
        "update-arrangement",
        "play-scene",
        "play-session-clips",
        PLAY_SYNCED,
        "stop-session-clips",
        "stop-all-session-clips",
        "stop",
        "wait-for-stop",
      ])
      .describe(
        `play-arrangement: from startTime, or from wherever it already is; with endTime it stops there by itself
update-arrangement: set startTime and/or loop, without playing
play-scene: all clips in scene
play-session-clips: by id(s) or path(s); a group track's slot fires the tracks inside it
play-session-clips-synced: same, but they come in at the next loop start of the clips already playing, restarting nothing playing; may wait for it
stop-session-clips: by id(s) or path(s); stops each slot's whole track (a group track: all inside it)
(all three answer with clip: {id, path} per target, in order; {id|path, ok:false, detail} for one not reached)
stop-all-session-clips: all
stop: session and arrangement, at once, so one sent along with a timed play cuts it short (a synced one: the stop waits for it); takes startTime to park the next play
wait-for-stop: no other args; holds again for a stop that answered still playing
(a call with endTime or endAfter holds up to ~30s and answers autoStop: stopped, or still playing with the time left)`,
      ),
    startTime: z
      .string()
      .optional()
      .describe(
        "where arrangement playback starts, and restarts from if it's already " +
          "playing. Stays put until something changes it: bar|beat in song " +
          "meter, or loc:<locator name or id> (e.g. '5|1' or 'loc:Verse')",
      ),
    endTime: z
      .string()
      .optional()
      .describe(
        "play-arrangement: stop here, to play one section: bar|beat or " +
          "loc:<locator>. Needs loop:false when the loop would wrap first",
      ),
    endAfter: z
      .string()
      .optional()
      .describe(
        "play-arrangement, play-scene, play-session-clips(-synced): stop the " +
          "transport once this much has played, loop wraps included: " +
          "'4bar', 'n/4', '1bar+n/4' (song meter)",
      ),
    record: z
      .boolean()
      .optional()
      .describe(
        "record armed tracks. play-arrangement: into the arrangement until " +
          "the transport stops or a play-arrangement without record, each " +
          "take a new clip (audio: its sample file is the recording) " +
          "replacing what was in the range. Playing session clips stop (copy " +
          "one to the arrangement first to capture it); in a take with no " +
          "set end, ones launched later are recorded too. " +
          "play-session-clips: into each empty slot named on an armed track " +
          "(a slot with a clip just plays)",
      ),
    slotRecordLength: z
      .string()
      .optional()
      .describe(
        "play-session-clips with record: how long an empty slot records, " +
          "then its new clip plays: '4bar', 'n/4', '1bar+n/4' (song meter; " +
          "Live rounds it up to the global launch quantization). Default: " +
          "until stopped. Or comma-separated, one per slot named",
      ),
    startLocator: deprecatedParam(z.coerce.string().optional(), {
      replacedBy: "startTime",
    }),
    loop: z.boolean().optional().describe("arrangement loop?"),
    loopStart: z
      .string()
      .optional()
      .describe("bar|beat (song meter) or loc:<locator>; turns the loop on"),
    loopStartLocator: deprecatedParam(z.coerce.string().optional(), {
      replacedBy: "loopStart",
    }),
    loopEnd: z
      .string()
      .optional()
      .describe("bar|beat (song meter) or loc:<locator>; turns the loop on"),
    loopEndLocator: deprecatedParam(z.coerce.string().optional(), {
      replacedBy: "loopEnd",
    }),
    id: z.coerce
      .string()
      .optional()
      .describe(
        "clip id(s), comma-separated; for play-scene, a scene id (or a clip id in that scene)",
      ),

    ...addressingAliases(),
    path: z.coerce
      .string()
      .optional()
      .describe(
        "clip slot(s) 't<track>/s<scene>', both 0-based, comma-separated (e.g., 't0/s1' or 't0/s1,t2/s3'); " +
          "for play-scene, a scene 's<scene>' (e.g., 's3') or any position in it",
      ),

    slots: deprecatedParam(z.coerce.string().optional(), {
      replacedBy: "path",
    }),
    sceneIndex: deprecatedParam(z.coerce.number().int().min(0).optional(), {
      replacedBy: "path",
      example: scenePathFromIndex,
    }),
  },
});
