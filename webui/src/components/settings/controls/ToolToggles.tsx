// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { type VNode } from "preact";
import { type Notation } from "#src/shared/notation";
import { ContextIcon } from "#webui/components/chat/controls/header/HeaderIcons";
import {
  type McpStatus,
  type McpTool,
} from "#webui/hooks/connection/use-mcp-connection";
import { LIVE_API_TOOL_ID } from "#src/shared/tool-groups";
import { isToolEnabled } from "#webui/lib/utils/enabled-tools";
import { fullToolCatalog } from "#webui/lib/utils/tool-catalog";
import { isPageOnAnotherDevice } from "#webui/utils/mcp-url";
import {
  bulkToolSelection,
  type GroupedTools,
  groupTools,
  isAlwaysEnabled,
} from "./helpers/tool-groups";
import { NotationSelector } from "./NotationSelector";
import { SampleAudioToggle } from "./helpers/SampleAudioToggle";
import { Tooltip } from "./Tooltip";

// Rendered width of an unstyled checkbox. The Edit Context icon matches it so
// the CTA's icon and text line up with the checkboxes and labels above it.
// Restyle the checkboxes and this has to move with them.
const CHECKBOX_PX = 13;

interface ToolTogglesProps {
  tools: McpTool[] | null;
  mcpStatus: McpStatus;
  enabledTools: Record<string, boolean>;
  setEnabledTools: (tools: Record<string, boolean>) => void;
  // Server-mirrored Live API state. The MCP /tools response only includes
  // ppal-live-api when the server flag is on, but we want the checkbox always
  // visible in the Core group — so its checked state binds here, not to
  // enabledTools (which is the localStorage map for ordinary tools).
  liveApiEnabled: boolean;
  setLiveApiEnabled: (enabled: boolean) => void;
  // ENABLE_LIVE_API=true (dev/build:debug) forces the server flag on and
  // makes the device-side toggle a no-op. We disable the checkbox here so
  // the UI doesn't silently snap back after a click.
  liveApiForcedOn: boolean;
  // Whether ppal-read-clip may attach audio files. Mirrors the server too.
  sampleAudioEnabled: boolean;
  setSampleAudioEnabled: (enabled: boolean) => void;
  // Global notation setting, rendered as a dropdown at the bottom of the Clip
  // group cell. Mirrors server config.notation, same as the liveApiEnabled
  // toggle above.
  notation: Notation;
  setNotation: (notation: Notation) => void;
  // Opens the context editor from an "Edit Context" shortcut under the Core
  // group's Context toggle, so the feature is discoverable here and not only
  // from the chat header. Omitted where the shortcut isn't wanted.
  onEditContext?: () => void;
}

/**
 * Checkboxes for enabling/disabling individual tools, organized by category
 * @param {ToolTogglesProps} props - Component props
 * @param {McpTool[] | null} props.tools - Available tools from MCP server
 * @param {McpStatus} props.mcpStatus - MCP connection status
 * @param {Record<string, boolean>} props.enabledTools - Tool enabled states
 * @param {(tools: Record<string, boolean>) => void} props.setEnabledTools - Setter for tool states
 * @returns {JSX.Element} - React component
 */
