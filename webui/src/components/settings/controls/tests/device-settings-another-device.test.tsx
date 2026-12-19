// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

/**
 * @vitest-environment happy-dom
 */
import { fireEvent, render, screen } from "@testing-library/preact";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ToolToggles } from "#webui/components/settings/controls/ToolToggles";
import { BrowserOnlyNote } from "#webui/components/settings/helpers/BrowserOnlyNote";
import { openPageAt } from "#webui/test-utils/page-origin-test-helpers";

// The device refuses its own settings from a phone, so the device-wide Live
// API toggle is read-only there.
describe("ToolToggles on another device", () => {
  const setLiveApiEnabled = vi.fn();

  beforeEach(() => {
    openPageAt("http://192.168.1.20:3350/chat-ui.html");
    render(
      <ToolToggles
        tools={[{ id: "ppal-connect", name: "Connect to Ableton" }]}
        mcpStatus="connected"
        enabledTools={{}}
        setEnabledTools={vi.fn()}
        liveApiEnabled={true}
        setLiveApiEnabled={setLiveApiEnabled}
        liveApiForcedOn={false}
        notation="barbeat"
        setNotation={vi.fn()}
      />,
    );
  });

  afterEach(() => {
    vi.restoreAllMocks();
    setLiveApiEnabled.mockClear();
  });

  it("shows the device's Live API value read-only, and says why", () => {
    const checkbox = screen.getByLabelText("Live API") as HTMLInputElement;

    expect(checkbox.checked).toBe(true);
    expect(checkbox.disabled).toBe(true);
    expect(screen.getByText("Change on Live's computer")).toBeDefined();

    fireEvent.click(checkbox);
    expect(setLiveApiEnabled).not.toHaveBeenCalled();
  });

  it.each(["Enable default toolset", "Disable all"])(
    "%s leaves the Live API toggle alone",
    (name) => {
      fireEvent.click(screen.getByRole("button", { name }));

      expect(setLiveApiEnabled).not.toHaveBeenCalled();
    },
  );

  it("marks notation as this browser only", () => {
    expect(screen.getByText("This browser only")).toBeDefined();
  });
});

describe("BrowserOnlyNote", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("shows on another device", () => {
    openPageAt("https://abc.trycloudflare.com/chat-ui.html");
    render(<BrowserOnlyNote />);

    expect(screen.getByText("This browser only")).toBeDefined();
  });

  it("shows nothing on Live's computer", () => {
    const { container } = render(<BrowserOnlyNote />);

    expect(container.textContent).toBe("");
  });
});
