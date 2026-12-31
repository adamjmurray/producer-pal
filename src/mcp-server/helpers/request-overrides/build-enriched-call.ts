// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { isGenUiEnabled } from "#src/shared/gen-ui-types.ts";
import {
  manageToolOffered,
  playbackToolOffered,
} from "#src/shared/tool-groups.ts";
import { callLiveApi } from "../../max-api-adapter.ts";
import { withGenUi } from "../../rpc/gen-ui/with-gen-ui.ts";
import { type WrappedCallLiveApi } from "../connect/connect-append.ts";
import { enrichConnect } from "../connect/enrich-connect.ts";
import { type RequestProfile } from "../http/request-profile.ts";
import { withDefaultOverrides } from "./default-overrides.ts";
import { type RequestOverrides } from "./request-overrides.ts";
import { toolTimeouts } from "./tool-timeouts.ts";

/** What a call needs from its request's profile. REST sends only the first three. */
type EnrichedCallProfile = Pick<
  RequestProfile,
  "smallModelMode" | "tools" | "notation"
> &
  Partial<
    Pick<
      RequestProfile,
      | "compactOutput"
      | "sampleAudioEnabled"
      | "portalVersion"
      | "codexCall"
      | "pagedConnect"
      | "builtInClient"
    >
  >;

/**
 * Enrich ppal-connect Node-side with the skills, context, memory, and next-step
 * blocks (see enrich-connect.ts for the block order and why it matters). The
 * settings come from the request's profile: the same values that shrink its
 * tool schemas and its registered tools.
 *
 * Notation is also pushed down as a request override (withDefaultOverrides), so
 * the notation the skills teach is the one V8 actually parses and formats notes
 * in. It wraps the inner call, inside the connect-enrichment chain.
 *
 * @param profile - The resolved settings for this request
 * @param getProjectContext - Reads the per-Live Set context, which a restore
 *   can change while the call runs
 * @returns A callLiveApi whose ppal-connect results carry every block
 */
export function buildEnrichedCall(
  profile: EnrichedCallProfile,
  getProjectContext: () => string,
): WrappedCallLiveApi {
  const enriched = enrichConnect(
    withDefaultOverrides(callLiveApi, () => profileOverrides(profile)),
    () => ({
      notation: profile.notation,
      smallModelMode: profile.smallModelMode,
      projectContext: getProjectContext(),
      tools: profile.tools,
      sampleAudioEnabled: profile.sampleAudioEnabled,
      portalVersion: profile.portalVersion,
      codexCall: profile.codexCall,
      pagedConnect: profile.pagedConnect,
    }),
  );

  // Outermost: serves ppal-ui itself and announces finished writes to the UI.
  return isGenUiEnabled() ? withGenUi(enriched) : enriched;
}

/**
 * @param profile - The resolved settings for this request
 * @returns The overrides its calls carry
 */
function profileOverrides(profile: EnrichedCallProfile): RequestOverrides {
  const { smallModelMode, tools, notation, compactOutput } = profile;
  const overrides: RequestOverrides = {
    notation,
    manageAvailable: manageToolOffered(smallModelMode, tools),
    playbackAvailable: playbackToolOffered(tools),
  };

  // Only when a header asked: an absent one must leave V8 on its own
  // global rather than pin it to Node's mirror of the device setting.
  if (compactOutput !== undefined) {
    overrides.compactOutput = compactOutput;
  }

  // Left out, the call gets the MCP client timeout.
  if (profile.builtInClient === true) {
    overrides.timeoutMs = toolTimeouts().builtInMs;
  }

  return overrides;
}
