// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

// How a generated device sets its dials: through the remote script, else the
// Live API.

import { beforeEach, describe, expect, it } from "vitest";
import { bakedRig, type BakedRig } from "./baked-rig.ts";

const PORTS = [3349, 3351, 3352, 3353, 3354, 3355, 3356, 3357, 3358];
const CHANGES = [
  { param: 1, value: 0.8, was: 0.2 },
  { param: 2, value: 0.5, was: 0.1 },
];

describe("wrapper setting dials", () => {
  let b: BakedRig;

  const setDials = (): void => {
    b.rig.run(`setDials(${JSON.stringify(CHANGES)})`);
  };

  const remotePort = (): unknown => b.rig.run("remotePort");
  const lastLog = (): string | undefined => b.log().at(-1);

  // Every port refuses in turn.
  const refuseAll = (status = 409): void => {
    for (let i = 0; i < PORTS.length; i++) {
      b.requests[i]?.answer(status, "no device");
    }
  };

  beforeEach(() => {
    b = bakedRig();
  });

  describe("through the remote script", () => {
    it("posts the changes, with what the dials hold, to the first port", () => {
      setDials();

      expect(b.requests).toHaveLength(1);
      expect(b.requests[0]?.method).toBe("POST");
      expect(b.requests[0]?.url).toBe(
        "http://127.0.0.1:3349/generated-device/set-params",
      );
      expect(b.requests[0]?.body).toStrictEqual({
        device_path: "live_set tracks 0 devices 1",
        values: [
          [1, 0.8],
          [2, 0.5],
        ],
        expect: [
          [1, 0.2],
          [2, 0.1],
        ],
        skip_automated: true,
      });
      expect(b.live.calls).toHaveLength(0);
    });

    it("sends only the first eight dials' values to check against", () => {
      const many = Array.from({ length: 10 }, (_, i) => ({
        param: i + 1,
        value: 0.5,
        was: 0.25,
      }));

      b.rig.run(`setDials(${JSON.stringify(many)})`);

      expect(b.requests[0]?.body.values).toHaveLength(10);
      expect(b.requests[0]?.body.expect).toHaveLength(8);
    });

    it("keeps the port that answered, and tries it first next time", () => {
      setDials();
      b.requests[0]?.answer(200, '{"set":2,"skipped":0}');

      expect(remotePort()).toBe(3349);
      expect(lastLog()).toMatch(
        /set 2 via remote script :3349 in 0 ms, 0 automated$/,
      );

      b.requests[0]?.progress();
      setDials();
      expect(b.requests.map((r) => r.port)).toStrictEqual([3349, 3349]);
    });

    it("reports how many dials the script left alone as automated", () => {
      setDials();
      b.requests[0]?.answer(200, '{"set":1,"skipped":1}');

      expect(lastLog()).toMatch(
        /set 1 via remote script :3349 .*, 1 automated$/,
      );
    });

    it("tries the next port when one refuses", () => {
      setDials();
      b.requests[0]?.answer(409, "x".repeat(200));

      expect(b.requests.map((r) => r.port)).toStrictEqual([3349, 3351]);
      // The answer is logged cut to 80 characters.
      expect(b.log().find((l) => l.includes(":3349 answered 409"))).toMatch(
        /409 x{80}$/,
      );

      b.requests[1]?.answer(200, '{"set":2,"skipped":0}');

      expect(remotePort()).toBe(3351);
    });

    it("tries the next port when a request fails outright", () => {
      setDials();
      b.requests[0]?.answer(0);

      expect(b.requests.map((r) => r.port)).toStrictEqual([3349, 3351]);
    });

    it("waits for the last state of a request", () => {
      setDials();
      b.requests[0]?.progress();

      expect(b.requests).toHaveLength(1);
      expect(remotePort()).toBeNull();
    });

    it("tries the port it knew first, then the rest in order", () => {
      b.rig.run("remotePort = 3353");
      setDials();
      b.requests[0]?.answer(500);
      b.requests[1]?.answer(500);
      b.requests[2]?.answer(500);

      expect(b.requests.map((r) => r.port)).toStrictEqual([
        3353, 3349, 3351, 3352,
      ]);
    });
  });

  describe("when no script answers", () => {
    it("sets the dials through the Live API after the last port refuses", () => {
      setDials();
      refuseAll();

      // The scan went through every port, once each.
      expect(b.requests.map((r) => r.port)).toStrictEqual(PORTS);
      expect(remotePort()).toBeNull();
      expect(lastLog()).toMatch(
        /set 2 via Live API \(no remote script answered\)$/,
      );
      expect(b.live.sets).toStrictEqual([
        [1, 0.8],
        [2, 0.5],
      ]);
    });

    it("uses the Live API for 30 s, then scans again", () => {
      setDials();
      refuseAll();
      b.live.sets.length = 0;
      b.advance(29999);
      setDials();

      expect(b.requests).toHaveLength(PORTS.length);
      expect(b.live.sets).toHaveLength(2);
      expect(lastLog()).toMatch(/set 2 via Live API \(no remote script\)$/);

      b.advance(1);
      setDials();

      expect(b.requests).toHaveLength(PORTS.length + 1);
      expect(b.requests.at(-1)?.port).toBe(3349);
    });

    it("scans again at once when a script answered before", () => {
      b.rig.run("remotePort = 3351; remoteMissingAt = Date.now()");
      setDials();

      expect(b.requests.map((r) => r.port)).toStrictEqual([3351]);
    });

    it("gives up on a request with no answer after 1 s, with no further scan", () => {
      setDials();

      // The 1 s timer is the last Task made.
      const giveUp = b.rig.tasks.at(-1);

      expect(giveUp?.scheduledWith).toBe(1000);
      giveUp?.fn?.();

      expect(b.requests).toHaveLength(1);
      expect(lastLog()).toMatch(
        /set 2 via Live API \(no remote script answered\)$/,
      );
      expect(
        b.log().some((l) => l.endsWith(":3349 no answer in 1000 ms")),
      ).toBe(true);
      expect(b.live.sets).toHaveLength(2);
    });

    it("ignores an answer that comes after it gave up", () => {
      setDials();
      b.rig.tasks.at(-1)?.fn?.();
      b.requests[0]?.answer(200, '{"set":2,"skipped":0}');

      expect(remotePort()).toBeNull();
      expect(b.live.sets).toHaveLength(2);
    });

    it("cancels the timer once a request is answered", () => {
      setDials();
      b.requests[0]?.answer(200, '{"set":2,"skipped":0}');

      const giveUp = b.rig.tasks.at(-1);

      expect(giveUp?.scheduledWith).toBeNull();
      // Even if it fired anyway, it does nothing.
      giveUp?.fn?.();
      expect(b.live.sets).toHaveLength(0);
    });
  });

  describe("through the Live API", () => {
    const viaApi = (): void => {
      b.rig.run(`setDialsByApi(${JSON.stringify(CHANGES)})`);
    };

    it("sets the dials in one undo step", () => {
      viaApi();

      expect(b.live.calls).toStrictEqual([
        "live_set begin_undo_step",
        "live_set end_undo_step",
      ]);
      expect(b.live.sets).toStrictEqual([
        [1, 0.8],
        [2, 0.5],
      ]);
    });

    it("leaves an automated dial alone", () => {
      b.live.automation[1] = 1;
      viaApi();

      expect(b.live.sets).toStrictEqual([[2, 0.5]]);
    });

    it("ends the undo step when a set fails", () => {
      b.live.failSet = true;

      expect(viaApi).toThrow("set failed");
      expect(b.live.calls.at(-1)).toBe("live_set end_undo_step");
    });
  });
});
