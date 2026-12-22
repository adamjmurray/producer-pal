// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { ThinkingStateIcon } from "#webui/components/chat/controls/ThinkingMenu";
import {
  fittedThinkingLabel,
  thinkingOptions,
} from "#webui/chat/sdk/provider/thinking-levels";
import { Tooltip } from "#webui/components/settings/controls/Tooltip";
import { useThinkingLevels } from "#webui/hooks/settings/helpers/use-thinking-levels";
import { type Provider } from "#webui/types/settings";

interface ThinkingSelectorProps {
  thinking: string;
  setThinking: (thinking: string) => void;
  provider: Provider;
  model: string;
  baseUrl?: string | null;
}

/**
 * Thinking level selector, listing the levels the selected model takes.
 * @param props - Component props
 * @param props.thinking - Current thinking setting
 * @param props.setThinking - Thinking setting setter
 * @param props.provider - Selected provider
 * @param props.model - Selected model
 * @param props.baseUrl - The provider's URL setting (local servers)
 * @returns Thinking selector element
 */
export function ThinkingSelector({
  thinking,
  setThinking,
  provider,
  model,
  baseUrl,
}: ThinkingSelectorProps) {
  const levels = useThinkingLevels(provider, model, baseUrl);
  const shown = fittedThinkingLabel(thinking, levels);

  return (
    <div className="flex items-center gap-2">
      <ThinkingStateIcon level={shown} />
      <label htmlFor="thinking-select" className="shrink-0 text-sm">
        Thinking
      </label>
      <select
        id="thinking-select"
        value={shown}
        disabled={levels.length === 0}
        onChange={(e) => setThinking((e.target as HTMLSelectElement).value)}
        className="rounded border border-zinc-300 bg-white px-2 py-1 text-sm disabled:opacity-60 dark:border-zinc-600 dark:bg-zinc-700"
      >
        {thinkingOptions(levels).map((level) => (
          <option key={level} value={level}>
            {level}
          </option>
        ))}
      </select>
      <Tooltip
        text={
          levels.length === 0
            ? "This model has no thinking setting."
            : "Default for new conversations; lists the levels this model takes. Default lets the provider choose. Can be changed at any time during a chat using the in-chat button."
        }
      />
    </div>
  );
}
