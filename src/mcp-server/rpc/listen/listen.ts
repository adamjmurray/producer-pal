// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { errorMessage } from "#src/shared/error-message.ts";
import {
  formatErrorResponse,
  formatSuccessResponse,
} from "#src/shared/mcp-responses.ts";
import {
  type McpResponse,
  type RequestOverrides,
} from "../../max-api-adapter.ts";
import { toolTimeouts } from "../../helpers/request-overrides/tool-timeouts.ts";
import { ListenCache, ROUTE_IDLE_MS } from "./listen-cache.ts";
import { listenDelivery } from "./listen-delivery.ts";
import {
  type ListenArgs,
  type Side,
  type Selection,
  type CaptureSession,
  type CallDevice,
  type Take,
} from "./listen-types.ts";
import {
  callCapture,
  readResult,
  recordTakes,
  type LiveRequest,
} from "./record-takes.ts";

const cache = new ListenCache();
let active: CaptureSession | undefined;

/**
 * @param args - Validated listening arguments
 * @param call - Live calls serialized with edits
 * @param overrides - Caller deadline and disconnect signal
 * @param cancel - Interrupt only the owning device without waiting for the active take
 * @returns Audio and capture metadata
 */
export async function listen(
  args: ListenArgs,
  call: CallDevice,
  overrides?: RequestOverrides,
  cancel: CallDevice = call,
): Promise<McpResponse> {
  try {
    const { sessionId, action = "listen" } = args;

    if (
      sessionId == null &&
      !["listen", "compare", "status"].includes(action)
    ) {
      throw new Error("Provide the sessionId from a take.");
    }

    const session = cache.session(sessionId);
    const request = {
      session,
      call,
      cancel,
      deadline: Date.now() + (overrides?.timeoutMs ?? toolTimeouts().mcpMs),
      signal: overrides?.signal,
    };

    if (action === "status") {
      const status = readResult(await callCapture(request, "status"));

      return formatSuccessResponse({
        ...status,
        sessionId: session.sessionId,
        selection: session.selection,
        captureCount: cache.list(session).length,
      });
    }

    if (action === "compare") {
      return await compare(args, request);
    }

    if (action === "listen") {
      if (args.captureId != null) {
        throw new Error("Use retrieve to hear a cached take.");
      }

      if (args.a || args.b) {
        throw new Error("Use compare to hear A and B.");
      }

      const selected = select(args, session);

      return await fresh(request, [selected], args);
    }

    if (action === "end-session") {
      if (active === session) {
        throw new Error("Capture is active.");
      }

      return formatSuccessResponse(await end(request));
    }

    return cached(args, session, request.deadline);
  } catch (error) {
    return formatErrorResponse(errorMessage(error));
  }
}

function cached(
  args: ListenArgs,
  session: CaptureSession,
  deadline: number,
): McpResponse {
  const { action, captureId } = args;
  const { sessionId } = session;

  if (action === "list") {
    return formatSuccessResponse({ sessionId, captures: cache.list(session) });
  }

  if (!captureId) {
    throw new Error("Provide a captureId from this session.");
  }

  const take = cache.get(session, captureId);

  if (action === "retrieve") {
    return listenDelivery([take], args, { sessionId, passes: 0 }, deadline);
  }

  if (action === "delete") {
    cache.delete(session, captureId);

    return formatSuccessResponse({ captureId, deleted: true });
  }

  take.info.pinned = args.pin ?? true;

  return formatSuccessResponse({ captureId, pinned: take.info.pinned });
}

function select(args: ListenArgs, session: CaptureSession): Selection {
  const prior = session.selection;
  const source = selectSource(args, prior);
  const start = args.start ?? prior?.start;
  const length = args.length ?? prior?.length;

  if (!source || !start || !length) {
    throw new Error(
      "Provide path or id, start and length for a fresh listening session.",
    );
  }

  return {
    ...source,
    start,
    length,
    preroll: args.preroll ?? prior?.preroll ?? "1bar",
    tail: args.tail ?? prior?.tail ?? "0s",
    quality: args.quality ?? prior?.quality,
    output: args.output ?? prior?.output,
    calibration: args.calibration,
  };
}

function selectSource(args: ListenArgs, prior?: Selection) {
  if (
    (args.id != null && args.ids != null) ||
    (args.path != null && args.paths != null)
  ) {
    throw new Error("Use one spelling for each target.");
  }

  const path = args.path ?? args.paths;
  const id = args.id ?? args.ids;
  const repeat = path == null && id == null;

  if (repeat && !prior) {
    return undefined;
  }

  return {
    path: repeat ? prior?.path : path,
    id: repeat ? prior?.id : id,
    expectedIds: repeat ? prior?.expectedIds : undefined,
    tap: args.tap ?? (repeat ? prior?.tap : undefined),
  };
}

