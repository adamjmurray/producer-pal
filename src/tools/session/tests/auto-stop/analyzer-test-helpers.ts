// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { vi } from "vitest";
import { handlePluginHostResponse } from "#src/live-api-adapter/protocols/plugin-host-v8-protocol.ts";
import { type Transport } from "./auto-stop-test-helpers.ts";

export const PLAYING = { playing: true, filing: false };
export const FILING = { playing: false, filing: true };
export const DONE = { playing: false, filing: false };

type Status = typeof PLAYING;

/**
 * Analyzers that give these answers after the stop, one per ask, and then the
 * last one for good. Until the transport stops they are playing.
 * @param world - The transport
 * @param analyzers - Each analyzer's answers
 * @returns How many times they were asked after the stop
 */
export function setupAnalyzers(
  world: Transport,
  ...analyzers: Status[][]
): () => number {
  let asks = 0;

  vi.mocked(globalThis.messnamed).mockImplementation(
    (_bus: string, ...args: unknown[]) => {
      const { op } = JSON.parse(args[2] as string) as { op: string };

      if (op !== "listener_status") {
        return;
      }

      for (const answers of analyzers) {
        const status = world.isPlaying()
          ? PLAYING
          : (answers[asks] ?? answers.at(-1));

        handlePluginHostResponse(
          args[1] as string,
          JSON.stringify({ success: true, listener: true, ...status }),
        );
      }

      asks += world.isPlaying() ? 0 : 1;
    },
  );

  return () => asks;
}
