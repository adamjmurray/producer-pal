// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { vi } from "vitest";
import { requestNode } from "#src/live-api-adapter/protocols/node-request-v8-protocol.ts";
import {
  type BrowserItem,
  REMOTE_SCRIPT_ROUTES,
} from "#src/tools/device/create/helpers/remote-script-contract.ts";
import { livePath } from "#src/shared/live-api-path-builders.ts";
import { children } from "#src/test/mocks/mock-live-api.ts";
import {
  type RegisteredMockObject,
  type RegisteredMockObjectOptions,
  registerMockObject,
} from "#src/test/mocks/mock-registry.ts";
import { mockWorkingDeviceMoves } from "#src/tools/device/update/tests/update-device-test-helpers.ts";

/** Where the temp track a browser device loads onto lands. */
export const TEMP_TRACK = livePath.track(1);

interface TempTrackMocks {
  tempTrack: RegisteredMockObject;
  songView: RegisteredMockObject;
}

/**
 * Make `create_midi_track` add an empty temp track at t1, and register the
 * views a browser load selects through.
 * @param liveSet - The Live Set mock
 * @returns The temp track and the song view
 */
export function registerTempTrack(
  liveSet: RegisteredMockObject,
): TempTrackMocks {
  liveSet.methods.create_midi_track = vi.fn(() => ["id", "temp-track"]);

  const tempTrack = registerMockObject("temp-track", {
    path: TEMP_TRACK,
    type: "Track",
    properties: { devices: [] },
  });

  registerMockObject("selected-track", { path: livePath.view.selectedTrack });

  const songView = registerMockObject("song-view", {
    path: livePath.view.song,
  });

  return { tempTrack, songView };
}

/**
 * Register the Live Set and a t0 holding one device, where a browser device
 * is created.
 * @returns The Live Set and track mocks
 */
export function registerTargetTrack(): {
  liveSet: RegisteredMockObject;
  track: RegisteredMockObject;
} {
  const liveSet = mockWorkingDeviceMoves();

  liveSet.methods.delete_track = vi.fn();

  const track = registerMockObject("track-0", {
    path: livePath.track(0),
    type: "Track",
    properties: { devices: children("existing") },
  });

  registerMockObject("existing", { path: livePath.track(0).device(0) });

  return { liveSet, track };
}

/**
 * Land a device with the given id at the end of the temp track, the way a
 * browser load does.
 * @param tempTrack - The temp track mock
 * @param id - The new device's id
 * @param options - What the new device reports about itself
 */
export function landOnTempTrack(
  tempTrack: RegisteredMockObject,
  id: string,
  options: RegisteredMockObjectOptions = {},
): void {
  const devices = tempTrack.properties.devices as unknown[];

  registerMockObject(id, {
    path: TEMP_TRACK.device(devices.length / 2),
    ...options,
  });
  tempTrack.properties.devices = [...devices, "id", id];
}

/**
 * Answer the remote script: the lookup finds `item`, and each load runs
 * `onLoad` and succeeds. The test file mocks `requestNode`.
 * @param item - What the lookup finds
 * @param onLoad - Lands the loaded device
 */
export function answerRemoteScript(
  item: BrowserItem | Record<string, unknown>,
  onLoad: () => void,
): void {
  vi.mocked(requestNode).mockImplementation((route) => {
    if (route === REMOTE_SCRIPT_ROUTES.resolve) {
      return Promise.resolve({
        success: true,
        result: { available: true, item },
      });
    }

    onLoad();

    return Promise.resolve({ success: true, result: { available: true } });
  });
}
