// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  OLD_DEVICE_FILES,
  PLUGIN_HOST_WRAPPERS,
} from "#src/portal/setup/plugin-host/plugin-host-wrappers.ts";
import { installStatusLines } from "./install-status-report.ts";

const NO_WRAPPERS = {};

let root: string;
let library: string;
let release: string;

function write(path: string, contents: string): void {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, contents);
}

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "install-status-"));
  library = join(root, "User Library");
  release = join(root, "release/Producer_Pal.amxd");
  mkdirSync(library);
});

afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});

describe("installStatusLines", () => {
  it("reports an empty library", () => {
    const text = installStatusLines(library, release, NO_WRAPPERS).join("\n");

    expect(text).toContain("Device: not installed");
    expect(text).toContain("Remote script: not installed");
    expect(text).toContain("PPal Plug-in Effect: not installed");
    expect(text).toContain("PPal Plug-in Instrument: not installed");
    expect(text).not.toContain("leftovers");
  });

  it("reports each wrapper as current or differing from the repo's", () => {
    const [effect, instrument] = PLUGIN_HOST_WRAPPERS;
    const source = {
      [effect.fileName]: Buffer.from("repo effect").toString("base64"),
      [instrument.fileName]: Buffer.from("repo instrument").toString("base64"),
    };

    write(join(library, ...effect.folder, effect.fileName), "repo effect");
    write(
      join(library, ...instrument.folder, instrument.fileName),
      "an older instrument",
    );

    const text = installStatusLines(library, release, source).join("\n");

    expect(text).toContain(
      "PPal Plug-in Effect: installed, identical to the repo's",
    );
    expect(text).toContain(
      "PPal Plug-in Instrument: installed, differs from the repo's",
    );
  });

  it("says what replaced a device file under its old name", () => {
    const [old] = OLD_DEVICE_FILES;
    const path = join(library, ...old.folder, old.fileName);

    expect(
      installStatusLines(library, release, NO_WRAPPERS).join("\n"),
    ).not.toContain("PPal Listener");

    write(path, "2.7.0");

    const lines = installStatusLines(library, release, NO_WRAPPERS);

    expect(lines).toContain(
      `PPal Listener.amxd: old file, replaced by PPal Analyzer; safe to delete once no Live Set uses it (${path})`,
    );
    expect(lines.join("\n")).toContain("PPal Analyzer: not installed");
  });

  it("reports versions, build commit, other copies and leftovers", () => {
    write(release, 'const VERSION = "2.0.0"');
    write(
      join(library, "Presets/MIDI Effects/Max MIDI Effect/Producer_Pal.amxd"),
      'const VERSION = "1.0.0"',
    );
    write(join(library, "Presets/Mine/Producer_Pal 2.amxd"), "x");
    write(
      join(library, "Remote Scripts/Producer_Pal/BUILD_COMMIT"),
      "abc123\n",
    );
    write(
      join(
        library,
        "Remote Scripts/Producer_Pal.tmp-11111111-2222-3333-4444-555555555555/x",
      ),
      "x",
    );

    const text = installStatusLines(library, release, NO_WRAPPERS).join("\n");

    expect(text).toContain("version 1.0.0, older than the release build");
    expect(text).toContain("Other Producer_Pal .amxd copies (1)");
    expect(text).toContain("(build abc123)");
    expect(text).toContain("leftovers (1)");
  });

  it("says when there is no release build to compare", () => {
    write(
      join(library, "Presets/MIDI Effects/Max MIDI Effect/Producer_Pal.amxd"),
      "x",
    );

    expect(
      installStatusLines(library, release, NO_WRAPPERS).join("\n"),
    ).toContain("version unknown, no release build to compare");
  });
});
