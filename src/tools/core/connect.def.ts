// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { z } from "zod";
import { defineTool } from "#src/tools/shared/tool-framework/define-tool.ts";
import { unlistedParam } from "#src/tools/shared/tool-framework/hidden-param.ts";
import { param } from "#src/tools/shared/tool-framework/modal-config.ts";

export const toolDefConnect = defineTool("ppal-connect", {
  title: "Connect",
  description:
    "Connect to Ableton Live and load the Producer Pal Skills (notation and how to use the other tools). Call first in every chat, before any other ppal-* tool.",
  annotations: {
    readOnlyHint: true,
    destructiveHint: false,
  },
  _meta: {
    // Claude Code swaps a result over its size limit for a file path the
    // model never reads, so the Skills would never reach it. This raises the
    // limit for this tool.
    "anthropic/maxResultSizeChars": 500_000,
  },
  inputSchema: {
    // Small-model mode doesn't manage versions, and a small model that picks
    // this for its first connect never gets the Skills.
    versionCheck: param(z.boolean().optional(), {
      default:
        "only re-check versions after an install, update, or Live restart in a chat that already connected. Never for the first connect in a chat",
      smallModel: null,
    }),
    // Only a result served in parts asks for this: see paged-connect.ts.
    page: unlistedParam(z.coerce.number().int().min(1).optional()),
  },
});
