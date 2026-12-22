// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

// What the E2E suites that need the Producer Pal remote script share.

import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { basename, dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { gunzipSync, gzipSync } from "node:zlib";
import { type Client } from "@modelcontextprotocol/sdk/client/index.js";
import { presetFileIsFor } from "#src/mcp-server/rpc/remote-script/browser/preset-file-device.ts";
import { resolveRemoteScriptPort } from "#src/mcp-server/rpc/remote-script/remote-script-client.ts";
import { beforeAll, expect } from "vitest";
import {
  openLiveSet,
  serverIsAnswering,
} from "#evals/scenarios/open-live-set.ts";
import {
  LIVE_SET_PATH,
  callToolAndSettle,
  parseToolResult,
  sleep,
} from "../../mcp-test-helpers";
import {
  LIBRARY_NEEDS,
  remoteScriptAnswers,
  skipTestBeforeLive,
} from "../../workflow/helpers/server-capability-test-helpers";

/**
 * Whether the suites that need the remote script run. On unless
 * E2E_REMOTE_SCRIPT=false, so a missing script fails them instead of skipping.
 */
export const REMOTE_SCRIPT_E2E = process.env.E2E_REMOTE_SCRIPT !== "false";

/**
 * Long enough for the end-undo-step request, which a write call doesn't wait
 * for, to reach Live.
 */
export const END_LANDS_MS = 300;

/**
 * One ppal-create-track call that appends `count` tracks, then a wait for its
 * undo step to close.
 * @param client - Connected MCP client
 * @param count - How many tracks the one call makes
 */
export async function appendTracksInOneCall(
  client: Client,
  count: number,
): Promise<void> {
  await client.callTool({
    name: "ppal-create-track",
    arguments: { path: Array(count).fill("t+").join(",") },
  });
  await sleep(END_LANDS_MS);
}

/** How long a just-opened Live gets for the remote script to answer. */
const SCRIPT_START_MS = 15_000;

/**
 * Fail the suite, rather than skip it, when the remote script isn't answering.
 * Call it ahead of setupMcpTestContext, so a running Live without the script
 * fails before any Set opens. With Live closed, it opens the test Set first:
 * the script only starts with Live.
 */
export function requireRemoteScript(): void {
  beforeAll(async () => {
    if (!(await remoteScriptAnswers()) && !(await serverIsAnswering())) {
      await openLiveSet(LIVE_SET_PATH);
      await waitForRemoteScript();
    }

    if (!(await remoteScriptAnswers())) {
      throw new Error(
        `The Producer Pal remote script isn't running: nothing answered GET /ping on 127.0.0.1:${String(await resolveRemoteScriptPort())}. Install it and select it as a control surface (see remote-script/README.md), or set E2E_REMOTE_SCRIPT=false to skip these suites.`,
      );
    }
  });
}

/** A preset as the remote script lists it. */
export interface Preset {
  name: string;
  /** Its path under its browser section */
  path: string;
}

/**
 * A device's presets, straight from the remote script, so a test picks one this
 * machine's Live has instead of naming one another edition may lack.
 * @param type - The remote script `type` of the device's section
 * @param device - The device's browser name
 * @returns Each preset's name and path under the section
 */
export async function listPresets(
  type: string,
  device: string,
): Promise<Preset[]> {
  const query = new URLSearchParams({ type, path: device, presets: "true" });
  const response = await fetch(
    `http://127.0.0.1:${String(await resolveRemoteScriptPort())}/list?${query.toString()}`,
  );
  const body = (await response.json()) as { items?: Preset[] };

  return body.items ?? [];
}

/**
 * The first preset of one file type.
 * @param presets - A device's presets
 * @param suffix - ".adv" or ".adg"
 * @returns The preset
 * @throws Error when the device has none, so the test fails rather than passes
 */
export function presetEndingIn(presets: Preset[], suffix: string): Preset {
  const preset = presets.find(({ name }) => name.endsWith(suffix));

  if (preset == null) {
    throw new Error(`no ${suffix} preset in this Live`);
  }

  return preset;
}

/**
 * A preset's name as the tools take it: without its file suffix.
 * @param name - The browser's name for it
 * @returns The name
 */
export function presetName(name: string): string {
  return name.replace(/\.(?:adv|adg)$/, "");
}

/** What `ppal-read-device` returns for a device, as far as the tests look. */
export interface DeviceRead {
  id: string;
  type: string;
  name?: string;
}

/**
 * Read a device.
 * @param client - Connected MCP client
 * @param path - The device's path
 * @returns Its id, type and name
 */
export async function readDevice(
  client: Client,
  path: string,
): Promise<DeviceRead> {
  return parseToolResult<DeviceRead>(
    await callToolAndSettle(client, "ppal-read-device", { path }),
  );
}

/** The ppal-library kind that finds .adg racks. */
const DEVICE_GROUP = "device-group";

/**
 * Search ppal-library.
 * @param client - Connected MCP client
 * @param args - Its args
 * @returns The items it found
 */
async function searchLibrary(
  client: Client,
  args: Record<string, unknown>,
): Promise<Preset[]> {
  const items =
    parseToolResult<{ items?: Array<Omit<Preset, "name">> }>(
      await callToolAndSettle(client, "ppal-library", { limit: 200, ...args }),
    ).items ?? [];

  // Search items carry no `name`: it is the path's last segment.
  return items.map((item) => ({
    ...item,
    name: item.path.split("/").at(-1) ?? "",
  }));
}

/**
 * A pack's drum kit whose name nothing else in the library shares, found with
 * ppal-library. Installed packs differ per machine, so a test picks one at run
 * time and skips when there is none. Live's browser files these under Drums,
 * not under any device, so only the library has them. Some kits are an
 * Instrument Rack holding a Drum Rack, so only a kit that is a Drum Rack counts.
 * @param client - Connected MCP client
 * @param skip - The test's `skip`, called when no pack has such a kit or Live
 *   has no library
 * @returns The kit's file name and absolute path
 */
export async function packDrumKitOrSkip(
  client: Client,
  skip: (note?: string) => never,
): Promise<Preset> {
  await skipTestBeforeLive(client, skip, "12.4", LIBRARY_NEEDS);

  const search = async (kind: string, query: string): Promise<Preset[]> =>
    searchLibrary(client, { kind, query, source: "pack" });

  const kits = (await search(DEVICE_GROUP, "Kit")).filter(
    ({ name, path }) => name.endsWith(".adg") && path.includes("/Drums/"),
  );

  for (const kit of kits) {
    // Skip kits saved as an Instrument Rack around a Drum Rack: they load as
    // instrument-rack, and their own test covers them.
    if (
      !(await presetFileIsFor(kit.path, "Drum Rack")) ||
      (await presetFileIsFor(kit.path, "Instrument Rack"))
    ) {
      continue;
    }

    const name = presetName(kit.name).toLowerCase();
    const same = [
      ...(await search(DEVICE_GROUP, presetName(kit.name))),
      ...(await search("preset", presetName(kit.name))),
    ].filter((item) => presetName(item.name).toLowerCase() === name);

    if (same.length === 1) {
      return kit;
    }
  }

  return skip();
}

/**
 * The Wasted Space pack's `Transmission.adv`, a Max device preset sharing its
 * name with a Shifter preset that Live's browser lists. Not every machine has
 * the pack, so a test skips when it's missing.
 * @param client - Connected MCP client
 * @param skip - The test's `skip`, called when the pack or the library is
 *   missing
 * @returns The preset's absolute path
 */
export async function wastedSpaceTransmissionOrSkip(
  client: Client,
  skip: (note?: string) => never,
): Promise<string> {
  await skipTestBeforeLive(client, skip, "12.4", LIBRARY_NEEDS);

  const found = await searchLibrary(client, {
    kind: "preset",
    query: "Transmission",
    source: "pack",
  });
  const file = found.find(
    ({ name, path }) =>
      name === "Transmission.adv" && path.includes("Wasted Space"),
  );

  return file?.path ?? skip("the Wasted Space pack isn't installed");
}

/**
 * The Core Library's `Vibraphone.adg` and a pack's, which share one browser
 * path. Live's browser lists each under every device the rack is built around,
 * so only the library tells them apart. Not every machine has a pack with one,
 * so a test skips when it's missing.
 * @param client - Connected MCP client
 * @param skip - The test's `skip`, called when no pack has one or Live has no
 *   library
 * @returns Both files' absolute paths
 */
export async function vibraphoneFilesOrSkip(
  client: Client,
  skip: (note?: string) => never,
): Promise<{ core: string; pack: string }> {
  await skipTestBeforeLive(client, skip, "12.4", LIBRARY_NEEDS);

  const search = async (source?: string): Promise<Preset[]> =>
    searchLibrary(client, {
      kind: DEVICE_GROUP,
      query: "Vibraphone",
      ...(source == null ? {} : { source }),
    });
  const vibraphones = (items: Preset[]): string[] =>
    items
      .filter(({ name }) => name === "Vibraphone.adg")
      .map(({ path }) => path);
  const core = vibraphones(await search()).find((path) =>
    path.includes("Core Library"),
  );
  const pack = vibraphones(await search("pack")).find(
    (path) => !path.includes("Core Library"),
  );

  return core != null && pack != null
    ? { core, pack }
    : skip("no pack besides the Core Library has a Vibraphone rack");
}

// Puts the rack presets holding Producer Pal where Live can load them. Live only
// loads presets from the User Library or a Places folder, and the committed
// files point at copies of the device and sample that no other machine has. So
// the staged copies point at the repo's files instead, by paths relative to the
// copy, with Live's size and checksum checks off, as the test Sets do.
const REPO = resolve(dirname(fileURLToPath(import.meta.url)), "../../../..");
const PRESETS = join(REPO, "e2e/live-sets/presets");
const PPAL_DEVICE = join(REPO, "max-for-live-device/Producer_Pal.amxd");
const SNARE = join(REPO, "e2e/live-sets/samples/drums/synth-snare.wav");
/** Our own folder in the User Library, removed whole afterwards. */
const STAGING_FOLDER = "Producer Pal e2e";

/** Staged copies of the presets: each one's absolute path, for `preset`. */
export interface StagedPresets {
  /** A Drum Rack with Producer Pal on a pad */
  drumPad: string;
  /** A MIDI Effect Rack with Producer Pal, then Pitch, in its one chain */
  chain: string;
  /** That rack in another one's chain, followed by Scale */
  nestedChain: string;
  /** Delete the copies and their folder */
  remove: () => void;
}

/** The presets with Producer Pal in a rack chain, and the devices beside it. */
export const PPAL_CHAIN_PRESETS = [
  { where: "a rack chain", preset: "chain", kept: ["Pitch"] },
  { where: "a nested rack", preset: "nestedChain", kept: ["Pitch", "Scale"] },
] as const;

/**
 * Write the presets into the User Library, pointed at the repo's device and
 * sample.
 * @returns Where they are, and how to remove them
 */
export async function stagePpalPresets(): Promise<StagedPresets> {
  const folder = join(await userLibrary(), STAGING_FOLDER);

  const stage = (name: string, files: string[]): string => {
    const path = join(folder, name);
    const staged = files.reduce(
      (xml, file) => pointFileRef(xml, file, folder, name),
      gunzipSync(readFileSync(join(PRESETS, name))).toString("utf8"),
    );

    writeFileSync(path, gzipSync(staged));

    return path;
  };

  mkdirSync(folder, { recursive: true });

  return {
    drumPad: stage("ppal-drum-pad-test-rack-preset.adg", [PPAL_DEVICE, SNARE]),
    chain: stage("ppal-chain-test-rack-preset.adg", [PPAL_DEVICE]),
    nestedChain: stage("ppal-nested-chain-test-rack-preset.adg", [PPAL_DEVICE]),
    remove: () => rmSync(folder, { recursive: true, force: true }),
  };
}

/**
 * Check that a rack loaded from a preset lost its Producer Pal and nothing else.
 * @param client - Connected MCP client
 * @param path - The rack's path
 * @param kept - The native MIDI effects that were beside Producer Pal
 */
export async function expectOnlyPpalRemoved(
  client: Client,
  path: string,
  kept: readonly string[],
): Promise<void> {
  const rack = JSON.stringify(
    await callToolAndSettle(client, "ppal-read-device", {
      path,
      include: ["chains", "drum-pads"],
      maxDepth: 4,
    }),
  );

  expect(rack).not.toMatch(/Producer.Pal/i);

  for (const device of kept) {
    expect(rack).toContain(`midi-effect: ${device}`);
  }
}

/**
 * The ids of a track's devices, in order.
 * @param client - Connected MCP client
 * @param path - The track's path
 * @returns The ids
 */
export async function trackDeviceIds(
  client: Client,
  path: string,
): Promise<string[]> {
  const { devices = [] } = parseToolResult<{ devices?: DeviceRead[] }>(
    await callToolAndSettle(client, "ppal-read-track", {
      path,
      include: ["devices"],
    }),
  );

  return devices.map((device) => device.id);
}

/** The User Library the running Live uses, as the remote script reports it. */
async function userLibrary(): Promise<string> {
  const port = await resolveRemoteScriptPort();
  const ping = (await (
    await fetch(`http://127.0.0.1:${String(port)}/ping`)
  ).json()) as { user_library?: string };

  if (ping.user_library == null) {
    throw new Error("the remote script reported no User Library");
  }

  return ping.user_library;
}

/**
 * Point the FileRef for a file's name at that file, relative to `folder`.
 * @param xml - The preset's XML
 * @param file - Absolute path of the repo's copy
 * @param folder - Where the staged preset goes
 * @param preset - The preset's file name, for the error
 * @returns The XML with that FileRef replaced
 */
function pointFileRef(
  xml: string,
  file: string,
  folder: string,
  preset: string,
): string {
  const name = basename(file).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  // From RelativePathType through OriginalCrc
  const fileRef = new RegExp(
    `<RelativePathType Value="\\d+" />(\\s*)<RelativePath Value="[^"]*${name}" />(\\s*)<Path Value="[^"]*${name}" />([\\s\\S]*?)<OriginalFileSize Value="\\d+" />(\\s*)<OriginalCrc Value="\\d+" />`,
  );

  if (!fileRef.test(xml)) {
    throw new Error(`${preset} has no ${basename(file)} file reference`);
  }

  return xml.replace(
    fileRef,
    (_match, a: string, b: string, middle: string, c: string) =>
      `<RelativePathType Value="1" />${a}` +
      `<RelativePath Value="${relative(folder, file)}" />${b}` +
      `<Path Value="${file}" />${middle}` +
      `<OriginalFileSize Value="0" />${c}<OriginalCrc Value="0" />`,
  );
}

/** Poll the remote script until it answers or SCRIPT_START_MS passes. */
async function waitForRemoteScript(): Promise<void> {
  const until = Date.now() + SCRIPT_START_MS;

  while (!(await remoteScriptAnswers()) && Date.now() < until) {
    await sleep(500);
  }
}
