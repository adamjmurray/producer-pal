// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

// Where the pipeline finds the track of an entry, for the note a write on a
// frozen track gets. The tools' own cases are in
// src/tools/shared/tests/write-conformance/frozen-track-notes.test.ts.

import { beforeEach, describe, expect, it, vi, type Mock } from "vitest";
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

/**
 * Run a toy tool whose write lands two params, and note what it is asked.
 * @param ending - How the write ends
 * @returns What the call answered, and the tool's `unheardWhenFrozen` hook
 */
function landing(ending: "done" | "fails" | "gone"): {
  answer: unknown;
  unheardWhenFrozen: Mock<() => boolean>;
} {
  const unheardWhenFrozen = vi.fn(() => true);

  const answer = runWrite(
    {
      tool: "toy",
      words: { rerun: "toy" },
      parse: () => null,
      targets: () =>
        namedTargets({ id: "1" }).map((named) => ({ named, data: undefined })),
      check: () => null,
      loneSkipThrows: () => false,
      write: (_target, step) => {
        if (ending === "gone") {
          throw new Error("gone");
        }

        step.landed("name", { path: "t2/d0" });
        step.landed("params");

        if (ending === "fails") {
          throw new Error("Live stopped");
        }

        return { path: "t2/d0" };
      },
      unheardWhenFrozen,
    },
    {},
  );

  return { answer, unheardWhenFrozen };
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

  it.each(["done", "fails"] as const)(
    "asks the tool with what landed, when the write %s",
    (ending) => {
      const { answer, unheardWhenFrozen } = landing(ending);

      expect(unheardWhenFrozen).toHaveBeenCalledExactlyOnceWith(
        expect.anything(),
        null,
        answer,
        ["name", "params"],
      );
    },
  );

  it("doesn't ask the tool when nothing landed", () => {
    expect(landing("gone").unheardWhenFrozen).not.toHaveBeenCalled();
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
