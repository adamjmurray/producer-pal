// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { expect, test } from "@playwright/test";
import {
  SKILLS_RECEIVED_ANSWER,
  SKILLS_RECEIVED_QUESTION,
} from "#evals/scenarios/defs/workflow/connect/helpers/skills-received-question.ts";
import { DEFAULT_MODEL_CONFIGS } from "./model-configs-test-helpers";
import { expectReplies, quickConnect } from "./webui-test-helpers";

// The connect result is long, and a chat that cut it would leave the model
// without most of the Skills. The question asks for a line from the middle.
for (const config of DEFAULT_MODEL_CONFIGS) {
  test.describe(`${config.providerLabel} ${config.modelLabel}`, () => {
    test.setTimeout(150000);

    test("the Skills reach the model whole", async ({ page }) => {
      await quickConnect(page, config);

      const input = page.getByRole("textbox", { name: "Message" });

      // Real keystrokes: `fill()` goes through Chromium's IME path, which
      // CodeMirror treats as a composition and then swallows the Enter.
      await input.click();
      await input.pressSequentially(SKILLS_RECEIVED_QUESTION);
      await input.press("Enter");
      await expectReplies(page, 2);

      await expect(
        page.getByTestId("assistant-message-bubble").last(),
      ).toContainText(SKILLS_RECEIVED_ANSWER);
    });
  });
}
