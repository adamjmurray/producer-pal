// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import {
  replyError,
  type RemoteScriptAnswer,
} from "#src/mcp-server/rpc/remote-script/remote-script-client.ts";
import { RemoteScriptTimeout } from "#src/mcp-server/rpc/remote-script/remote-script-errors.ts";
import { type HostDevice } from "#src/shared/max/contracts/device-install-contract.ts";
import { errorMessage } from "#src/shared/error-message.ts";
import { type OfflineDeps } from "../offline/offline-deps.ts";
import { requestWithBrowserRetry } from "../setup/browser-retry-request.ts";
import { SetupFailed } from "../setup/setup-failure.ts";
import { setUnchanged } from "./set-unchanged.ts";
import { versionCheckSentence } from "./full-connect-advice.ts";

/** The track the replaced device sits on, as the remote script reports it. */
export interface ReplacedTrack {
  /** The track path: "t2", "rt0" or "mt" */
  path: string;
  name: string;
}

/**
 * Ask the remote script to swap the Set's Producer Pal device for the one in a
 * file. Live may have swapped it by the time anything but a refusal comes back,
 * so each failure says which.
 * @param path - Absolute path of the new device file
 * @param device - Where the running device said it is, if it said
 * @param from - The version of the device being replaced
 * @param deps - The remote script, and the clock
 * @param libraryUpdated - Whether this update just wrote the device file into
 *   the User Library, which a refusal then says
 * @param deadline - When the whole update must be done, as a `now()` time
 * @param fullConnectSeen - Whether a plain ppal-connect has worked on this
 *   portal, which decides how a failure says to re-check
 * @returns The track it sits on, when the remote script said
 * @throws SetupFailed when it didn't swap, or may have
 */
export async function replaceDevice(
  path: string,
  device: HostDevice | null,
  from: string,
  deps: Pick<OfflineDeps, "request" | "now" | "sleep">,
  libraryUpdated: boolean,
  deadline: number,
  fullConnectSeen: boolean,
): Promise<ReplacedTrack | undefined> {
  const reply = await requestWithBrowserRetry(
    {
      route: "/replace-producer-pal",
      body: replaceBody(path, device),
      thrown: (error) =>
        requestThrew(error, from, libraryUpdated, fullConnectSeen),
      unavailable: (unavailable) =>
        new SetupFailed(
          `${unavailable.outdated ?? "the remote script stopped answering"}. ${setUnchanged(libraryUpdated)}`,
        ),
    },
    deps,
    deadline,
  );

  if (reply.status === 200) {
    return trackOf(reply.body);
  }

  throw replyFailure(reply, from, libraryUpdated, fullConnectSeen);
}

/**
 * The /replace-producer-pal body. Given the running device's path and name, the
 * remote script swaps the device there, renamed or not; without them it looks
 * for a device named Producer_Pal.
 * @param path - Absolute path of the new device file
 * @param device - Where the running device said it is, if it said
 * @returns The body
 */
export function replaceBody(
  path: string,
  device: HostDevice | null,
): Record<string, string> {
  return device == null
    ? { path }
    : { path, device_path: device.path, device_name: device.name };
}

/**
 * @param from - The version that was running before the swap
 * @param fullConnectSeen - Whether a plain ppal-connect has worked on this portal
 * @returns What to do to learn which device is running now
 */
function checkWhichRuns(from: string, fullConnectSeen: boolean): string {
  return `Wait a few seconds, then check which version is running (it was ${from}): ${versionCheckSentence(fullConnectSeen)} If it is still ${from}, call update-producer-pal again.`;
}

/**
 * @param error - What the request to the remote script threw
 * @param from - The version being replaced
 * @param libraryUpdated - Whether the device file was just written to the User
 *   Library
 * @param fullConnectSeen - Whether a plain ppal-connect has worked on this portal
 * @returns The failure to report, with what that means for the Set
 */
function requestThrew(
  error: unknown,
  from: string,
  libraryUpdated: boolean,
  fullConnectSeen: boolean,
): SetupFailed {
  const sent = !(error instanceof RemoteScriptTimeout) || error.sent;

  return new SetupFailed(
    sent
      ? `Live didn't answer the request to replace Producer Pal (${errorMessage(error)}), so it may have been replaced. ${checkWhichRuns(from, fullConnectSeen)}`
      : `ran out of time before the request reached Live. ${setUnchanged(libraryUpdated)} Call update-producer-pal again.`,
    { cause: error },
  );
}

/**
 * @param reply - A /replace-producer-pal answer that wasn't a success
 * @param from - The version being replaced
 * @param libraryUpdated - Whether the device file was just written to the User
 *   Library
 * @param fullConnectSeen - Whether a plain ppal-connect has worked on this portal
 * @returns The failure to report
 */
function replyFailure(
  reply: RemoteScriptAnswer,
  from: string,
  libraryUpdated: boolean,
  fullConnectSeen: boolean,
): SetupFailed {
  const text = replyError(reply);

  if (mayHaveSwapped(reply)) {
    return new SetupFailed(
      `Live reported a problem while replacing Producer Pal (${text}), so it may have been replaced. ${checkWhichRuns(from, fullConnectSeen)}`,
    );
  }

  if (reply.status === 404) {
    return new SetupFailed(
      `Live's browser hasn't found the device file yet (${text}). ${setUnchanged(libraryUpdated)} Call update-producer-pal again in a moment.`,
    );
  }

  return new SetupFailed(
    `Live couldn't replace Producer Pal: ${text}. ${setUnchanged(libraryUpdated)}`,
  );
}

/**
 * The remote script refuses (400, 404, 409) before it touches the Set, and a
 * 504 without `started` means Live never ran the job. Any other failure came
 * after Live may have begun.
 * @param reply - The failure
 * @returns True when the swap may have happened
 */
export function mayHaveSwapped(reply: RemoteScriptAnswer): boolean {
  if (reply.status === 504) {
    return reply.body.started === true;
  }

  return reply.status >= 500;
}

/**
 * @param body - A successful /replace-producer-pal answer
 * @returns The track it names, when it names one
 */
export function trackOf(
  body: Record<string, unknown>,
): ReplacedTrack | undefined {
  const { track } = body;

  if (track == null || typeof track !== "object") {
    return undefined;
  }

  const { path, name } = track as Record<string, unknown>;

  return typeof path === "string" && typeof name === "string"
    ? { path, name }
    : undefined;
}
