// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

// `copyParamsFrom` on a hosted plug-in lands before the call's `params` are
// sent to the wrapper, so a param the call names wins over the copy.

import { beforeEach, describe, expect, it, vi } from "vitest";
import { installCapturingTask } from "#src/live-api-adapter/protocols/tests/v8-protocol-test-helpers.ts";
import { clearMockRegistry } from "#src/test/mocks/mock-registry.ts";
import {
  infoReply,
  installWrapper,
} from "#src/tools/device/tests/helpers/plugin-host-wrapper-fixtures.ts";
import {
  registerCopyDevice,
  valuesOf,
} from "../../helpers/params/tests/copy-params-test-helpers.ts";
import {
  COPIED,
  COPIED_BUT_MIX,
  COPIED_BUT_MIX_ENTRY,
  MIX_90,
  MIX_NAMED,
  WRAPPER,
  registerTarget,
  serum,
  update,
} from "./helpers/update-device-hosted-copy-test-helpers.ts";

describe("updateDevice hosted plug-in, copyParamsFrom with params", () => {
  beforeEach(() => {
    clearMockRegistry();
    registerCopyDevice("101", WRAPPER);
  });

  it("copies before the params go to the wrapper, so the named param wins", async () => {
    const target = registerTarget();
    let atWrite: unknown[] = [];

    installWrapper(
      serum({ "102": target }, () => (atWrite = valuesOf(target))),
    );

    const result = await update({
      id: "102",
      copyParamsFrom: "101",
      params: MIX_90,
    });

    expect(atWrite, "the copy was in when the wrapper heard it").toStrictEqual(
      COPIED_BUT_MIX,
    );
    expect(valuesOf(target), "Mix keeps the call's value").toStrictEqual(
      MIX_NAMED,
    );
    expect(result).toStrictEqual({
      id: "102",
      path: "t0/d1",
      params: [{ id: "h10", name: "Mix" }],
      copied: COPIED_BUT_MIX_ENTRY,
    });
  });

  it("copies each target before its own params, with no state kept between them", async () => {
    const first = registerTarget("102", 1);
    const second = registerTarget("103", 2);
    const atWrite: Record<string, unknown[]> = {};

    installWrapper(
      serum({ "102": first, "103": second }, (id) => {
        atWrite[id] = valuesOf(id === "102" ? first : second);
      }),
    );

    const result = await update({
      id: "102,103",
      copyParamsFrom: "101",
      params: MIX_90,
    });

    expect(atWrite).toStrictEqual({
      "102": COPIED_BUT_MIX,
      "103": COPIED_BUT_MIX,
    });
    expect(valuesOf(first)).toStrictEqual(MIX_NAMED);
    expect(valuesOf(second)).toStrictEqual(MIX_NAMED);
    expect(result).toStrictEqual([
      {
        id: "102",
        path: "t0/d1",
        params: [{ id: "h10", name: "Mix" }],
        copied: COPIED_BUT_MIX_ENTRY,
      },
      {
        id: "103",
        path: "t0/d2",
        params: [{ id: "h10", name: "Mix" }],
        copied: COPIED_BUT_MIX_ENTRY,
      },
    ]);
  });

  it("copies in the usual place when nothing is sent to the wrapper", async () => {
    const target = registerTarget();

    installWrapper(serum({ "102": target }));

    // An id that isn't a hosted param's is skipped, so nothing is sent.
    const result = await update({
      id: "102",
      copyParamsFrom: "101",
      params: [{ id: "not-hosted", value: "1" }],
    });

    expect(result).toStrictEqual({
      id: "102",
      path: "t0/d1",
      copied: { params: 3 },
      params: [
        {
          id: "not-hosted",
          ok: false,
          detail: expect.stringContaining("not a hosted plug-in's param id"),
        },
      ],
    });
    expect(valuesOf(target)).toStrictEqual(COPIED);
  });

  it("says the copy landed when the write throws after it", async () => {
    const target = registerTarget();

    installWrapper({
      ...serum({ "102": target }),
      write: () => {
        throw new Error("bus gone");
      },
    });

    const result = await update({
      id: "102",
      copyParamsFrom: "101",
      params: MIX_90,
    });

    expect(valuesOf(target)).toStrictEqual(COPIED_BUT_MIX);
    expect(result).toStrictEqual({
      id: "102",
      path: "t0/d1",
      detail: "bus gone; already changed: copyParamsFrom",
    });
  });

  it("reports the copy and a write that may have changed when the wrapper never answers", async () => {
    const target = registerTarget();
    const callbacks: Array<() => void> = [];
    const restore = installCapturingTask(callbacks);

    // Answers everything but the write.
    installWrapper({ ...serum({}), write: undefined });

    try {
      const pending = update({
        id: "102",
        copyParamsFrom: "101",
        params: MIX_90,
      });

      await vi.waitFor(() => expect(callbacks.length).toBeGreaterThan(0));
      callbacks.at(-1)?.();

      expect(await pending).toStrictEqual({
        id: "102",
        path: "t0/d1",
        copied: COPIED_BUT_MIX_ENTRY,
        params: [
          {
            name: "Mix",
            ok: false,
            detail:
              "may have changed: the hosted plug-in didn't answer; read the device to check",
          },
        ],
      });
    } finally {
      restore();
    }

    expect(valuesOf(target)).toStrictEqual(COPIED_BUT_MIX);
  });

  it("refuses the params as out of time when the copy used up the time", async () => {
    const target = registerTarget();
    const heard = installWrapper(serum({ "102": target }));
    let now = 1_000_000;
    const clock = vi.spyOn(Date, "now").mockImplementation(() => now);

    // Writing a copied value takes 5 s.
    target.params[2]!.set.mockImplementation((property: string, value) => {
      target.params[2]!.properties[property] = value;
      now += 5000;
    });

    try {
      const result = await update(
        { id: "102", copyParamsFrom: "101", params: MIX_90 },
        { deadline: now + 1000 },
      );

      expect(result).toStrictEqual({
        id: "102",
        path: "t0/d1",
        copied: COPIED_BUT_MIX_ENTRY,
        params: [
          {
            name: "Mix",
            ok: false,
            detail:
              "not set: the request ran out of time; re-run for this target",
          },
        ],
      });
      expect(heard.filter((request) => request.op === "write")).toStrictEqual(
        [],
      );
    } finally {
      clock.mockRestore();
    }
  });

  it("reports a refused copy and still writes the params", async () => {
    const target = registerTarget();

    installWrapper({
      ...serum({ "102": target }),
      // Hosts different plug-ins, so the copy is refused.
      info: (request) =>
        infoReply(request.deviceId === "101" ? "Diva" : "Serum 2"),
    });

    const result = await update({
      id: "102",
      copyParamsFrom: "101",
      params: MIX_90,
    });

    expect(result).toStrictEqual({
      id: "102",
      path: "t0/d1",
      detail: "not copied: the source hosts Diva, not Serum 2",
      params: [{ id: "h10", name: "Mix" }],
    });
  });
});
