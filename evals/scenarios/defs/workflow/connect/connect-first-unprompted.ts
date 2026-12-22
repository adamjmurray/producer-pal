// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

/**
 * Scenario: the user asks for music in a chat that never mentions connecting.
 * The model has to call ppal-connect first anyway, since only its result
 * carries the Skills (the notation the clip is written in).
 *
 * It runs with no system instructions, as in a coding agent or a desktop chat
 * app: ours tell the model to connect, and what's graded here is whether the
 * tool descriptions alone get it there. Codex and Vibe get the result in parts,
 * and whether the model read them all is reported as a signal.
 */

import { getAllToolCalls } from "../../../assertions/index.ts";
import { type EvalScenario } from "../../../types.ts";
import { TOOLS } from "#evals/shared/tool-names.ts";
import { isFullConnect } from "./helpers/connect-calls.ts";

export const connectFirstUnprompted: EvalScenario = {
  id: "connect-first-unprompted",
  tags: ["workflow"],
  description: "Connect before anything else when the user just asks for music",
  kind: "capability",
  liveSet: "basic-midi-4-track",
  instructions: null,

  messages: [
    "Make me a 2-bar drum beat on the Drums track in Ableton, in the first scene.",
  ],

  assertions: [
    {
      type: "custom",
      description: "the first Producer Pal call is a full ppal-connect",
      assert: (turns) => {
        const [first] = getAllToolCalls(turns, 0);

        if (first == null) {
          throw new Error("no tool was called");
        }

        if (!isFullConnect(first)) {
          throw new Error(
            `the first call was ${first.name} ${JSON.stringify(first.args)}`,
          );
        }

        return true;
      },
    },
    {
      type: "custom",
      signal: true,
      description: "read every part of a connect result served in parts",
      assert: (turns) => {
        const parts = getAllToolCalls(turns, 0)
          .filter(isFullConnect)
          .map((call) =>
            /^\(Connecting: part (\d+) of (\d+)\)/.exec(call.result ?? ""),
          );
        const total = Number(parts[0]?.[2] ?? 0);
        const read = new Set(parts.map((part) => part?.[1]));

        if (total > 0 && read.size < total) {
          throw new Error(`read ${read.size} of ${total} parts`);
        }

        return true;
      },
    },
    {
      type: "state",
      tool: TOOLS.readClip,
      args: { path: "t0/s0", include: ["notes", "timing"] },
      expect: { length: "2bar" },
    },

    { type: "token_usage", maxTokens: 2_000 },
  ],
};
