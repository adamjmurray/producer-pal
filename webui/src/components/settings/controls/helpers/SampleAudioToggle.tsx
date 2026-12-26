// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { isPageOnAnotherDevice } from "#webui/utils/mcp-url";
import { Tooltip } from "#webui/components/settings/controls/Tooltip";

interface SampleAudioToggleProps {
  sampleAudioEnabled: boolean;
  setSampleAudioEnabled: (enabled: boolean) => void;
}

/**
 * Checkbox for letting ppal-read-clip attach a clip's audio file. Read-only on
 * another device, where the server refuses its settings.
 * @param props - Component props
 * @param props.sampleAudioEnabled - Whether it is on
 * @param props.setSampleAudioEnabled - Setter callback
 * @returns The checkbox
 */
export function SampleAudioToggle({
  sampleAudioEnabled,
  setSampleAudioEnabled,
}: SampleAudioToggleProps) {
  const locked = isPageOnAnotherDevice();

  return (
    <div>
      <div className="flex items-center gap-1.5">
        <input
          type="checkbox"
          id="sample-audio"
          checked={sampleAudioEnabled}
          disabled={locked}
          aria-describedby={locked ? "sample-audio-reason" : undefined}
          onChange={() => setSampleAudioEnabled(!sampleAudioEnabled)}
        />
        <label htmlFor="sample-audio" className="text-sm">
          Send sample audio to MCP clients
        </label>
        <Tooltip text="Lets Read Clip attach a clip's audio file, for apps that pass audio on to a model that can hear it. As of December 2026, only OpenAI's GPT-6.3 Astra (in Codex) is known to understand the audio. Other clients we tested drop it. The docs list the file types it understands. This chat can't pass audio to models yet." />
      </div>
      {locked && (
        <p
          id="sample-audio-reason"
          className="ml-5 text-xs text-zinc-500 dark:text-zinc-300"
        >
          Change on Live&apos;s computer
        </p>
      )}
    </div>
  );
}
