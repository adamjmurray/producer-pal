// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

/**
 * Scenario: the Skills in the connect result reach the model
 *
 * Some clients cut a long tool result or save it to a file. The question asks
 * for a line from the middle of the Skills, which a cut or a partial read
 * misses. See `dev/clients/long-tool-results.md`.
 */

import { CONNECT_MESSAGE } from "../../../helpers/seed-connect/seed-connect.ts";
import { type EvalScenario } from "../../../types.ts";
import {
  SKILLS_RECEIVED_ANSWER,
  SKILLS_RECEIVED_QUESTION,
} from "./helpers/skills-received-question.ts";

export const connectSkillsReceived: EvalScenario = {
  id: "connect-skills-received",
  tags: ["workflow"],
  description: "The Skills in the connect result reach the model whole",
  kind: "regression",
  liveSet: "basic-midi-4-track",
  judgeAdvisory: true,

  messages: [CONNECT_MESSAGE, SKILLS_RECEIVED_QUESTION],

  // The model's own connect call is the thing under test: a seeded turn skips
  // whatever the client does to a long result.
  seedConnect: false,

  assertions: [
    {
      type: "custom",
      description: "Quotes the first line under Device Paths",
      assert: (turns) => {
        const answer = turns[1]?.assistantResponse ?? "";

        if (!SKILLS_RECEIVED_ANSWER.test(answer)) {
          throw new Error(`Skills cut: the model answered "${answer}"`);
        }

        return true;
      },
    },
  ],
};
