// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

// the entry point / loader script for the MCP server running inside Ableton Live via Node for Max
import Max from "max-api";
import { BUILD_SHA, VERSION } from "#src/shared/config.ts";
import { createExpressApp } from "./create-express-app.ts";
import { registerV8StartedRoute } from "./max-api-adapter.ts";
import { syncDeviceInstallNotice } from "./rpc/device-install/device-install-notice.ts";
import { registerDeviceReportRoute } from "./rpc/device-install/device-report-route.ts";
import { registerHostDeviceRoute } from "./rpc/device-install/host-device.ts";
import { askDeviceToReport } from "./rpc/device-install/device-source.ts";
import { isConfigDirInert } from "./helpers/config-store/config-markdown-store.ts";
import { readSampleAudioEnabled } from "./helpers/config-store/global-settings-store.ts";
import { showSampleAudioEnabled } from "./helpers/config-store/sample-audio-toggle.ts";
import { registerGlobalContextNodeRoutes } from "./helpers/global-context/global-context-node-routes.ts";
import {
  parseServerArgs,
  startHttpListeners,
} from "./helpers/http/http-listeners.ts";
import { getUpdate } from "./helpers/http/update-check.ts";
import { registerMemoryNodeRoutes } from "./helpers/memory/memory-node-routes.ts";
import { loadBlockedPluginParams } from "./helpers/request-overrides/blocked-plugin-params.ts";
import { loadToolTimeouts } from "./helpers/request-overrides/tool-timeouts.ts";
import { registerCustomSkillsNodeRoutes } from "./helpers/skills-custom/custom-skills-node-routes.ts";
import { registerNodeRoute } from "./rpc/node-request-protocol.ts";
import { pluginPresetRoute } from "./live-library/query/plugin-presets/plugin-preset-route.ts";
import { registerLibraryRoutes } from "./live-library/library-routes.ts";
import {
  nodeError,
  nodeInfo,
  nodeLog,
  nodeWarn,
} from "./node-for-max-logger.ts";
import {
  LINK_DOWN_ADVICE,
  registerLinkCheckRoute,
  startupLinkCheck,
} from "./rpc/link-check/link-check.ts";
import { registerSampleAudioRoute } from "./rpc/audio-files/sample-audio-route.ts";
import { registerRemoteScriptRoutes } from "./rpc/remote-script/remote-script-routes.ts";

registerLibraryRoutes();
registerNodeRoute("pluginPresets", pluginPresetRoute, 30000);
registerRemoteScriptRoutes();
registerDeviceReportRoute();
registerHostDeviceRoute();
registerGlobalContextNodeRoutes();
registerMemoryNodeRoutes();
registerCustomSkillsNodeRoutes();
registerV8StartedRoute();
registerLinkCheckRoute();
registerSampleAudioRoute();

// Cast process to access Node.js argv (max-globals.d.ts has limited process type)
const { port } = parseServerArgs(
  (process as unknown as { argv: string[] }).argv,
);

// The build SHA disambiguates two builds of the same version — the only way a
// bug report can name the exact artifact it came from.
const versionLabel = BUILD_SHA ? `${VERSION} (${BUILD_SHA})` : VERSION;

nodeLog(`Producer Pal ${versionLabel} starting MCP server on port ${port}...`);

const devFlags = [
  ["ENABLE_LIVE_API", process.env.ENABLE_LIVE_API],
  ["ENABLE_CODE_EXEC", process.env.ENABLE_CODE_EXEC],
  ["ENABLE_GEN_UI", process.env.ENABLE_GEN_UI],
  ["ENABLE_WARP_MARKERS", process.env.ENABLE_WARP_MARKERS],
  ["ENABLE_REMOTE_CORS", process.env.ENABLE_REMOTE_CORS],
  ["ENABLE_OBJECT_PROBE", process.env.ENABLE_OBJECT_PROBE],
  ["ENABLE_STALE_LIVE_API_CHECK", process.env.ENABLE_STALE_LIVE_API_CHECK],
].filter(([, value]) => value === "true");

if (devFlags.length > 0) {
  nodeWarn(
    `Producer Pal: dev-only flags enabled — do not use this build in production: ${devFlags
      .map(([name]) => name)
      .join(", ")}`,
  );
}

// Only a Live started from a test process gets here (VITEST is inherited by an
// app macOS cold-starts). Say it out loud: everything under ~/.producer-pal —
// global context, memory, skill overrides — reads empty and writes vanish,
// which otherwise looks like a working server with nothing saved.
if (isConfigDirInert()) {
  nodeWarn(
    "Producer Pal: ~/.producer-pal is disabled (VITEST is set in this " +
      "process). Global context, memory, and skill overrides will read as " +
      "empty and writes will be dropped.",
  );
}

loadToolTimeouts();
loadBlockedPluginParams();

// Generous: V8 can be busy loading a big Set when the server comes up.
const STARTUP_LINK_CHECK_MS = 15_000;

const appServer = createExpressApp();

function announceStarted(): void {
  const url = `http://localhost:${port}/mcp`;

  nodeLog(
    `Producer Pal ${versionLabel} running.\nConnect Claude Desktop or another MCP client to ${url}`,
  );
  void Max.outlet("version", VERSION);

  // We need to use our own started event because the Node for Max started
  // occurs too early, before our message handlers are registered.
  void Max.outlet("started");

  void showSampleAudioEnabled(readSampleAudioEnabled());

  // The device knows where its file is; this is how Node finds out.
  askDeviceToReport();

  void startupLinkCheck(STARTUP_LINK_CHECK_MS).then((answered) => {
    if (answered) {
      nodeInfo("Producer Pal link check: the device answered.");
    } else {
      nodeError(
        `Producer Pal link check failed: the device didn't answer the server within ${STARTUP_LINK_CHECK_MS / 1000}s. ` +
          `Tool calls will be refused. ${LINK_DOWN_ADVICE} ` +
          `Server pid ${process.pid}.`,
      );
    }
  });

  // The process's only GitHub request. `GET /update` reuses this same result
  // rather than making its own — see update-check.ts.
  void getUpdate().then((update) => {
    if (update) {
      nodeLog(`Producer Pal update available: ${update.version}`);
      // One value only: the patch builds its label from it.
      void Max.outlet("update_available", update.version);
    }

    // The install notice waits for this answer: it gives way to the update.
    void syncDeviceInstallNotice();
  });
}

// A failure to listen rejects unhandled, which stops the script with the error.
void startHttpListeners(appServer, {
  port,
  onListening: announceStarted,
});
