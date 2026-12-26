// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import {
  probePluginHost,
  requestPluginHost,
  unsavedPluginState,
  NO_ANSWER,
} from "#src/live-api-adapter/protocols/plugin-host-v8-protocol.ts";
import { requestNode } from "#src/live-api-adapter/protocols/node-request-v8-protocol.ts";
import {
  type PresetPage,
  pluginCatalog,
  presetPage,
} from "#src/shared/max/contracts/plugin-presets.ts";
import { errorMessage } from "#src/shared/error-message.ts";
import { type TargetSkip } from "#src/tools/shared/validation/lists/named-targets.ts";
import { appendDetail } from "#src/tools/shared/helpers/entry-details.ts";

type Deadline = ToolContext["deadline"];

export interface HostedPreset {
  expectedLoaded: string;
  preset: string;
  program?: { index: number; expectedName: string };
}

let serial = 0;

/**
 * Add a page to each directly addressed host without expanding nested racks.
 * @param entries - Device reads in call order
 * @param search - Filter for all targets
 * @param offset - Matches to skip
 * @param deadline - Request deadline
 */
export async function addHostedPresets(
  entries: Array<Record<string, unknown> | TargetSkip>,
  search: string,
  offset: number,
  deadline: Deadline,
): Promise<void> {
  for (const entry of entries) {
    if (typeof entry.id !== "string" || entry.ok === false) {
      continue;
    }

    try {
      const loaded = identity(entry.id);
      const page =
        pluginCatalog(loaded) == null
          ? presetPage(
              await programs(entry.id, loaded, deadline),
              search,
              offset,
            )
          : await catalog<PresetPage>(
              { action: "search", loaded, search, offset },
              deadline,
            );

      Object.assign(entry, page);
    } catch (error) {
      appendDetail(entry, errorMessage(error));
    }
  }
}

/**
 * Validate an opaque preset id before the first write of a multi-device call.
 * @param id - Wrapper device id
 * @param preset - One result of presetSearch
 * @param deadline - Request deadline
 * @returns A plan bound to this plug-in and format
 */
export async function checkHostedPreset(
  id: string,
  preset: string,
  deadline: Deadline,
): Promise<HostedPreset> {
  const expectedLoaded = identity(id);

  if (pluginCatalog(expectedLoaded) != null) {
    await catalog(
      { action: "check", loaded: expectedLoaded, preset },
      deadline,
    );

    return { expectedLoaded, preset };
  }

  const bank = await programs(id, expectedLoaded, deadline);
  const program = bank.find((item) => item.preset === preset);

  if (program == null) {
    throw new Error("Unknown preset in this bank. Repeat presetSearch.");
  }

  return {
    expectedLoaded,
    preset,
    program: { index: program.index, expectedName: program.name },
  };
}

/**
 * Apply a checked patch without hot-swapping the wrapper.
 * @param id - Current Live id
 * @param plan - Validated catalog id or bank program
 * @param deadline - Request deadline
 * @returns What the write pipeline needs to report
 */
export async function loadHostedPreset(
  id: string,
  plan: HostedPreset,
  deadline: Deadline,
) {
  const { expectedLoaded, program } = plan;
  const args = program ?? (await prepareBlob(id, plan, deadline));
  const reply = await requestPluginHost(
    id,
    program == null ? "preset_restore" : "program",
    { ...args, expectedLoaded },
    wait(deadline),
  );

  if (!reply.success) {
    const error = reply.error ?? "Preset load failed";

    if (error.startsWith(NO_ANSWER)) {
      return { error, unfinished: true as const };
    }

    return { error, ...(reply.changed === true && { changed: true as const }) };
  }

  const error = unsavedPluginState(reply);

  return error == null
    ? { replaced: false }
    : { error, changed: true as const };
}

function identity(id: string): string {
  const info = probePluginHost(id, "info");

  if (typeof info?.loaded !== "string" || !info.loaded) {
    throw new Error(
      "presetSearch needs a loaded hosted plug-in (ppal-create-device with hosted: true)",
    );
  }

  return info.loaded;
}

function wait(deadline: Deadline): number {
  const remaining =
    deadline == null ? 25_000 : Math.min(deadline - Date.now(), 25_000);

  if (remaining <= 0) {
    throw new Error("Out of time for this preset");
  }

  return remaining;
}

async function catalog<T>(args: object, deadline: Deadline): Promise<T> {
  const reply = await requestNode<T>("pluginPresets", args, wait(deadline));

  if (!reply.success || reply.result == null) {
    throw new Error(reply.error ?? "Plug-in preset library unavailable");
  }

  return reply.result;
}

async function programs(id: string, loaded: string, deadline: Deadline) {
  const reply = await requestPluginHost(id, "programs", {}, wait(deadline));

  if (
    !reply.success ||
    reply.loaded !== loaded ||
    !Array.isArray(reply.programs)
  ) {
    throw new Error(
      reply.error ??
        "Cannot read plug-in programs. Check the plug-in host version.",
    );
  }

  const bank = reply.programs.flatMap((name: unknown, i: number) => {
    if (
      typeof name !== "string" ||
      !name.trim() ||
      /^(?:default|untitled|init|prog(?:ram)? ?\d+|\d+)$/i.test(name.trim())
    ) {
      return [];
    }

    const preset =
      "ppal:bank:" +
      (i + 1) +
      ":" +
      encodeURIComponent(loaded) +
      ":" +
      encodeURIComponent(name);

    return [{ name, preset, index: i + 1 }];
  });

  if (bank.length === 0) {
    throw new Error(
      "This plug-in exposes no named programs in its current bank",
    );
  }

  return bank;
}

async function prepareBlob(
  id: string,
  plan: HostedPreset,
  deadline: Deadline,
): Promise<{ blob: string; expectedEpoch: number }> {
  const { expectedLoaded: loaded, preset } = plan;
  const state = await requestPluginHost(
    id,
    "preset_snapshot",
    {},
    wait(deadline),
  );

  if (
    !state.success ||
    state.loaded !== loaded ||
    typeof state.epoch !== "number" ||
    typeof state.blob !== "string"
  ) {
    throw new Error(
      state.error ??
        "Plug-in changed or snapshot unavailable. Repeat presetSearch.",
    );
  }

  // Keep multi-megabyte snapshots off the size-limited request channel.
  const dict = new Dict("ppal-preset-" + Date.now() + "-" + serial++);

  try {
    dict.parse(JSON.stringify({ blob: state.blob }));
    await catalog(
      { action: "prepare", loaded, preset, dict: dict.name },
      deadline,
    );
    const result = JSON.parse(dict.stringify()) as { blob?: unknown };

    if (typeof result.blob !== "string" || !result.blob) {
      throw new Error("Missing prepared preset state");
    }

    return { blob: result.blob, expectedEpoch: state.epoch };
  } finally {
    dict.clear();
    dict.freepeer();
  }
}
