// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import preact from "@preact/preset-vite";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "vite";
import { viteSingleFile } from "vite-plugin-singlefile";
import { BUILD_SHA } from "./build-sha.mjs";

const __dirname = dirname(fileURLToPath(import.meta.url));
const rootDir = join(__dirname, "..");
const licensePath = join(rootDir, "LICENSE");
const licenseText = readFileSync(licensePath, "utf-8");
// Where the chat UI is written. The build-contents test and the gen-UI browser
// test point it away from the device's folder so they never touch it. A
// relative path is from the repo root.
const outDir = resolve(
  rootDir,
  process.env.CHAT_UI_OUT_DIR ?? "max-for-live-device",
);
const chatUIPath = join(outDir, "chat-ui.html");
const buildInputsPath = join(outDir, "chat-ui.inputs.json");
// The unfinished generative-UI panel is build-flagged; a release UI must carry
// none of its code.
const genUi = process.env.ENABLE_GEN_UI === "true";

let buildInputs: string[] = [];
let buildStartedAt = 0;

export default defineConfig({
  // Bake the build identity in, same as the rolldown bundles do. The browser has
  // no `process`, so this must always substitute to a literal.
  define: {
    "process.env.BUILD_SHA": JSON.stringify(BUILD_SHA),
    "process.env.ENABLE_GEN_UI": JSON.stringify(String(genUi)),
  },
  resolve: {
    alias: {
      "#webui": resolve(__dirname, "../webui/src"),
      "#src": resolve(__dirname, "../src"),
    },
  },
  plugins: [
    preact(),
    tailwindcss(),
    viteSingleFile({ removeViteModuleLoader: true }),
    {
      name: "rename-output",
      closeBundle() {
        const oldPath = join(outDir, "index.html");

        try {
          renameSync(oldPath, chatUIPath);
          console.log(
            `Renamed ${oldPath.replace(rootDir + "/", "")} -> ${chatUIPath.replace(rootDir + "/", "")}`,
          );
        } catch (err: unknown) {
          const message = err instanceof Error ? err.message : String(err);

          console.error("Error renaming file:", message);
        }
      },
    },
    {
      // The minifier writes "\0" in a template literal as a raw NUL byte. Max
      // silently won't run a script with one, and the server bundle inlines this
      // file. Not `\0`: before a digit that's a syntax error.
      name: "escape-nul-bytes",
      closeBundle() {
        const content = readFileSync(chatUIPath, "utf-8");

        writeFileSync(chatUIPath, content.replaceAll("\0", "\\x00"), "utf-8");
      },
    },
    {
      name: "add-license-header",
      closeBundle() {
        try {
          const content = readFileSync(chatUIPath, "utf-8");

          const licenseHeader = `<!--
${licenseText}
This file includes bundled dependencies:
- Preact (MIT)
- Marked (MIT)
- DOMPurify (Apache-2.0 OR MPL-2.0)
- idb (ISC)
- @noble/ciphers (MIT)
- Tailwind CSS, incl. @tailwindcss/typography (MIT)
- Vercel AI SDK: ai, @ai-sdk/{anthropic,google,mistral,openai,provider-utils} (Apache-2.0)
- @openrouter/ai-sdk-provider (Apache-2.0)
- @openai/agents (MIT)
- @google/genai (Apache-2.0)
- CodeMirror 6: @codemirror/{state,view,commands,language,lang-markdown} (MIT)
- @lezer/highlight (MIT)
- @modelcontextprotocol/sdk (MIT)

See https://github.com/adamjmurray/producer-pal/tree/main/licenses for third-party licenses.
-->

`;

          const contentWithHeader = licenseHeader + content;

          writeFileSync(chatUIPath, contentWithHeader, "utf-8");
          console.log(
            `Added license header to ${chatUIPath.replace(rootDir + "/", "")}`,
          );
        } catch (err: unknown) {
          const message = err instanceof Error ? err.message : String(err);

          console.error("Error adding license header:", message);
        }
      },
    },
    {
      // Record what this build read, and when it started. The rolldown build
      // compares the record to decide whether to re-run this one, and it can't
      // know the UI pulls in src/shared any other way. See
      // config/rolldown-plugin-inline-chat-ui.mjs.
      name: "record-build-inputs",
      buildStart() {
        // Not the output's mtime, which is stamped when the build FINISHES: a
        // source saved while the build was running would then look older than
        // the output that missed it, and stay invisible forever.
        buildStartedAt = Date.now();
      },
      buildEnd() {
        buildInputs = [...this.getModuleIds()]
          // Drop query suffixes (?used, ?direct) so paths compare as files.
          .map((id) => id.replace(/[?#].*$/, ""))
          .filter(
            (id) =>
              // Skips virtual modules (\0…) along with dependencies, which
              // package-lock.json covers instead.
              id.startsWith(rootDir) &&
              !id.includes("/node_modules/") &&
              existsSync(id),
          );
      },
      closeBundle() {
        writeFileSync(
          buildInputsPath,
          // The SHA and the flags are baked in by `define`, and none changes
          // a file, so mtimes alone can't spot that change.
          `${JSON.stringify(
            {
              buildSha: BUILD_SHA,
              genUi,
              startedAt: buildStartedAt,
              inputs: [...new Set(buildInputs)].toSorted(),
            },
            null,
            2,
          )}\n`,
          "utf-8",
        );
      },
    },
  ],
  root: "webui",
  server: { port: 5173 },
  build: {
    outDir,
    emptyOutDir: false,
    cssCodeSplit: false,
    assetsInlineLimit: 100000000,
  },
});
