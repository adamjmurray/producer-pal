// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

// Where the pipeline finds the track of an entry, for the note a write on a
// frozen track gets. The tools' own cases are in
// src/tools/shared/tests/write-conformance/frozen-track-notes.test.ts.

import { beforeEach, describe, expect, it, vi } from "vitest";
import { livePath } from "#src/shared/live-api-path-builders.ts";
import {
  type RegisteredMockObject,
  registerMockObject,
} from "#src/test/mocks/mock-registry.ts";
import { namedTargets } from "#src/tools/shared/validation/lists/named-targets.ts";
import { runWrite } from "../../write-pipeline.ts";

const NOTE = "track t2 is frozen: not heard until the user unfreezes it";

let track: RegisteredMockObject;

/**
 * Run a toy tool whose one target answers with the entry given.
 * @param entry - The entry
 * @returns What the call answered
 */
function answering(entry: object): unknown {
  return runWrite(
    {
      tool: "toy",
      words: { rerun: "toy" },
      parse: () => null,
      targets: () =>
        namedTargets({ id: "1" }).map((named) => ({ named, data: undefined })),
      check: () => null,
      write: () => ({ ...entry }),
      unheardWhenFrozen: () => true,
    },
    {},
  );
}

beforeEach(() => {
  track = registerMockObject("t2", {
    path: livePath.track(2),
    properties: { is_frozen: 1 },
  });
  registerMockObject("dev", { path: livePath.track(2).device(0) });
});

describe("the note for a write on a frozen track", () => {
  it("joins what the entry already says", () => {
    expect(answering({ path: "t2/d0", detail: "macro hidden" })).toStrictEqual({
      path: "t2/d0",
      detail: `macro hidden; ${NOTE}`,
    });
  });

  it("finds the track by id when the entry has no path", () => {
    expect(answering({ id: "dev" })).toStrictEqual({ id: "dev", detail: NOTE });
  });

  it.each([
    { fails: false, gone: false },
    { fails: true, gone: false },
    { fails: false, gone: true },
  ])("asks the tool with what landed, for %o", ({ fails, gone }) => {
    const unheardWhenFrozen = vi.fn(() => true);

    const answer = runWrite(
      {
        tool: "toy",
        words: { rerun: "toy" },
        parse: () => null,
        targets: () =>
          namedTargets({ id: "1" }).map((named) => ({
            named,
            data: undefined,
          })),
        check: () => null,
        loneSkipThrows: () => false,
        write: (_target, step) => {
          if (gone) {
            throw new Error("gone");
          }

          step.landed("name", { path: "t2/d0" });
          step.landed("params");

          if (fails) {
            throw new Error("Live stopped");
          }

          return { path: "t2/d0" };
        },
        unheardWhenFrozen,
      },
      {},
    );

    if (gone) {
      expect(unheardWhenFrozen).not.toHaveBeenCalled();
    } else {
      expect(unheardWhenFrozen).toHaveBeenCalledExactlyOnceWith(
        expect.anything(),
        null,
        answer,
        ["name", "params"],
      );
    }
  });

  it.each([{ path: "rt0/d0" }, { path: "mt/d0" }, { wrote: true }])(
    "says nothing for %o, which is on no regular track",
    (entry) => {
      expect(answering(entry)).toStrictEqual(entry);
    },
  );

  it("leaves the entry as it was when the track can't be read", () => {
    track.get.mockImplementation(() => {
      throw new Error("Live refused the read");
    });

    expect(answering({ path: "t2/d0" })).toStrictEqual({ path: "t2/d0" });
  });
});
