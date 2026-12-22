// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

// What a generated device's state saves and restores note in its follow log,
// and when a restore check ends and pushes the dials.

import { beforeEach, describe, expect, it } from "vitest";
import { blobState, DEFAULTS, SAVED } from "../wrapper-test-helpers.ts";
import { bakedRig, type BakedRig } from "./baked-rig.ts";

describe("wrapper generated device state", () => {
  let b: BakedRig;

  const lastLog = (): string | undefined => b.log().at(-1);

  beforeEach(() => {
    b = bakedRig();
    b.rig.run(
      "lastSaved = null; restoredAt = 0; savedAt = 0; slotWriteAt = 0;",
    );
    b.rig.stored.state = b.rig.mirror.state;
    b.rig.run("lastSaved = storedState();");
  });

  describe("saving", () => {
    it("notes a save", () => {
      b.rig.mirror.state = blobState("EDITED");
      b.rig.run('saveState("edit")');

      expect(b.rig.writes).toHaveLength(1);
      expect(lastLog()).toMatch(/state saved \(edit\)$/);
    });

    it("notes a change the slots made, which it takes without a write", () => {
      b.rig.mirror.state = blobState("EDITED");
      b.rig.run('slotWriteAt = Date.now() + 1; saveState("poll")');

      expect(b.rig.writes).toHaveLength(0);
      expect(lastLog()).toMatch(/state adopted \(poll\)$/);
    });

    it("notes a change made while a restore settles", () => {
      b.rig.mirror.state = blobState("EDITED");
      b.rig.run('restoredAt = Date.now(); saveState("edit")');

      expect(lastLog()).toMatch(/state adopted \(edit settling\)$/);
    });

    it("notes a change that is the state Live already stores", () => {
      b.rig.mirror.state = blobState("EDITED");
      b.rig.run("restoreFailed = true");
      b.rig.stored.state = blobState("SAVED");
      b.rig.run('saveState("poll")');

      expect(b.rig.writes).toHaveLength(0);
      expect(lastLog()).toMatch(/state matches stored \(poll\)$/);
    });
  });

  describe("restoring", () => {
    beforeEach(() => {
      b.rig.mirror.state = DEFAULTS;
      b.rig.stored.state = SAVED;
      b.rig.restores.take = false;
      b.rig.run("makeRestorer(); restoreStored()");
    });

    it("notes the restore", () => {
      expect(b.log().some((l) => l.endsWith("state restored"))).toBe(true);
    });

    it("pushes the dials when the check gives up on a restore", () => {
      b.rig.run(`
        restoreCheck.started = Date.now() - 100000;
        restoreCheck.samples = 99;
        restoreCheck.touched = true;
        checkRestore();
      `);

      expect(b.rig.run("restoreCheck")).toBeNull();
      expect(b.rig.run("bakedPushTask.scheduledWith")).toBe(0);
    });

    it("waits while the check goes on", () => {
      expect(b.rig.run("restoreCheck != null")).toBe(true);
      expect(b.rig.run("bakedPushTask.scheduledWith")).toBeNull();
    });
  });
});
