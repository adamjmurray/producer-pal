// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { pluginHostStates } from "#src/portal/setup/plugin-host/plugin-host-part.ts";
import { type Notation } from "#src/shared/notation.ts";
import { manageToolOffered } from "#src/shared/tool-groups.ts";
import { type CallLiveApiFunction } from "../../create-mcp-server.ts";
import {
  withGlobalContext,
  withProjectContext,
} from "../global-context/global-context-inject.ts";
import { withMemory } from "../memory/memory-inject.ts";
import { withSkills } from "../skills-inject.ts";
import { type WrappedCallLiveApi } from "./connect-append.ts";
import { shareConnectPing } from "./connect-ping.ts";
import { isNewUser } from "./new-user.ts";
import { withNextStep } from "./next-step-inject.ts";
import { withPluginHostNotice } from "./plugin-host-notice-inject.ts";
import { withPortalVersion } from "./portal-version-inject.ts";
import { CODEX_PART_LIMITS } from "./client-cuts/codex-call.ts";
import {
  type PartLimits,
  VIBE_PART_LIMITS,
  withPagedConnect,
} from "./client-cuts/paged-connect.ts";
import { withReadAllNotice } from "./client-cuts/read-all-notice.ts";
import { type RemoteScriptCaller } from "./remote-script-line.ts";
import { deviceInstallStatus } from "../../rpc/device-install/device-install-status.ts";
import { withRemoteScriptNotice } from "./remote-script-notice-inject.ts";
import { withUpToDate } from "./up-to-date-inject.ts";

/** The live device settings the connect-enrichment blocks depend on. */
export interface ConnectEnrichmentConfig {
  notation: Notation;
  smallModelMode: boolean;

  /** This Live Set's context blob, held by the Max device (config, not fs). */
  projectContext: string;
  /**
   * The tools this caller can call — the global whitelist, or one request's
   * narrowed set. Skills fragments teaching only tools that are off are dropped,
   * as is the memory index when ppal-context is gone. Omitted ⇒ no gating.
   */
  tools?: readonly string[];
  /** Whether ppal-read-clip offers `sample-audio` to this caller. */
  sampleAudioEnabled?: boolean;
  /** The portal's version when the request came through one. */
  portalVersion?: string;

  /** A tool call from Codex. See client-cuts/codex-call.ts. */
  codexCall?: boolean;

  /** A client that needs the result in parts. See client-cuts/paged-connect.ts. */
  pagedConnect?: boolean;
}

/**
 * Compose the full ppal-connect enrichment chain. Everything but the project
 * blob reads the filesystem, which only Node can do — V8's connect() builds
 * neither the skills nor any context block, and no longer carries nextStep.
 *
 * Order is the point of this function. Blocks land inner-to-outer, so a
 * successful connect response reads: portal version, remote script notice,
 * plug-in wrapper notice, read-all notice (long results only), skills, project
 * context, global context, memory index, next step.
 * withNextStep MUST stay outermost of the appends — it reads the same context
 * and memory the blocks before it carry (to decide whether this is a user we
 * know nothing about) and its instruction only works as the final word. The
 * read-all notice wraps it all, since it measures the whole result. Paging
 * goes outside that: it serves the finished result in parts.
 *
 * A `versionCheck: true` call gets only the portal, remote script and plug-in
 * wrapper lines, plus the new-chat line when all are current.
 *
 * Settings arrive through a getter because the device can change them between
 * requests; createMcpServer is rebuilt per POST /mcp for the same reason.
 *
 * @param inner - The underlying callLiveApi to wrap
 * @param getConfig - Reads the current device settings
 * @returns A callLiveApi whose ppal-connect results carry every block
 */
export function enrichConnect(
  inner: CallLiveApiFunction,
  getConfig: () => ConnectEnrichmentConfig,
): WrappedCallLiveApi {
  // The skills and the remote script blocks share one ping and one status read.
  const connectPing = shareConnectPing(inner);
  const getCaller = (): RemoteScriptCaller => ({
    manage: manageToolOffered(getConfig().smallModelMode, getConfig().tools),
    smallModel: getConfig().smallModelMode,
  });
  const wrapperReaders = {
    states: pluginHostStates,
    device: deviceInstallStatus,
  };
  const portalVersioned = withPluginHostNotice(
    withRemoteScriptNotice(
      withPortalVersion(connectPing.inner, () => getConfig().portalVersion),
      connectPing.getStatus,
      getCaller,
    ),
    connectPing.getStatus,
    getCaller,
    wrapperReaders,
  );

  const appended = withNextStep(
    withMemory(
      withGlobalContext(
        withProjectContext(
          withSkills(
            portalVersioned,
            () => ({
              notation: getConfig().notation,
              smallModelMode: getConfig().smallModelMode,
              tools: getConfig().tools,
              newUser: isNewUser(getConfig()),
              sampleAudio: getConfig().sampleAudioEnabled,
            }),
            connectPing.getPing,
          ),
          () => getConfig().projectContext,
        ),
      ),
      () => ({
        smallModelMode: getConfig().smallModelMode,
        tools: getConfig().tools,
      }),
    ),
    () => ({
      smallModelMode: getConfig().smallModelMode,
      projectContext: getConfig().projectContext,
      tools: getConfig().tools,
    }),
  );
  // No read-all notice for a caller served in parts: each part fits.
  const full = withPagedConnect(
    withReadAllNotice(appended, () => partLimits(getConfig()) != null),
    () => partLimits(getConfig()),
  );
  const versionCheck = withUpToDate(
    portalVersioned,
    connectPing.getStatus,
    () => getConfig().portalVersion,
    wrapperReaders,
  );

  return (tool, args, overrides) =>
    tool === "ppal-connect" && isVersionCheck(args)
      ? versionCheck(tool, args, overrides)
      : full(tool, args, overrides);
}

/**
 * @param args - The ppal-connect args
 * @returns True when the call asks for the version check only
 */
function isVersionCheck(args: object): boolean {
  return (args as { versionCheck?: unknown }).versionCheck === true;
}

/**
 * The part size for a caller that gets the connect result in parts.
 *
 * @param config - Current device settings
 * @returns How much a part carries, or undefined for a whole result
 */
function partLimits(config: ConnectEnrichmentConfig): PartLimits | undefined {
  if (config.codexCall === true) {
    return CODEX_PART_LIMITS;
  }

  return config.pagedConnect === true ? VIBE_PART_LIMITS : undefined;
}
