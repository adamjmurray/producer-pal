// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { livePath } from "#src/shared/live-api-path-builders.ts";
import { children } from "#src/test/mocks/mock-live-api.ts";
import {
  type RegisteredMockObject,
  registerMockObject,
} from "#src/test/mocks/mock-registry.ts";
import {
  installWrapper,
  registerWrapperDevice,
  type WrapperMessage,
} from "./plugin-host-wrapper-fixtures.ts";

/** What each Max audio effect answers to `listener_info`: its Keep Last, or
 * null for a device that doesn't answer (not a listener, or an old one). */
export type ListenerAnswers = Record<string, boolean | null>;

/**
 * Put the plug-in host bus in place, answering `listener_info` by device id.
 * @param answers - Each Max audio effect's answer; an id left out is silent
 * @returns The requests the bus heard
 */
export function installListeners(answers: ListenerAnswers): WrapperMessage[] {
  return installWrapper({
    listener_info: (request) => {
      const keepLast = answers[String(request.deviceId)];

      return (
        keepLast == null
          ? undefined
          : { success: true, listener: true, keepLast }
      ) as WrapperMessage;
    },
  });
}

/**
 * Register t0 holding the given devices, each a Max audio effect at its index,
 * and the track itself taking inserts.
 * @param ids - The device ids, in order; ids named "plain" are native devices
 * @returns The track mock
 */
export function registerChainWith(ids: string[]): RegisteredMockObject {
  const track = registerMockObject("track-0", {
    path: livePath.track(0),
    type: "Track",
    properties: { devices: children(...ids) },
    // Live puts the new device where it was told, so its path says where.
    methods: {
      insert_device: (_name: unknown, position?: unknown) => {
        registerMockObject("inserted", {
          path: String(
            livePath.track(0).device(Number(position ?? ids.length)),
          ),
          properties: { type: 2 },
        });

        return ["id", "inserted"];
      },
    },
  });

  for (const [index, id] of ids.entries()) {
    const path = String(livePath.track(0).device(index));

    if (id.startsWith("plain")) {
      registerMockObject(id, { path, properties: { type: 2 } });
    } else {
      registerWrapperDevice({ id, path });
    }
  }

  registerMockObject("inserted", {
    path: String(livePath.track(0).device(ids.length)),
    properties: { type: 2 },
  });

  return track;
}