export function ToolToggles({
  tools,
  mcpStatus,
  enabledTools,
  setEnabledTools,
  liveApiEnabled,
  setLiveApiEnabled,
  liveApiForcedOn,
  sampleAudioEnabled,
  setSampleAudioEnabled,
  notation,
  setNotation,
  onEditContext,
}: ToolTogglesProps) {
  if (!tools) {
    return (
      <div>
        <label className="mb-3 block text-sm font-medium">
          Available Tools
        </label>
        <p className="text-sm text-zinc-500 dark:text-zinc-300">
          {mcpStatus === "error"
            ? "Tools cannot be loaded"
            : "Loading tools..."}
        </p>
      </div>
    );
  }

  // Why the Live API toggle can't change here, if it can't. It's a device
  // setting, and the device refuses its settings from another device.
  const liveApiLock = liveApiLockReason(liveApiForcedOn);

  const getDisabledReason = (toolId: string): string | undefined =>
    toolId === LIVE_API_TOOL_ID ? liveApiLock : undefined;

  const isToolDisabled = (toolId: string) =>
    isAlwaysEnabled(toolId) || getDisabledReason(toolId) != null;

  const isToolChecked = (toolId: string) => {
    if (isAlwaysEnabled(toolId)) {
      return true;
    }

    // Live API binds to the device flag, not the map (see the prop comment).
    if (toolId === LIVE_API_TOOL_ID) {
      return liveApiEnabled;
    }

    // Shared with the MCP layer and preset/transfer code, so the checkbox can't
    // drift from what the model is actually offered.
    return isToolEnabled(enabledTools, toolId);
  };

  const handleToggle = (toolId: string) => {
    if (isToolDisabled(toolId)) {
      return;
    }

    if (toolId === LIVE_API_TOOL_ID) {
      setLiveApiEnabled(!liveApiEnabled);

      return;
    }

    setEnabledTools({
      ...enabledTools,
      // Invert what the checkbox SHOWS, not the raw map entry: the map is sparse
      // (an absent tool is enabled), so `!enabledTools[toolId]` re-wrote
      // "enabled" and the first click on a never-touched tool did nothing.
      [toolId]: !isToolChecked(toolId),
    });
  };

  // Both bulk buttons also clear Live API: it's opt-in, so it's not part of the
  // default toolset either. Unless it's locked (see liveApiLock).
  const selectTools = (enableAll: boolean) => {
    setEnabledTools(bulkToolSelection(tools, enableAll));

    if (liveApiLock == null) {
      setLiveApiEnabled(false);
    }
  };

  const groups = groupTools(fullToolCatalog(tools));
  // Rendered as the Clip group's footer (bottom-aligned under the clip
  // toggles); see ToolGroupSection.
  const notationFooter = (
    <NotationSelector notation={notation} setNotation={setNotation} />
  );
  // Fall back to the last group if the server returned no clip tools, so the
  // notation setting can't vanish from the UI.
  const notationGroupLabel = groups.some((g) => g.label === "Clip")
    ? "Clip"
    : groups.at(-1)?.label;

  return (
    <div>
      <ToolsHeaderBar
        onEnableDefaults={() => selectTools(true)}
        onDisableAll={() => selectTools(false)}
      />

      <div className="my-6 grid grid-cols-2 gap-x-4 gap-y-6 sm:grid-cols-3">
        {groups.map((group) => (
          <ToolGroupSection
            key={group.label}
            group={group}
            isToolChecked={isToolChecked}
            isToolDisabled={isToolDisabled}
            getDisabledReason={getDisabledReason}
            onToggle={handleToggle}
            footer={
              group.label === notationGroupLabel ? notationFooter : undefined
            }
            cta={
              group.label === "Core" && onEditContext ? (
                <EditContextButton onClick={onEditContext} />
              ) : undefined
            }
          />
        ))}
      </div>

      <SampleAudioToggle
        sampleAudioEnabled={sampleAudioEnabled}
        setSampleAudioEnabled={setSampleAudioEnabled}
      />
    </div>
  );
}

/**
 * Why the Live API toggle is locked, if it is.
 * @param forcedOn - Whether the build forces the device flag on
 * @returns The reason to show, or undefined when it can be changed
 */
function liveApiLockReason(forcedOn: boolean): string | undefined {
  if (forcedOn) {
    return "Forced on by ENABLE_LIVE_API build flag";
  }

  if (isPageOnAnotherDevice()) {
    return "Change on Live's computer";
  }

  return undefined;
}

// --- Helper components ---

/**
 * Header strip: the "Available Tools" label with the bulk enable/disable
 * actions and their explanatory tooltip.
 * @param props - Bulk-action handlers
 * @param props.onEnableDefaults - Enable the default toolset
 * @param props.onDisableAll - Disable all non-required tools
 * @returns Header strip element
 */
