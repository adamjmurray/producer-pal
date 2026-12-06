// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

/**
 * @vitest-environment happy-dom
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  browserOwnsSmallModelMode,
  deviceNotationToSeed,
  loadBrowserNotation,
  saveBrowserNotation,
} from "#webui/hooks/settings/helpers/browser-only-settings";
import { saveSmallModelMode } from "#webui/hooks/settings/helpers/chat-settings-storage";
import { openPageAt } from "#webui/test-utils/page-origin-test-helpers";

const PHONE_PAGE = "http://192.168.1.20:3350/chat-ui.html";

afterEach(() => {
  vi.restoreAllMocks();
  localStorage.clear();
});

describe("on Live's computer", () => {
  it("never stores or uses a browser notation", () => {
    saveBrowserNotation("stark");

    expect(localStorage).toHaveLength(0);
    expect(loadBrowserNotation()).toBeNull();
    expect(deviceNotationToSeed("midi-json")).toBe("midi-json");
  });

  it("lets the device's small model mode through", () => {
    saveSmallModelMode(true);

    expect(browserOwnsSmallModelMode()).toBe(false);
  });
});

describe("on another device", () => {
  it("follows the device until a Save here", () => {
    openPageAt(PHONE_PAGE);

    expect(loadBrowserNotation()).toBeNull();
    expect(deviceNotationToSeed("midi-json")).toBe("midi-json");
    expect(browserOwnsSmallModelMode()).toBe(false);
  });

  it("keeps its own values after a Save here", () => {
    openPageAt(PHONE_PAGE);
    saveBrowserNotation("stark");
    saveSmallModelMode(false);

    expect(loadBrowserNotation()).toBe("stark");
    expect(deviceNotationToSeed("midi-json")).toBeNull();
    expect(browserOwnsSmallModelMode()).toBe(true);
  });

  it("ignores a stored notation that isn't one", () => {
    openPageAt(PHONE_PAGE);
    localStorage.setItem("producer_pal_notation", "abc");

    expect(loadBrowserNotation()).toBeNull();
  });
});
