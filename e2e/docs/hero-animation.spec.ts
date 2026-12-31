// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { expect, type Page, test } from "@playwright/test";
import { type HeroAnimationStrings } from "../../docs/.vitepress/localization/locale-strings.ts";
import { TRANSLATED_LOCALES } from "../../docs/.vitepress/localization/locales.ts";

const ANIMATION = "svg.prompt-to-music";
const PICKER = ".VPNavBarTranslations";

const ENGLISH: HeroAnimationStrings = {
  label:
    "Animation: typed prompts add an EQ to every track, copy a clip across an arrangement, add a synth with filter automation, then write clips of notes in Ableton Live",
  mixPrompt: ["EQ every track, high-pass all but drums and bass"],
  copyPrompt: [
    "copy the synth clip everywhere except the build-up",
    "and breakdown, add a slow LFO filter",
  ],
  serumPrompt: ["add a new track with Serum and automate the filter"],
  writePrompts: [
    ["make a four on the floor beat"],
    ["add a bassline in A minor"],
    ["now some mellow chords"],
    ["let me hear it"],
  ],
};

const HOMEPAGES: [string, HeroAnimationStrings][] = [
  ["/", ENGLISH],
  ...Object.entries(TRANSLATED_LOCALES).map(
    ([locale, { heroAnimation }]): [string, HeroAnimationStrings] => [
      `/${locale}/`,
      heroAnimation,
    ],
  ),
];

/** Seconds between two characters of an English prompt */
const TYPE_DELAY = 0.022;

/** How far a character may reach into the next one, for rounding and fonts */
const OVERLAP_SLACK = 0.5;

interface TypedPrompt {
  lines: string[];
  /** Right edge of the widest line, in the drawing's own units. */
  right: number;
  /** The furthest any character reaches into the next one on its line. */
  overlap: number;
  /** Seconds from the first character to the last. */
  typingTime: number;
}

test.describe("Homepage animation", () => {
  for (const [path, strings] of HOMEPAGES) {
    test(`is in the page's language on ${path}`, async ({ page }) => {
      await page.goto(path);
      await expectAnimation(page, strings);
    });

    test(`keeps the prompts on ${path} clear of the send button`, async ({
      page,
    }) => {
      await page.goto(path);

      const buttonLeft = await page
        .locator(`${ANIMATION} circle.send`)
        .evaluate(
          (circle) =>
            Number(circle.getAttribute("cx")) -
            Number(circle.getAttribute("r")),
        );

      for (const { lines, right, overlap } of await readPrompts(page)) {
        expect(lines.length, lines.join(" / ")).toBeLessThanOrEqual(2);
        expect(right, lines.join(" / ")).toBeLessThan(buttonLeft);
        expect(overlap, lines.join(" / ")).toBeLessThan(OVERLAP_SLACK);
      }
    });

    // The loop, with its presses of the send button, is timed to the English
    test(`types the prompts on ${path} in the time the English takes`, async ({
      page,
    }) => {
      await page.goto(path);

      const typed = await readPrompts(page);

      for (const [i, english] of allPrompts(ENGLISH).entries()) {
        const limit = (english.join("").length - 1) * TYPE_DELAY;

        expect(typed[i]?.typingTime, typed[i]?.lines.join(" / ")).toBeLessThan(
          limit + 0.001,
        );
      }
    });

    test.describe("without JavaScript", () => {
      test.use({ javaScriptEnabled: false });

      test(`is in the page's language in the HTML of ${path}`, async ({
        page,
      }) => {
        await page.goto(path);
        await expectAnimation(page, strings);
      });
    });

    test(`shows the first prompt on ${path} when motion is reduced`, async ({
      page,
    }) => {
      await page.emulateMedia({ reducedMotion: "reduce" });
      await page.goto(path);

      const prompts = page.locator(`${ANIMATION} .prompt`);

      await expect(prompts.first()).toHaveText(strings.mixPrompt.join(""));

      const scenes = page.locator(`${ANIMATION} > g:has(.prompt)`);

      await expect(scenes).toHaveCount(4);

      for (const [i, scene] of (await scenes.all()).entries()) {
        await expect(scene).toHaveCSS("opacity", i === 0 ? "1" : "0");
      }

      for (const char of await prompts.first().locator("tspan").all()) {
        await expect(char).toHaveCSS("opacity", "1");
      }
    });
  }

  test("follows a language switch, with the whole loop in step", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/");

    for (const name of ["Deutsch", "日本語", "English"]) {
      const [, strings] =
        HOMEPAGES.find(
          ([path]) => TRANSLATED_LOCALES[path.slice(1, -1)]?.label === name,
        ) ?? (["/", ENGLISH] as const);

      await page.locator(PICKER).hover();
      await page.locator(PICKER).getByRole("link", { name }).click();
      await expectAnimation(page, strings);
      await expect.poll(() => countLoopStarts(page)).toBe(1);
    }
  });
});

/**
 * Check the animation's label and every prompt.
 * @param page - A homepage
 * @param strings - The text it should have
 */
async function expectAnimation(
  page: Page,
  strings: HeroAnimationStrings,
): Promise<void> {
  await expect(page.locator(ANIMATION)).toHaveAttribute(
    "aria-label",
    strings.label,
  );
  expect((await readPrompts(page)).map(({ lines }) => lines)).toEqual(
    allPrompts(strings),
  );
}

/**
 * @param strings - The animation's text
 * @returns Every prompt's lines, in the order they are shown
 */
function allPrompts(strings: HeroAnimationStrings): string[][] {
  return [
    strings.mixPrompt,
    strings.copyPrompt,
    strings.serumPrompt,
    ...strings.writePrompts,
  ];
}

/**
 * Read the prompts as drawn, in the order they are shown.
 * @param page - A homepage
 * @returns Each prompt's text and measurements
 */
async function readPrompts(page: Page): Promise<TypedPrompt[]> {
  return page.locator(`${ANIMATION} .prompt`).evaluateAll((prompts) =>
    prompts.map((prompt) => {
      const chars = [...prompt.querySelectorAll("tspan")].map((char) => ({
        text: char.textContent,
        x: Number(char.getAttribute("x")),
        y: char.getAttribute("y"),
        right: Number(char.getAttribute("x")) + char.getComputedTextLength(),
        delay: parseFloat(char.style.animationDelay),
      }));
      const lines = [...new Set(chars.map(({ y }) => y))].map((y) =>
        chars.filter((char) => char.y === y),
      );

      return {
        lines: lines.map((line) => line.map(({ text }) => text).join("")),
        right: Math.max(...chars.map(({ right }) => right)),
        overlap: Math.max(
          ...lines.flatMap((line) =>
            line.slice(1).map((char, i) => (line[i]?.right ?? 0) - char.x),
          ),
        ),
        typingTime: Math.max(...chars.map(({ delay }) => delay)),
      };
    }),
  );
}

/**
 * Count the moments at which the animation's parts started their loop.
 * @param page - A homepage
 * @returns 1 when every part is in step
 */
async function countLoopStarts(page: Page): Promise<number> {
  return page
    .locator(ANIMATION)
    .evaluate(
      (svg) =>
        new Set(
          svg
            .getAnimations({ subtree: true })
            .map((animation: { startTime: unknown }) => animation.startTime),
        ).size,
    );
}
