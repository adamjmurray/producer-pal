// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

// The tag and the GitHub release both need release/ to be this checkout's
// finished package, so they share these checks.

import { join } from "node:path";
import {
  type Checkout,
  checkBuildMatchesCheckout,
  readBuildInfo,
} from "../build-info.ts";
import { checkMcpbPackaged } from "./packaged-mcpb.ts";
import { checkPackagedPortals } from "./packaged-portals.ts";

/**
 * Check that release/ was built from this checkout and then packaged.
 *
 * @param options - The repo, package.json's version, and the checkout
 * @param options.rootDir - The repo root
 * @param options.version - package.json's version
 * @param options.checkout - HEAD and tree state now
 * @returns Refusal lines (headline first), or null when it is ready
 */
export function checkPackagedRelease(options: {
  rootDir: string;
  version: string;
  checkout: Checkout;
}): string[] | null {
  const { rootDir, version, checkout } = options;
  const releaseDir = join(rootDir, "release");

  return (
    checkBuildMatchesCheckout({
      build: readBuildInfo(releaseDir),
      version,
      checkout,
    }) ??
    // release:amxd wipes release/, so stopping after it leaves no .mcpb.
    checkMcpbPackaged(releaseDir) ??
    // The mcpb is a zip, so check the portal it was packed from, and npm's copy.
    checkPackagedPortals([
      join(rootDir, "claude-desktop-extension"),
      join(rootDir, "npm"),
    ])?.split("\n") ??
    null
  );
}
