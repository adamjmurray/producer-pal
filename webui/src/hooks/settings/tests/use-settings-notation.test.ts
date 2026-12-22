// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

/**
 * @vitest-environment happy-dom
 */
import "fake-indexeddb/auto";
import { renderHook, act } from "@testing-library/preact";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useSettings } from "#webui/hooks/settings/use-settings";
import { openPageAt } from "#webui/test-utils/page-origin-test-helpers";
import { flushLoad } from "./use-settings-test-helpers";

describe("useSettings notation", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("starts not dirty and reports the default notation", () => {
    const { result } = renderHook(() => useSettings());

    expect(result.current.notation).toBe("barbeat");
    expect(result.current.notationDirty).toBe(false);
    // The default is a guess, not an answer: the chat's first-send gate relies
    // on this being false so it doesn't lock a notation nobody chose.
    expect(result.current.notationKnown).toBe(false);
  });

  it("setNotation marks dirty and updates the value", async () => {
    const { result } = renderHook(() => useSettings());

    await act(() => {
      result.current.setNotation("midi-json");
    });

    expect(result.current.notation).toBe("midi-json");
    expect(result.current.notationDirty).toBe(true);
    expect(result.current.notationKnown).toBe(true);
  });

  it("seedNotation updates the value without marking dirty", async () => {
    const { result } = renderHook(() => useSettings());

    await act(() => {
      result.current.seedNotation("stark");
    });

    expect(result.current.notation).toBe("stark");
    expect(result.current.notationDirty).toBe(false);
    expect(result.current.notationKnown).toBe(true);
  });

  it("keeps notationKnown true once known, even after cancelSettings", async () => {
    // Monotonic on purpose: cancel reverts the user's pending edit, but the
    // notation is no longer an unanswered question, so the gate must not
    // re-arm and park a later send.
    const { result } = renderHook(() => useSettings());

    await act(() => {
      result.current.seedNotation("stark");
    });
    await act(() => {
      result.current.setNotation("midi-json");
    });
    await act(() => {
      result.current.cancelSettings();
    });

    expect(result.current.notationKnown).toBe(true);
  });

  it("saveSettings clears the dirty flag", async () => {
    const { result } = renderHook(() => useSettings());

    await flushLoad();
    await act(() => {
      result.current.setNotation("midi-json");
    });
    expect(result.current.notationDirty).toBe(true);

    await act(async () => {
      await result.current.saveSettings();
    });
    expect(result.current.notationDirty).toBe(false);
  });

  it("cancelSettings clears the dirty flag", async () => {
    const { result } = renderHook(() => useSettings());

    await act(() => {
      result.current.setNotation("midi-json");
    });
    expect(result.current.notationDirty).toBe(true);

    await act(() => {
      result.current.cancelSettings();
    });
    expect(result.current.notationDirty).toBe(false);
  });

  describe("on another device", () => {
    beforeEach(() => {
      openPageAt("http://192.168.1.20:3350/chat-ui.html");
    });

    afterEach(() => {
      vi.restoreAllMocks();
    });

    it("saves the notation in this browser and starts from it next time", async () => {
      const first = renderHook(() => useSettings());

      await flushLoad();
      await act(() => {
        first.result.current.setNotation("stark");
      });
      await act(async () => {
        await first.result.current.saveSettings();
      });

      const { result } = renderHook(() => useSettings());

      expect(result.current.notation).toBe("stark");
      // Known at once, so the first send needn't wait for the device.
      expect(result.current.notationKnown).toBe(true);
    });

    it("doesn't keep a notation the device hasn't answered yet", async () => {
      const { result } = renderHook(() => useSettings());

      await flushLoad();
      await act(async () => {
        await result.current.saveSettings();
      });

      expect(localStorage.getItem("producer_pal_notation")).toBeNull();
    });

    it("cancel goes back to this browser's saved notation", async () => {
      localStorage.setItem("producer_pal_notation", "stark");
      const { result } = renderHook(() => useSettings());

      await act(() => {
        result.current.setNotation("midi-json");
      });
      await act(() => {
        result.current.cancelSettings();
      });

      expect(result.current.notation).toBe("stark");
    });
  });
});
