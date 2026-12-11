// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { beforeEach, describe, expect, it } from "vitest";
import {
  clearMockRegistry,
  registerMockObject,
} from "#src/test/mocks/mock-registry.ts";
import { LiveAPI } from "#src/test/mocks/mock-live-api.ts";
import "../../live-api-extensions.ts";

/**
 * Read a property of a clip that Max reports as given.
 * @param property - The property to read
 * @param value - What Max reports for it
 * @returns What getProperty answers
 */
function readAs(property: string, value: string): unknown {
  registerMockObject("clip-1", {
    path: "live_set tracks 0 clip_slots 0 clip",
    properties: { [property]: value },
  });

  return LiveAPI.from("id clip-1").getProperty(property);
}

describe("LiveAPI extensions - file_path", () => {
  beforeEach(() => {
    clearMockRegistry();
  });

  it.each([
    ["nas:/Samples/kick.wav", String.raw`\\nas\Samples\kick.wav`],
    ["my-nas.local:/a b/c/d.aif", String.raw`\\my-nas.local\a b\c\d.aif`],
    ["192.168.1.5:/Audio/x.wav", String.raw`\\192.168.1.5\Audio\x.wav`],
  ])("reads the share %s back as a path Live accepts", (read, expected) => {
    expect(readAs("file_path", read)).toBe(expected);
  });

  it.each([
    ["a drive", "C:/Samples/kick.wav"],
    ["a macOS path", "/Users/me/kick.wav"],
    ["a macOS path with a colon", "/Users/me/a:/kick.wav"],
    ["a macOS path with a colon after a longer name", "/Users/me/odd:/a.wav"],
    ["a share followed by a line break", "nas:/Samples/a.wav\nkick.wav"],
    ["an empty string", ""],
  ])("leaves %s alone", (_label, path) => {
    expect(readAs("file_path", path)).toBe(path);
  });

  it("leaves other properties that look like a share alone", () => {
    expect(readAs("name", "nas:/Samples/kick.wav")).toBe(
      "nas:/Samples/kick.wav",
    );
  });
});
