// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { livePath } from "#src/shared/live-api-path-builders.ts";
import { children } from "#src/test/mocks/mock-live-api.ts";
import { registerMockObject } from "#src/test/mocks/mock-registry.ts";
import {
  installWrapper,
  registerWrapperDevice,
  type WrapperMessage,
} from "#src/tools/device/tests/helpers/plugin-host-wrapper-fixtures.ts";

export const take = {
  action: "capture",
  owner: "client",
  setId: "set",
  wavPath: "take.wav",
  bar: 3,
  beat: 1,
  bars: 1,
  lengthQ: 0,
  preBars: 1,
  preQ: 0,
  preSec: 0,
  tail: 0,
  idleMs: 60000,
} as const;

const status = {
  setId: "set",
  transport: false,
  recording: false,
  active: false,
  owned: false,
  sampleRate: 48000,
  numerator: 4,
  denominator: 4,
  tempo: 120,
};

/**
 * Register muted tracks and a Main capture device on the wrapper bus.
 * @param replies - Changes to the normal answer for each action
 * @param devices - Number of capture devices on Main
 * @returns Requests in order
 */
export function installCapture(
  replies: Record<string, WrapperMessage> = {},
  devices = 1,
): WrapperMessage[] {
  const ids = Array.from({ length: devices }, (_, i) => `capture-${i}`);

  registerMockObject("10", {
    path: livePath.masterTrack(),
    type: "Track",
    properties: {
      name: "Main",
      devices: children("native", "listener", ...ids),
    },
  });

  for (const [i, id] of ["native", "listener", ...ids].entries()) {
    registerWrapperDevice({
      id,
      path: String(livePath.masterTrack().device(i)),
      className: i === 0 ? "Limiter" : "MxDeviceAudioEffect",
    });
  }

  for (const i of [0, 1, 2, 3, 4]) {
    registerMockObject(String(20 + i), {
      path: i === 3 ? livePath.returnTrack(0) : livePath.track(i),
      type: "Track",
      properties: {
        name: `Source ${i}`,
        mute: 1,
        has_audio_output: i === 4 ? 0 : 1,
        has_audio_input: i === 3 ? 0 : 1,
      },
    });
  }

  return installWrapper({
    capture_info: ({ deviceId }) => ({
      success: true,
      capture: deviceId !== "listener",
    }),
    capture: (request) => {
      const action = String(request.action);
      let pair = 0;
      const inputs = (request.sources as WrapperMessage[] | undefined)?.map(
        ({ path, name, tap }) => ({
          path,
          trackName: name,
          pair: path === "mt" ? 0 : ++pair,
          tap,
          changed: true,
        }),
      );
      const normal: Record<string, WrapperMessage> = {
        status,
        arm: {
          ready: true,
          armId: "armed",
          inputs,
          sampleRate: 48000,
          range: {
            begin: 8,
            end: 12,
            from: 4,
            bars: [8, 12],
            tempo: 120,
            numerator: 4,
            denominator: 4,
            tail: 0,
          },
        },
        start: { complete: true, firstClock: 1, lastClock: 2 },
      };

      return { success: true, ...normal[action], ...replies[action] };
    },
  });
}
