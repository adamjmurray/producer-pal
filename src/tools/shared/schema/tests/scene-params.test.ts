// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { describe, expect, it } from "vitest";
import { getParamModes } from "#src/tools/shared/tool-framework/modal-config.ts";
import { sceneNameColorParams } from "../scene-params.ts";

describe("sceneNameColorParams", () => {
  it("describes name and color, with a short form for small models", () => {
    const { name, color } = sceneNameColorParams();

    expect(name!.description).toBe("name, or comma-separated one per scene");
    expect(getParamModes(name!)?.smallModel).toBe("scene name");
    expect(color!.description).toBe(
      "#RRGGBB, or comma-separated one per scene",
    );
    expect(getParamModes(color!)?.smallModel).toBe("#RRGGBB");
  });

  it("takes both as optional text", () => {
    const { name, color } = sceneNameColorParams();

    expect(name!.parse(undefined)).toBeUndefined();
    expect(color!.parse("#FF0000,#00FF00")).toBe("#FF0000,#00FF00");
  });
});
