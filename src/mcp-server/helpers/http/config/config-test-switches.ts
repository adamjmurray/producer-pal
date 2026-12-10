// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { type ProducerPalConfig } from "#src/shared/config.ts";
import { setScratchConfigDir } from "../../config-store/scratch-config-dir.ts";
import { setRemoteScriptEnabled } from "../../../rpc/remote-script/remote-script-client.ts";
import { setRemoteScriptMinVersion } from "../../../rpc/remote-script/port/remote-script-version.ts";
import { type ConfigBody } from "./config-body.ts";

/**
 * Apply the POST /config test switches (evals and e2e only). None is a device
 * setting, so none is sent to Max; each is listed in `config` only while set.
 *
 * @param incoming - The validated update
 * @param config - Node's config, updated in place
 */
export function applyConfigTestSwitches(
  incoming: ConfigBody,
  config: ProducerPalConfig,
): void {
  if (incoming.remoteScriptEnabled !== undefined) {
    config.remoteScriptEnabled = incoming.remoteScriptEnabled;
    setRemoteScriptEnabled(incoming.remoteScriptEnabled);
  }

  if (incoming.remoteScriptMinVersion !== undefined) {
    if (incoming.remoteScriptMinVersion == null) {
      delete config.remoteScriptMinVersion;
    } else {
      config.remoteScriptMinVersion = incoming.remoteScriptMinVersion;
    }

    setRemoteScriptMinVersion(incoming.remoteScriptMinVersion);
  }

  if (incoming.scratchConfig !== undefined) {
    setScratchConfigDir(incoming.scratchConfig);

    if (incoming.scratchConfig) {
      config.scratchConfig = true;
    } else {
      delete config.scratchConfig;
    }
  }
}
