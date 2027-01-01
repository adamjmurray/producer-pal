// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

/**
 * @vitest-environment happy-dom
 */
import "fake-indexeddb/auto";
import { act, renderHook } from "@testing-library/preact";
import { beforeEach, describe, expect, it } from "vitest";
import { useSettings } from "#webui/hooks/settings/use-settings";
import { flushLoad } from "#webui/hooks/settings/tests/use-settings-test-helpers";

const STORAGE_KEY = "producer_pal_small_model_mode";

describe("useSmallModelSetting, through useSettings", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it.each([
    { browser: "true", device: false },
    { browser: "false", device: true },
    { browser: null, device: true },
  ])(
    "cancel keeps the device's $device when the browser saved $browser",
    async ({ browser, device }) => {
      if (browser != null) {
        localStorage.setItem(STORAGE_KEY, browser);
      }

      const { result } = renderHook(() => useSettings());

      await act(() => result.current.seedSmallModelMode(device));
      await act(() => result.current.cancelSettings());

      expect(result.current.smallModelMode).toBe(device);

      // An unsaved edit goes back to the device's value too.
      await act(() => result.current.setSmallModelMode(!device));
      expect(result.current.smallModelMode).toBe(!device);
      await act(() => result.current.cancelSettings());

      expect(result.current.smallModelMode).toBe(device);
    },
  );

  // Another device with its own saved value, or voice mode: neither takes the
  // device's value.
  it("cancel goes back to the browser's saved value when nothing seeds it", async () => {
    localStorage.setItem(STORAGE_KEY, "true");
    const { result } = renderHook(() => useSettings());

    await act(() => result.current.setSmallModelMode(false));
    await act(() => result.current.cancelSettings());

    expect(result.current.smallModelMode).toBe(true);
  });

  it("cancel goes back to the last saved value", async () => {
    const { result } = renderHook(() => useSettings());

    await flushLoad();
    await act(() => result.current.seedSmallModelMode(false));
    await act(() => result.current.setSmallModelMode(true));
    await act(async () => {
      await result.current.saveSettings();
    });
    expect(localStorage.getItem(STORAGE_KEY)).toBe("true");

    await act(() => result.current.setSmallModelMode(false));
    await act(() => result.current.cancelSettings());

    expect(result.current.smallModelMode).toBe(true);
  });
});
