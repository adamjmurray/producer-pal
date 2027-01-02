// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { FROZEN_DEVICE_FILENAME } from "../frozen-device.ts";
import { MCPB_FILENAME } from "../packaged/packaged-mcpb.ts";
import { isPrerelease } from "../../version/release-tag.ts";
import { releaseDownloadUrl, REPO_URL } from "./release-downloads.ts";
import { CODEX_ZIP_FILENAME } from "../../../desktop-extension/codex-plugin-zip.ts";

/**
 * The description a draft release starts with: download links, then a spot for
 * the hand-written notes.
 *
 * @param version - The release's version
 * @returns Markdown
 */
export function releaseNotes(version: string): string {
  const link = (label: string, filename: string): string =>
    `[${label}](${releaseDownloadUrl(version, filename)})`;

  const testBuild = isPrerelease(version)
    ? [
        `This is a test build. For everyday use, get the [latest release](${REPO_URL}/releases/latest).`,
        "",
      ]
    : [];

  return [
    "## Downloads",
    "",
    ...testBuild,
    `- ${link("Claude Desktop extension", MCPB_FILENAME)}: lets Claude Desktop control Ableton Live.`,
    `- ${link("ChatGPT desktop app plugin", CODEX_ZIP_FILENAME)}: lets the ChatGPT desktop app control Ableton Live (in Codex mode). Always runs version ${version}.`,
    `- ${link("Max for Live device", FROZEN_DEVICE_FILENAME)}: the Producer Pal device to add to your Live Set.`,
    "",
    "<!-- Write the release notes below. -->",
    "",
  ].join("\n");
}
