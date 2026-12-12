// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

/**
 * @vitest-environment happy-dom
 */
import { fireEvent, render, screen } from "@testing-library/preact";
import { describe, expect, it, vi } from "vitest";
import { ThinkingSelector } from "#webui/components/settings/helpers/ThinkingSelector";

/**
 * Render the selector for an Anthropic model.
 * @param thinking - Stored setting
 * @param model - Model id
 * @returns The setter spy and the select
 */
function renderSelector(thinking: string, model = "claude-haiku-5-5") {
  const setThinking = vi.fn();

  render(
    <ThinkingSelector
      thinking={thinking}
      setThinking={setThinking}
      provider="anthropic"
      model={model}
    />,
  );

  return {
    setThinking,
    select: screen.getByRole("combobox") as HTMLSelectElement,
  };
}

describe("ThinkingSelector", () => {
  it("lists Default and the model's levels", () => {
    const { select } = renderSelector("Default");

    expect([...select.options].map((o) => o.value)).toStrictEqual([
      "Default",
      "Off",
      "Low",
      "Medium",
      "High",
      "Extra high",
      "Max",
    ]);
  });

  it("calls setThinking when a new option is selected", () => {
    const { setThinking, select } = renderSelector("Default");

    fireEvent.change(select, { target: { value: "Extra high" } });

    expect(setThinking).toHaveBeenCalledWith("Extra high");
  });

  it("shows a setting the model lacks as the level it runs", () => {
    // Opus 5.5 can't turn thinking off, so Off runs its lowest level.
    const { select } = renderSelector("Off", "claude-opus-5-5");

    expect(select.value).toBe("Low");
  });

  it("is disabled for a model with no thinking setting", () => {
    const setThinking = vi.fn();

    render(
      <ThinkingSelector
        thinking="Max"
        setThinking={setThinking}
        provider="vercel"
        model="xai/grok-5"
      />,
    );

    const select = screen.getByRole("combobox") as HTMLSelectElement;

    expect(select.disabled).toBe(true);
    expect(select.value).toBe("Default");
  });
});
