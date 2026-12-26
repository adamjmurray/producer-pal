// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import Max from "max-api";
import { errorMessage } from "#src/shared/error-message.ts";
import { nodeError } from "../../node-for-max-logger.ts";
import { writeSampleAudioEnabled } from "./global-settings-store.ts";

/**
 * Handle the Setup tab's Sample Audio toggle: apply and save the setting, then
 * send back what took effect, so a failed save flips the toggle back.
 *
 * @param config - Node's config, updated in place
 * @param config.sampleAudioEnabled - Whether ppal-read-clip may attach audio
 */
export function registerSampleAudioToggle(config: {
  sampleAudioEnabled: boolean;
}): void {
  Max.addHandler("sampleAudioEnabled", (value: unknown) => {
    const next = Number(value) === 1;

    try {
      writeSampleAudioEnabled(next);
      config.sampleAudioEnabled = next;
    } catch (error) {
      nodeError(
        `Producer Pal: couldn't save the sample audio setting: ${errorMessage(error)}`,
      );
    }

    void showSampleAudioEnabled(config.sampleAudioEnabled);
  });
}

/**
 * Show the setting on the device. The Set doesn't store it, so the toggle is
 * blank until Node sends it.
 *
 * @param enabled - The setting in effect
 */
export async function showSampleAudioEnabled(enabled: boolean): Promise<void> {
  await Max.outlet("config", "sampleAudioEnabled", enabled ? 1 : 0);
}
