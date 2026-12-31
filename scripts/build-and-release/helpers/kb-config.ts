// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import path from "node:path";
import { TRANSLATED_LOCALES } from "../../../docs/.vitepress/localization/locales.ts";

export interface KbItem {
  src: string;
  isDir?: boolean;
  flatName?: string;
  exclude?: string[];
  /** Only include files matching this pattern (for directory items) */
  filter?: RegExp;
}

export interface KbConfig {
  projectRoot: string;
  outputDir: string;
  FLAT_SEP: string;
  codeExts: string[];
  ignorePatterns: RegExp[];
  items: KbItem[];
  flattenPath: (pathStr: string) => string;
}

/**
 * Creates the items array defining what to include in knowledge base
 * @returns Array of item configurations
 */
function createItemsArray(): KbItem[] {
  return [
    // Project overview
    { src: "AGENTS.md" },
    { src: "CONTRIBUTING.md" },
    { src: "DEVELOPERS.md" },
    { src: "README.md" },
    { src: "LICENSE" },
    { src: "SECURITY.md" },
    { src: "package.json" },

    // Dev docs (entire directory, exclude img)
    {
      src: "dev",
      isDir: true,
      exclude: ["img"],
    },

    // User docs, in English only: the translations repeat them
    {
      src: "docs",
      isDir: true,
      exclude: [
        ".vitepress",
        "_generated",
        "public",
        ...Object.keys(TRANSLATED_LOCALES),
      ],
    },

    // Tool definitions (all .def.ts files in src/tools)
    { src: "src/tools", isDir: true, filter: /\.def\.ts$/ },

    // Skills
    { src: "src/skills", isDir: true, filter: /(?<!\.test)\.ts$/ },

    // Peggy grammars (parser definitions)
    { src: "src", isDir: true, filter: /\.peggy$/ },

    // E2E test documentation
    { src: "e2e/mcp/README.md" },
    { src: "e2e/webui/README.md" },
    { src: "e2e/docs/README.md" },
    { src: "e2e/live-sets/specs/e2e-test-set-spec.md" },

    // Eval scenarios
    { src: "evals/scenarios/defs", isDir: true, flatName: "evals--scenarios" },
  ];
}

/**
 * Creates configuration object for knowledge base generation
 * @param projectRoot - Root directory of the project
 * @returns Configuration object with paths, constants, items, and utilities
 */
export function createKnowledgeBaseConfig(projectRoot: string): KbConfig {
  const outputDir = path.join(projectRoot, "knowledge-base");
  const FLAT_SEP = "--";
  const codeExts = [".js", ".mjs", ".ts", ".jsx", ".tsx"];

  const ignorePatterns = [
    /^\.DS_Store$/,
    /\.bak$/,
    /\.svg$/,
    /\.png$/,
    /\.gif$/,
    /\.jpg$/,
    /\.af$/,
    /\.afdesign$/,
    /^BingSiteAuth\.xml$/,
    /^CNAME$/,
  ];

  const items = createItemsArray();

  /**
   * Converts filesystem path separators to flat separator for file naming
   * @param pathStr - The path string to flatten
   * @returns Flattened path string
   */
  function flattenPath(pathStr: string): string {
    return pathStr.replaceAll(/[/\\]/g, FLAT_SEP);
  }

  return {
    projectRoot,
    outputDir,
    FLAT_SEP,
    codeExts,
    ignorePatterns,
    items,
    flattenPath,
  };
}