function side(session: CaptureSession, value?: Side): Take | Side {
  if (
    !value ||
    [value.captureId, value.id, value.path].filter((x) => x != null).length !==
      1 ||
    value.id?.includes(",") ||
    value.path?.includes(",")
  ) {
    throw new Error("Give each comparison side one captureId, id or path.");
  }

  if (value.captureId == null) {
    return value;
  }

  if (value.tap) {
    throw new Error("A cached take already has a tap.");
  }

  return cache.get(session, value.captureId);
}

async function compare(
  args: ListenArgs,
  request: LiveRequest,
): Promise<McpResponse> {
  const { session } = request;
  const a = side(session, args.a);
  const b = side(session, args.b);

  if ("wav" in a && "wav" in b) {
    return deliverPair([a, b], args, request, 0);
  }

  const ref = "wav" in a ? a.info : "wav" in b ? b.info : undefined;
  const parts = [a, b].map((source) =>
    "wav" in source
      ? source
      : select(
          {
            ...source,
            start: args.start ?? ref?.start,
            length: args.length ?? ref?.length,
            preroll: args.preroll ?? ref?.preroll,
            tail: args.tail ?? ref?.tail,
            calibration: args.calibration,
          },
          session,
        ),
  );

  return await fresh(request, parts, args);
}

function deliverPair(
  takes: Take[],
  args: ListenArgs,
  { session, deadline }: LiveRequest,
  passes: number,
): McpResponse {
  const [a, b] = takes.map((t) => t.info);
  const fields = [
    "setId",
    "start",
    "length",
    "startBeat",
    "tempo",
    "preroll",
    "tail",
    "tap",
    "sampleRate",
    "frames",
    "offsetFrames",
  ] as const;
  const mismatches = fields.filter((key) => a?.[key] !== b?.[key]);

  return listenDelivery(
    takes,
    args,
    {
      sessionId: session.sessionId,
      passes,
      mismatches,
      timingVerified: false,
    },
    deadline,
  );
}

async function fresh(
  request: LiveRequest,
  parts: Array<Selection | Take>,
  args: ListenArgs,
): Promise<McpResponse> {
  if (active) {
    throw new Error("Another capture is active.");
  }

  active = request.session;
  const { session } = request;
  const batch: Take[] = [];
  const takes: Take[] = [];
  const keep = new Set<string>();
  let releasing = false;

  try {
    let passes = 0;

    for (const part of parts) {
      if ("wav" in part) {
        keep.add(part.info.captureId);
        takes.push(part);
        continue;
      }

      const recorded = await recordTakes(request, part);

      passes++;

      for (const take of recorded) {
        take.info.label = args.label;
        take.info.pinned = args.pin ?? false;
      }

      takes.push(...recorded);
      batch.push(...recorded);
      session.selection = {
        ...part,
        expectedIds: recorded.map((t) => t.info.id),
        calibration: undefined,
      };
      session.expires = Date.now() + ROUTE_IDLE_MS;
    }

    const delivery = {
      ...args,
      quality: args.quality ?? session.selection?.quality,
      output: args.output ?? session.selection?.output,
    };
    const result =
      args.action === "compare"
        ? deliverPair(takes, delivery, request, passes)
        : listenDelivery(
            takes,
            delivery,
            {
              sessionId: session.sessionId,
              passes,
              simultaneous: takes.length > 1,
            },
            request.deadline,
          );

    if (args.restore) {
      releasing = true;
      await end(request);
    }

    cache.save(session, batch, keep);

    return result;
  } catch (error) {
    if (!releasing && session.setId != null) {
      try {
        await end(request);
      } catch (cleanup) {
        throw new Error(
          errorMessage(error) + ". Cleanup: " + errorMessage(cleanup),
          { cause: cleanup },
        );
      }
    }

    throw error;
  } finally {
    active = undefined;
  }
}

async function end(request: LiveRequest): Promise<object> {
  const { session } = request;

  if (!session.setId) {
    return { released: true };
  }

  const result = readResult(
    await callCapture(
      { ...request, signal: undefined, deadline: Date.now() + 3000 },
      "end",
    ),
  ) as { released: boolean; warnings?: string[] };

  if (!result.released) {
    throw new Error(
      result.warnings?.length
        ? result.warnings.join(", ")
        : "Check the capture routes in Live.",
    );
  }

  delete session.selection;

  return result;
}
