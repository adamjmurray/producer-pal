// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { describe, expect, it } from "vitest";
import { KEEP_LAST_VARNAME } from "../analyzer-device.ts";
import {
  DEVICE_ID,
  type Rig,
  loadAnalyzer,
} from "./helpers/analyzer-rig-test-helpers.ts";
import { code } from "./helpers/analyzer-script-test-helpers.ts";

describe("analyzer.js Keep Last", () => {
  // The device is 42; 50 is a native device, 60 and 61 other analyzers.
  const MINE = DEVICE_ID;

  function loaded(ids: string[]): Rig {
    const rig = loadAnalyzer({}, "live_set tracks 0", ids);

    rig.otherAnalyzer("60");
    rig.otherAnalyzer("61");

    return rig;
  }

  it("tells Producer Pal its setting, on by default", () => {
    const rig = loadAnalyzer();
    const ask = (): unknown =>
      rig.ask({ deviceId: DEVICE_ID, op: "listener_info" });

    expect(ask()).toStrictEqual({
      success: true,
      listener: true,
      keepLast: true,
    });
    rig.keepLast(false);
    expect(ask()).toStrictEqual({
      success: true,
      listener: true,
      keepLast: false,
    });
  });

  it("reads the toggle by the varname the built device gives it", () => {
    expect(code).toContain(`"${KEEP_LAST_VARNAME}"`);
  });

  it("only sets a baseline on the first report, even with a device after it", () => {
    const rig = loaded([MINE, "50"]);

    rig.flush();

    expect(rig.moves).toStrictEqual([]);
  });

  it("moves itself to the end, deferred, when a device is added after it", () => {
    const rig = loaded([MINE]);

    rig.devices([MINE, "50"]);

    // Live refuses a change made inside the observer's callback.
    expect(rig.moves).toStrictEqual([]);

    rig.flush();

    expect(rig.moves).toStrictEqual([[`id ${MINE}`, "id 7", "2"]]);
    expect(rig.chain()).toStrictEqual(["50", MINE]);
  });

  it("does not move again after the move, or when the count falls", () => {
    const rig = loaded([MINE]);

    rig.devices([MINE, "50", "51"]);
    rig.flush();
    rig.devices(["50", MINE]);
    rig.flush();

    expect(rig.moves).toHaveLength(1);
  });

  it("stays when the count has not risen, as after undoing its own move", () => {
    // Undo reloads the device: its first report is a baseline, so it does
    // not move again and undo gets past it.
    const rig = loaded(["50", MINE]);

    rig.devices([MINE, "50"]);
    rig.flush();

    expect(rig.moves).toStrictEqual([]);
  });

  it("stays when it is already last", () => {
    const rig = loaded([MINE]);

    rig.devices(["50", MINE]);
    rig.flush();

    expect(rig.moves).toStrictEqual([]);
  });

  it("ignores other analyzers after it", () => {
    const rig = loaded([MINE]);

    rig.devices([MINE, "60", "61"]);
    rig.flush();

    expect(rig.moves).toStrictEqual([]);

    rig.devices([MINE, "60", "61", "50"]);
    rig.flush();

    expect(rig.moves).toHaveLength(1);
  });

  it("tells another analyzer by id, not by name", () => {
    // A renamed analyzer is still in the shared list, and a device nobody
    // registered is not, whatever its name.
    const rig = loaded([MINE]);

    rig.devices([MINE, "60"]);
    rig.flush();
    expect(rig.moves).toStrictEqual([]);

    rig.devices([MINE, "60", "99"]);
    rig.flush();
    expect(rig.moves).toHaveLength(1);
  });

  it("forgets an analyzer that is gone, or an id that is now another kind of device", () => {
    const rig = loaded([MINE]);

    rig.otherAnalyzer("62");
    rig.devices([MINE, "62"]);
    rig.flush();

    expect(rig.moves).toStrictEqual([]);

    // 62 is no longer there; a new device has taken its place after us.
    rig.gone("62");
    rig.devices([MINE, "62", "63"]);
    rig.flush();

    expect(rig.moves).toHaveLength(1);
  });

  it("does nothing with Keep Last off", () => {
    const rig = loaded([MINE]);

    rig.keepLast(false);
    rig.devices([MINE, "50"]);
    rig.flush();

    expect(rig.moves).toStrictEqual([]);
  });

  it("reads the setting again when the task runs", () => {
    const rig = loaded([MINE]);

    rig.devices([MINE, "50"]);
    rig.keepLast(false);
    rig.flush();

    expect(rig.moves).toStrictEqual([]);
  });

  it("watches the chain it moved to, with a fresh baseline", () => {
    const rig = loaded([MINE]);

    // create-device moves it from a temp track onto its target.
    rig.leaveFor("live_set tracks 3");
    rig.devices(["50", MINE]);
    rig.flush();

    // The first report of the new chain only sets the count.
    expect(rig.moves).toStrictEqual([]);

    rig.devices(["50", MINE, "51"]);
    rig.flush();

    expect(rig.moves).toStrictEqual([[`id ${MINE}`, "id 8", "3"]]);
  });

  it("ignores a report from the chain it left", () => {
    const rig = loaded([MINE]);

    rig.leaveFor("live_set tracks 3");
    rig.devices(["50", MINE]);
    // A report from the chain it left, which Max may still send.
    rig.devices([MINE, "52", "53"], "live_set tracks 0");
    rig.flush();

    expect(rig.moves).toStrictEqual([]);
  });

  describe("following its chain when the old one stays quiet", () => {
    // create-device deletes the temp track, so the chain the device left may
    // never report again.
    it("watches the new chain once Producer Pal asks", () => {
      const rig = loaded([MINE]);

      rig.move("live_set tracks 3", -1);
      rig.devices([MINE], "live_set tracks 3");
      rig.ask({ deviceId: DEVICE_ID, op: "listener_info" });

      // The count was set as the watch started, so this add counts.
      rig.devices([MINE, "50"]);
      rig.flush();

      expect(rig.moves).toStrictEqual([[`id ${MINE}`, "id 8", "2"]]);
    });

    it("watches the new chain at the next bar line", () => {
      const rig = loaded([MINE]);

      rig.playing(true);
      rig.move("live_set tracks 3", -1);
      rig.devices([MINE], "live_set tracks 3");
      rig.at(4);
      rig.devices([MINE, "50"]);
      rig.flush();

      expect(rig.moves).toHaveLength(1);
    });

    it("keeps its count when tracks shift under the same chain", () => {
      const rig = loaded([MINE]);

      rig.shift("live_set tracks 2");
      rig.devices([MINE, "50"]);
      rig.flush();

      expect(rig.moves).toStrictEqual([[`id ${MINE}`, "id 7", "2"]]);
    });
  });

  describe("starting and leaving", () => {
    it("neither answers nor starts on a request before its bang", () => {
      const rig = loadAnalyzer({}, "live_set tracks 0", [DEVICE_ID], false);

      expect(rig.ask({ deviceId: DEVICE_ID, op: "listener_info" })).toBeNull();
      expect(rig.ask({ deviceId: DEVICE_ID, op: "listener_read" })).toBeNull();
      expect(rig.built()).toBe(0);

      rig.start();

      expect(
        rig.ask({ deviceId: DEVICE_ID, op: "listener_info" }),
      ).toStrictEqual({ success: true, listener: true, keepLast: true });
    });

    it("leaves the shared list when it is freed", () => {
      const rig = loaded([MINE]);

      expect(rig.analyzers()).toStrictEqual([MINE, "60", "61"]);

      rig.free();

      expect(rig.analyzers()).toStrictEqual(["60", "61"]);
    });
  });
});
