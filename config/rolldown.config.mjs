// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "rolldown";
import { replacePlugin } from "rolldown/plugins";
import {
  DEV_BUILD_MARKER,
  hasDevBuildFlags,
} from "../scripts/build-and-release/helpers/build-flag-guard.ts";
import { BUILD_SHA } from "./build-sha.mjs";
import { bundleDevice } from "./rolldown-plugin-bundle-device.mjs";
import { copyFiles } from "./rolldown-plugin-copy.mjs";
import { embedPluginHost } from "./rolldown-plugin-embed-plugin-host.mjs";
import { embedRemoteScript } from "./rolldown-plugin-embed-remote-script.mjs";
import { inlineChatUI } from "./rolldown-plugin-inline-chat-ui.mjs";
import {
  stubBuildStats,
  stubCodeExec,
  stubPluginHostTool,
} from "./rolldown-plugin-stub-modules.mjs";

const __dirname = dirname(fileURLToPath(import.meta.url));
const rootDir = join(__dirname, "..");

const licensePath = join(rootDir, "LICENSE");
const licenseText = readFileSync(licensePath, "utf-8");

const thirdPartyLicensesFolder = join(rootDir, "licenses");

// The two folders the portal is written to.
const extensionDir = join(rootDir, "claude-desktop-extension");
const npmDir = join(rootDir, "npm");

const envVarReplacements = {
  "process.env.BUILD_SHA": JSON.stringify(BUILD_SHA),
  "process.env.ENABLE_LIVE_API": JSON.stringify(process.env.ENABLE_LIVE_API),
  "process.env.ENABLE_CODE_EXEC": JSON.stringify(process.env.ENABLE_CODE_EXEC),
  "process.env.ENABLE_GEN_UI": JSON.stringify(process.env.ENABLE_GEN_UI),
  "process.env.ENABLE_WARP_MARKERS": JSON.stringify(
    process.env.ENABLE_WARP_MARKERS,
  ),
  "process.env.ENABLE_LISTENER": JSON.stringify(process.env.ENABLE_LISTENER),
  "process.env.ENABLE_REMOTE_CORS": JSON.stringify(
    process.env.ENABLE_REMOTE_CORS,
  ),
  "process.env.ENABLE_OBJECT_PROBE": JSON.stringify(
    process.env.ENABLE_OBJECT_PROBE,
  ),
  "process.env.ENABLE_STALE_LIVE_API_CHECK": JSON.stringify(
    process.env.ENABLE_STALE_LIVE_API_CHECK,
  ),
};

// Substitute dev-only modules with do-nothing stubs unless the build asked for
// them. ENABLE_BUILD_STATS is deliberately absent from the replacements above:
// nothing in src/ reads it, because the flag picks a module rather than a value.
// See config/rolldown-plugin-stub-modules.mjs.
const stubPlugins = [
  ...(process.env.ENABLE_CODE_EXEC !== "true" ? [stubCodeExec()] : []),
  ...(process.env.ENABLE_BUILD_STATS !== "true" ? [stubBuildStats()] : []),
  // The debug tool rides on the dev build's ENABLE_LIVE_API.
  ...(process.env.ENABLE_LIVE_API !== "true" ? [stubPluginHostTool()] : []),
];

const resolveOptions = {
  alias: { "#src": join(rootDir, "src") },
  extensions: [".mjs", ".js", ".json", ".node", ".ts"],
};

// Bundles ship readable, not minified — a stack trace from the Max V8 runtime
// has to be traceable back to the source by eye. `comments: false` strips the
// source comments so the bundle doesn't carry them into a user's device.
const outputBase = {
  format: "es",
  comments: false,
  minify: false,
};

// A build with any dev-only flag on says so in its header. The release steps
// refuse a device carrying it (scripts/build-and-release/helpers/build-flag-guard.ts).
const devBuildHeader = hasDevBuildFlags(process.env)
  ? `/* ${DEV_BUILD_MARKER} */\n`
  : "";

// Rolldown's re-export trailer, always the last statement in the chunk.
const EXPORT_TRAILER = /\nexport\s*\{[^{}]*\};?\s*$/;

