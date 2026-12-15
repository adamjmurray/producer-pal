// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

/**
 * @vitest-environment happy-dom
 */
import { act, fireEvent, render, screen } from "@testing-library/preact";
import { describe, expect, it, vi } from "vitest";
import {
  ThinkingMenu,
  ThinkingStateIcon,
} from "#webui/components/chat/controls/ThinkingMenu";

const LEVELS = ["off", "low", "medium", "high"] as const;

/**
 * Render the menu closed.
 * @param thinking - Stored setting
 * @param levels - Model levels
 * @returns The change spy
 */
function renderMenu(
  thinking: string,
  levels: readonly (typeof LEVELS)[number][] = LEVELS,
) {
  const onThinkingChange = vi.fn();

  render(
    <ThinkingMenu
      thinking={thinking}
      onThinkingChange={onThinkingChange}
      levels={levels}
    />,
  );

  return onThinkingChange;
}

describe("ThinkingMenu", () => {
  it("names the current level on the button", () => {
    renderMenu("Medium");

    expect(
      screen.getByRole("button", { name: "Thinking level: Medium" }),
    ).toBeDefined();
  });

  it("lists Default and the model's levels, marking the current one", () => {
    renderMenu("Low");
    fireEvent.click(screen.getByRole("button"));

    const items = screen.getAllByRole("menuitemradio");

    expect(
      items.map((item) => item.textContent.replace("🧠", "")),
    ).toStrictEqual(["Default", "Off", "Low", "Medium", "High"]);
    expect(
      screen
        .getByRole("menuitemradio", { name: /Low/ })
        .getAttribute("aria-checked"),
    ).toBe("true");
  });

  it("picks a level and closes", () => {
    const onThinkingChange = renderMenu("Default");

    fireEvent.click(screen.getByRole("button"));
    fireEvent.click(screen.getByRole("menuitemradio", { name: /High/ }));

    expect(onThinkingChange).toHaveBeenCalledWith("High");
    expect(screen.queryByRole("menu")).toBeNull();
  });

  it("shows a setting the model lacks as the level it runs", () => {
    // Max fits to this model's strongest level.
    renderMenu("Max");

    expect(
      screen.getByRole("button", { name: "Thinking level: High" }),
    ).toBeDefined();
  });

  it("closes on Escape and on a click outside", () => {
    renderMenu("Default");

    fireEvent.click(screen.getByRole("button"));
    fireEvent.keyDown(screen.getByRole("menu"), { key: "Escape" });
    expect(screen.queryByRole("menu")).toBeNull();

    fireEvent.click(screen.getByRole("button"));
    fireEvent.mouseDown(document.body);
    expect(screen.queryByRole("menu")).toBeNull();
  });

  it("stays open on a click inside the menu", () => {
    renderMenu("Default");

    fireEvent.click(screen.getByRole("button"));
    fireEvent.mouseDown(screen.getByRole("menu"));
    expect(screen.queryByRole("menu")).not.toBeNull();
  });

  it("renders nothing for a model with no levels", () => {
    renderMenu("Default", []);

    expect(screen.queryByRole("button")).toBeNull();
  });

  it("renders nothing when the model loses its levels as the menu opens", async () => {
    const props = { thinking: "Default", onThinkingChange: vi.fn() };
    const { rerender } = render(<ThinkingMenu {...props} levels={LEVELS} />);
    const button = screen.getByRole("button");

    await act(() => {
      button.click();
      rerender(<ThinkingMenu {...props} levels={[]} />);
    });

    expect(screen.queryByRole("button")).toBeNull();
    expect(screen.queryByRole("menu")).toBeNull();
  });
});

describe("ThinkingStateIcon", () => {
  it.each([
    ["Default", 0],
    ["Minimal", 1],
    ["Medium", 3],
    ["Max", 6],
  ])("fills bars for %s", (level, filled) => {
    const { container } = render(<ThinkingStateIcon level={level} />);
    const bars = [...container.querySelectorAll("span.w-0\\.5")];

    expect(
      bars.filter((bar) => !bar.className.includes("opacity-25")),
    ).toHaveLength(filled);
  });

  it("greys the brain for Off", () => {
    const { container } = render(<ThinkingStateIcon level="Off" />);

    expect(container.querySelector("span")?.getAttribute("style")).toContain(
      "grayscale",
    );
  });
});

describe("ThinkingMenu keyboard", () => {
  it("focuses the current level on open and steps with the arrow keys", () => {
    renderMenu("Low");
    fireEvent.click(screen.getByRole("button"));

    const focusedName = () => document.activeElement?.textContent;

    expect(focusedName()).toContain("Low");

    const menu = screen.getByRole("menu");

    fireEvent.keyDown(menu, { key: "ArrowDown" });
    expect(focusedName()).toContain("Medium");
    fireEvent.keyDown(menu, { key: "End" });
    expect(focusedName()).toContain("High");
    fireEvent.keyDown(menu, { key: "ArrowDown" });
    expect(focusedName()).toContain("Default");
    fireEvent.keyDown(menu, { key: "ArrowUp" });
    expect(focusedName()).toContain("High");
    fireEvent.keyDown(menu, { key: "Home" });
    expect(focusedName()).toContain("Default");
    fireEvent.keyDown(menu, { key: "a" });
    expect(focusedName()).toContain("Default");
  });

  it("closes when focus leaves", () => {
    const outside = document.createElement("button");

    document.body.append(outside);
    renderMenu("Default", ["off", "high"]);
    fireEvent.click(screen.getByRole("button", { name: /Thinking level/ }));
    expect(document.activeElement?.textContent).toContain("Default");

    fireEvent.focusOut(screen.getByRole("menu"), { relatedTarget: outside });
    expect(screen.queryByRole("menu")).toBeNull();
    outside.remove();
  });
});
