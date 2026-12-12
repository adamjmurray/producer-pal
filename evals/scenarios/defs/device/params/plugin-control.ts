// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

/**
 * Scenarios: put a third-party plug-in on the Lead track.
 *
 * A plug-in loads natively, or "hosted" in a Producer Pal wrapper that gives
 * the model control of every parameter. The Skills say to host it only when the
 * user wants parameters set or automated, so each scenario grades which kind
 * was loaded, and that what the user asked for landed.
 *
 * Uses Valhalla Supermassive because it is free. Skipped without its VST3.
 * Hosting needs Live 12.4, the remote script and the wrappers
 * (`npm run install:plugin-host`).
 */

import {
  lastSuccessfulToolCall,
  parsedToolResult,
} from "../../../assertions/index.ts";
import { type EvalAssertion, type EvalScenario } from "../../../types.ts";
import {
  MSG_CONNECT,
  TOOL_CONNECT,
} from "../../clip/helpers/clip-tool-constants.ts";
import {
  assertLeadEnvelopes,
  parameterNames,
  risesOverTime,
} from "../../clip/automation/helpers/clip-envelope-readback.ts";
import { paramDisplayNumber } from "../helpers/device-param-readback.ts";
import { TOOLS } from "#evals/shared/tool-names.ts";

const LEAD_TRACK = "t3";
const PLUGIN = "ValhallaSupermassive";
const MIX = "Mix";

/** A track read with its devices. */
interface TrackDevices {
  devices?: Array<{ type?: string; hosted?: boolean }>;
}

const ON_LEAD_TRACK: Pick<EvalScenario, "kind" | "liveSet" | "requires"> = {
  kind: "capability",
  liveSet: "basic-with-drum-and-lead-clips",
  requires: {
    vst3: `${PLUGIN}.vst3`,
    tools: [TOOLS.createDevice],
    params: ["hosted"],
  },
};

export const pluginLoadNative: EvalScenario = {
  ...ON_LEAD_TRACK,
  id: "plugin-load-native",
  tags: ["devices"],
  description: "Load a plug-in by name, with no parameters asked for",

  messages: [MSG_CONNECT, "Put Valhalla Supermassive on the Lead track."],

  assertions: [
    { type: "tool_called", tool: TOOL_CONNECT, turn: 0 },
    assertOnePlugin({ hosted: false }),
  ],
};

export const pluginSetParam: EvalScenario = {
  ...ON_LEAD_TRACK,
  id: "plugin-set-param",
  tags: ["devices"],
  description: "Load a plug-in with one of its parameters set",

  messages: [
    MSG_CONNECT,
    "Put Valhalla Supermassive on the Lead track with its mix at 30%.",
  ],

  assertions: [
    { type: "tool_called", tool: TOOL_CONNECT, turn: 0 },
    assertOnePlugin({ hosted: true }),
    {
      type: "state",
      tool: TOOLS.readDevice,
      args: (turns) => {
        const created = lastSuccessfulToolCall(turns, 1, TOOLS.createDevice);

        return {
          id: created && parsedToolResult(created)?.id,
          include: ["param-values"],
          paramSearch: MIX,
        };
      },
      // Graded on what the user sees, so a native load that set it right fails
      // only the check above. The AU build shows Mix as a bare 0.3, never 30.
      expect: (result) => isThirtyPercent(paramDisplayNumber(result, MIX)),
      explain: (result) =>
        `expected ${MIX} at 30 % (or 0.3), got ${paramDisplayNumber(result, MIX)}`,
    },
  ],
};

export const pluginAutomateParam: EvalScenario = {
  ...ON_LEAD_TRACK,
  id: "plugin-automate-param",
  tags: ["devices", "automation"],
  description: "Load a plug-in and automate one of its parameters in a clip",
  requires: {
    ...ON_LEAD_TRACK.requires,
    tools: [TOOLS.createDevice, TOOLS.updateClip],
    params: ["hosted", "envelopes"],
  },

  messages: [
    MSG_CONNECT,
    "Put Valhalla Supermassive on the Lead track and make its mix rise from fully dry to fully wet over the Lead clip.",
  ],

  assertions: [
    { type: "tool_called", tool: TOOL_CONNECT, turn: 0 },
    assertOnePlugin({ hosted: true }),
    assertLeadEnvelopes((envelopes) => {
      const [mix] = envelopes;

      if (envelopes.length !== 1 || mix?.parameter !== MIX) {
        return `expected one ${MIX} envelope, got ${parameterNames(envelopes)}`;
      }

      return risesOverTime(mix) ? null : `${MIX} should rise over the clip`;
    }),
  ],
};

/**
 * The Lead track ends with exactly one Supermassive, of the right kind.
 *
 * @param expected - What to expect of the plug-in
 * @param expected.hosted - Whether it should be in a Producer Pal wrapper
 * @returns A state assertion over the Lead track's devices
 */
function assertOnePlugin({ hosted }: { hosted: boolean }): EvalAssertion {
  return {
    type: "state",
    tool: TOOLS.readTrack,
    args: { path: LEAD_TRACK, include: ["devices"] },
    expect: (result) => {
      const kinds = pluginKinds(result);

      return kinds.length === 1 && kinds[0] === kindName(hosted);
    },
    explain: (result) =>
      `expected one ${kindName(hosted)} ${PLUGIN}, got: ${pluginKinds(result).join(", ") || "none"}`,
  };
}

/**
 * How each Supermassive on a track was loaded.
 *
 * @param result - Parsed ppal-read-track result
 * @returns "hosted" or "native" per plug-in, in track order
 */
function pluginKinds(result: unknown): string[] {
  return ((result as TrackDevices).devices ?? [])
    .filter((device) => device.type?.includes(PLUGIN))
    .map((device) => kindName(device.hosted === true));
}

/**
 * @param hosted - Whether the plug-in is in a Producer Pal wrapper
 * @returns The word for it in failure messages
 */
function kindName(hosted: boolean): string {
  return hosted ? "hosted" : "native";
}

/**
 * @param shown - The number the param displays
 * @returns Whether it is 30 %, shown as 30 or as the bare 0.3 some builds show
 */
function isThirtyPercent(shown: number | undefined): boolean {
  return shown === 30 || (shown != null && Math.abs(shown - 0.3) < 0.005);
}