const addLicenseHeader = (options = {}) => ({
  name: "add-license-header",
  renderChunk(code) {
    const shebang = options.shebang ? `${options.shebang}\n` : "";

    return `${shebang}${devBuildHeader}/*\n${licenseText}${
      options.includeThirdPartyLicenses
        ? "\nThis file includes bundled dependencies.\nSee https://github.com/adamjmurray/producer-pal/tree/main/licenses for third-party licenses."
        : ""
    }\n*/\n\n${code}`;
  },
});

export default defineConfig([
  {
    input: join(rootDir, "src/live-api-adapter/live-api-adapter.ts"),
    output: {
      ...outputBase,
      file: join(rootDir, "max-for-live-device/live-api-adapter.js"),
    },
    platform: "node",
    resolve: resolveOptions,
    transform: { target: "es2023" },
    plugins: [
      ...stubPlugins,
      replacePlugin(envVarReplacements, { preventAssignment: true }),
      {
        // Max's V8 runs this as a plain script, not a module, so rolldown's
        // export trailer is a SyntaxError at device load. Match it anchored to
        // the END of the chunk: an unanchored /\nexport.*/ eats the FIRST line
        // starting with "export", which a bundled string can supply (a JS
        // example in a tool description), leaving the real trailer behind.
        // Nothing downstream parses the result, so a miss has to throw here.
        name: "strip-top-level-exports",
        renderChunk: (code) => {
          const stripped = code.replace(EXPORT_TRAILER, "\n");

          if (stripped === code) {
            throw new Error(
              "strip-top-level-exports: no `export { … };` trailer at the end " +
                "of live-api-adapter.js — check what rolldown emitted before " +
                "shipping it to Max.",
            );
          }

          return stripped;
        },
      },
      addLicenseHeader(),
    ],
  },
  {
    input: join(rootDir, "src/mcp-server/mcp-server.ts"),
    output: {
      ...outputBase,
      file: join(rootDir, "max-for-live-device/mcp-server.mjs"),
    },
    platform: "node",
    external: ["max-api"],
    resolve: resolveOptions,
    transform: { target: "es2023" },
    plugins: [
      ...stubPlugins,
      replacePlugin(envVarReplacements, { preventAssignment: true }),
      inlineChatUI(), // Inline chat-ui.html for frozen .amxd builds
      embedRemoteScript(), // Inline the Python remote script, same reason
      embedPluginHost(), // And the plug-in host wrappers
      addLicenseHeader({ includeThirdPartyLicenses: true }),
    ],
  },
  {
    input: join(rootDir, "src/portal/producer-pal-portal.ts"),
    output: [
      {
        ...outputBase,
        file: join(extensionDir, "producer-pal-portal.js"),
      },
      {
        ...outputBase,
        file: join(npmDir, "producer-pal-portal.js"),
      },
    ],
    platform: "node",
    resolve: {
      alias: {
        "#src": join(rootDir, "src"),
        // The portal only talks to a local HTTP server, so the MCP SDK's OAuth
        // path is dead code. Stub it out to keep pkce-challenge unbundled.
        "pkce-challenge": join(
          rootDir,
          "src/portal/pkce-challenge-disabled.ts",
        ),
      },
    },
    transform: { target: "es2023" },
    plugins: [
      ...stubPlugins,
      addLicenseHeader({
        includeThirdPartyLicenses: true,
        shebang: "#!/usr/bin/env node",
      }),
      replacePlugin(envVarReplacements, { preventAssignment: true }),
      // Same reason as the device bundle: the portal installs the remote script
      // and must not read remote-script/ off disk when it runs.
      embedRemoteScript(),
      embedPluginHost(),
      // The frozen device ships as a file beside the portal, not inside it.
      // Only `npm run release:mcpb` sets this; plain builds bundle none.
      bundleDevice({
        dirs: [extensionDir, npmDir],
        deviceFile: process.env.PRODUCER_PAL_DEVICE_FILE,
      }),
      copyFiles([
        { src: licensePath, dest: extensionDir },
        {
          src: thirdPartyLicensesFolder,
          dest: extensionDir,
        },
        { src: licensePath, dest: npmDir },
        {
          src: [
            join(thirdPartyLicensesFolder, "mcp-typescript-sdk-license"),
            join(thirdPartyLicensesFolder, "zod-license"),
            join(thirdPartyLicensesFolder, "README.md"),
          ],
          dest: join(npmDir, "licenses"),
        },
        {
          src: join(rootDir, "assets/image/producer-pal-logo.svg"),
          dest: npmDir,
        },
      ]),
    ],
  },
]);
