// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { useEffect, useRef, useState } from "preact/hooks";
import {
  fittedThinkingLabel,
  THINKING_SCALE,
  thinkingOptions,
  type ThinkingScaleEffort,
  toThinkingEffort,
} from "#webui/chat/sdk/provider/thinking-levels";

export interface ThinkingMenuProps {
  thinking: string;
  onThinkingChange: (thinking: string) => void;
  /** The model's levels, weakest first; none hides the menu */
  levels: readonly ThinkingScaleEffort[];
}

/**
 * Thinking level button for the message box. Opens a menu of the levels the
 * model takes, plus Default.
 * @param props - Component props
 * @param props.thinking - Current thinking setting
 * @param props.onThinkingChange - Called with the picked setting
 * @param props.levels - The model's levels
 * @returns The button and its menu, or null when the model has no levels
 */
export function ThinkingMenu({
  thinking,
  onThinkingChange,
  levels,
}: ThinkingMenuProps) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) {
      return undefined;
    }

    // Focus the current level, as a menu does on open. One is always checked.
    menuItems(menuRef.current)
      .find((item) => item.getAttribute("aria-checked") === "true")
      ?.focus();

    const closeOutside = (e: MouseEvent) => {
      if (!containerRef.current?.contains(e.target as Node)) {
        setOpen(false);
      }
    };

    document.addEventListener("mousedown", closeOutside);

    return () => document.removeEventListener("mousedown", closeOutside);
  }, [open]);

  if (levels.length === 0) {
    return null;
  }

  const shown = fittedThinkingLabel(thinking, levels);

  const pick = (option: string) => {
    onThinkingChange(option);
    setOpen(false);
    buttonRef.current?.focus();
  };

  return (
    <div
      ref={containerRef}
      className="relative flex justify-center"
      onKeyDown={(e) => {
        if (e.key === "Escape" && open) {
          e.stopPropagation();
          setOpen(false);
          buttonRef.current?.focus();
        }
      }}
      onFocusOut={(e) => {
        if (!containerRef.current?.contains(e.relatedTarget as Node | null)) {
          setOpen(false);
        }
      }}
    >
      <button
        ref={buttonRef}
        type="button"
        onClick={() => setOpen(!open)}
        title={`Thinking: ${shown}`}
        aria-label={`Thinking level: ${shown}`}
        aria-haspopup="menu"
        aria-expanded={open}
        className="flex items-center justify-center rounded p-1 transition-colors hover:bg-zinc-200 dark:hover:bg-zinc-700"
      >
        <ThinkingStateIcon level={shown} />
      </button>
      {open && (
        <div
          ref={menuRef}
          role="menu"
          aria-label="Thinking level"
          onKeyDown={(e) => moveFocus(e, menuItems(menuRef.current))}
          className="absolute right-0 bottom-full z-20 mb-1 min-w-36 rounded-md border border-zinc-300 bg-white py-1 shadow-lg dark:border-zinc-600 dark:bg-zinc-800"
        >
          {thinkingOptions(levels).map((option) => (
            <button
              key={option}
              type="button"
              role="menuitemradio"
              aria-checked={option === shown}
              tabIndex={-1}
              onClick={() => pick(option)}
              className={`flex w-full items-center gap-2 px-3 py-1 text-left text-sm whitespace-nowrap hover:bg-zinc-100 dark:hover:bg-zinc-700 ${option === shown ? "font-semibold" : ""}`}
            >
              <span className="flex w-8 justify-start">
                <ThinkingStateIcon level={option} />
              </span>
              {option}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function menuItems(menu: HTMLElement | null): HTMLElement[] {
  return [
    ...(menu?.querySelectorAll<HTMLElement>('[role="menuitemradio"]') ?? []),
  ];
}

// Arrow keys step through the items, wrapping; Home and End jump to the ends.
function moveFocus(e: KeyboardEvent, items: HTMLElement[]): void {
  const at = items.indexOf(document.activeElement as HTMLElement);
  const next: Record<string, number> = {
    ArrowDown: (at + 1) % items.length,
    ArrowUp: (at - 1 + items.length) % items.length,
    Home: 0,
    End: items.length - 1,
  };
  const index = next[e.key];

  if (index != null) {
    e.preventDefault();
    items[index]?.focus();
  }
}

// Bars after the brain, one per level above Off: how hard it thinks.
const BAR_LEVELS = THINKING_SCALE.slice(1);

/**
 * Icon for a thinking setting: a brain, greyed for Off, with bars for an
 * explicit level and none for Default.
 * @param props - Component props
 * @param props.level - Thinking setting
 * @returns Icon element
 */
export function ThinkingStateIcon({ level }: { level: string }) {
  const effort = toThinkingEffort(level);

  if (effort === "off") {
    return (
      <span
        className="text-sm leading-none"
        style={{ filter: "grayscale(1)", opacity: 0.4 }}
        aria-hidden="true"
      >
        🧠
      </span>
    );
  }

  const filled = effort === "auto" ? 0 : BAR_LEVELS.indexOf(effort) + 1;

  return (
    <span className="flex items-center gap-0.5 leading-none" aria-hidden="true">
      <span className="text-sm">🧠</span>
      {filled > 0 && (
        <span className="flex h-3 items-end gap-px">
          {BAR_LEVELS.map((bar, i) => (
            <span
              key={bar}
              className={`w-0.5 rounded-sm bg-current ${i < filled ? "" : "opacity-25"}`}
              style={{ height: `${((i + 1) / BAR_LEVELS.length) * 100}%` }}
            />
          ))}
        </span>
      )}
    </span>
  );
}