function ToolsHeaderBar({
  onEnableDefaults,
  onDisableAll,
}: {
  onEnableDefaults: () => void;
  onDisableAll: () => void;
}): VNode {
  return (
    <div className="mb-3 flex items-center justify-between">
      <label className="block text-sm font-medium">Available Tools</label>
      <div className="flex gap-2">
        <button
          type="button"
          onClick={onEnableDefaults}
          className="rounded bg-green-600 px-3 py-1 text-xs text-white hover:bg-green-700"
        >
          Enable default toolset
        </button>
        <button
          type="button"
          onClick={onDisableAll}
          className="rounded bg-zinc-600 px-3 py-1 text-xs text-white hover:bg-zinc-700"
        >
          Disable all
        </button>
        <Tooltip text="Remove tools to simplify the interface for less capable models, or to focus on specific tasks. Recommended to enable all tools, except with local models (Unsloth, Ollama and Bionic)." />
      </div>
    </div>
  );
}

interface ToolGroupSectionProps {
  group: GroupedTools;
  isToolChecked: (toolId: string) => boolean;
  isToolDisabled: (toolId: string) => boolean;
  getDisabledReason: (toolId: string) => string | undefined;
  onToggle: (toolId: string) => void;
  // Optional control rendered at the bottom of the cell (the Notation dropdown
  // in the Clip group). `mt-auto` + the cell's `h-full` bottom-aligns it
  // within the grid row.
  footer?: VNode;
  // Optional call-to-action rendered directly under the tool list (the Edit
  // Context shortcut in the Core group), so it reads as tied to the tools
  // above it rather than bottom-aligned like the footer.
  cta?: VNode;
}

function ToolGroupSection({
  group,
  isToolChecked,
  isToolDisabled,
  getDisabledReason,
  onToggle,
  footer,
  cta,
}: ToolGroupSectionProps) {
  return (
    <div className="flex h-full flex-col">
      <h4 className="mb-1.5 text-xs font-semibold tracking-wide text-zinc-500 uppercase dark:text-zinc-300">
        {group.label}
      </h4>
      <div className="space-y-1">
        {group.tools.map((tool) => {
          const reason = getDisabledReason(tool.id);

          return (
            <div key={tool.id}>
              <div className="flex items-center gap-1.5 whitespace-nowrap">
                <input
                  type="checkbox"
                  id={`tool-${tool.id}`}
                  checked={isToolChecked(tool.id)}
                  disabled={isToolDisabled(tool.id)}
                  title={reason}
                  aria-describedby={
                    reason ? `tool-${tool.id}-reason` : undefined
                  }
                  onChange={() => onToggle(tool.id)}
                />
                <label
                  htmlFor={`tool-${tool.id}`}
                  className="text-sm"
                  title={reason}
                >
                  {tool.name}
                </label>
                {tool.description && <Tooltip text={tool.description} />}
              </div>
              {/* Visible, not a tooltip: phones can't hover. */}
              {reason && (
                <p
                  id={`tool-${tool.id}-reason`}
                  className="ml-5 text-xs text-zinc-500 dark:text-zinc-300"
                >
                  {reason}
                </p>
              )}
            </div>
          );
        })}
      </div>
      {/* 5px sets the CTA a hair clear of the rows, which sit 4px apart — it
          used to be 10px. `flex` so the inline-flex button doesn't pick up
          baseline leading and drift down. */}
      {cta && <div className="mt-1.25 flex">{cta}</div>}
      {footer && <div className="mt-auto pt-3">{footer}</div>}
    </div>
  );
}

/**
 * "Edit Context" shortcut shown under the Core group's Context toggle. Uses the
 * same icon as the chat header's Context button (with a text label here for
 * clarity) and opens the context editor, making the feature discoverable from
 * Settings.
 * @param props - Button props
 * @param props.onClick - Opens the context editor
 * @returns Button element
 */
function EditContextButton({ onClick }: { onClick: () => void }): VNode {
  return (
    <button
      type="button"
      onClick={onClick}
      className="inline-flex items-center gap-1.5 text-sm text-blue-600 transition-colors hover:text-blue-700 hover:underline dark:text-blue-400 dark:hover:text-blue-300"
    >
      <ContextIcon size={CHECKBOX_PX} />
      Edit Context
    </button>
  );
}
