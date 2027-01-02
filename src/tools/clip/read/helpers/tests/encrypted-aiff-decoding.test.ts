// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { livePath } from "#src/shared/live-api-path-builders.ts";
import { type SampleAudioDecode } from "#src/shared/max/contracts/sample-audio-contract.ts";
import {
  type RegisteredMockObject,
  registerMockObject,
} from "#src/test/mocks/mock-registry.ts";
import {
  decodeEncryptedAiff,
  SAMPLE_DECODER,
} from "../encrypted-aiff-decoding.ts";
import {
  SAMPLE_DECODE_BUFFER,
  SAMPLE_DECODE_BUFFER_NAME,
} from "../sample-decode-buffer.ts";

const SOURCE = "/packs/Kick 1.aif";
const DECODE: SampleAudioDecode = {
  decoder: "live.drop",
  tempFile: "/tmp/a.wav",
  sampleType: "int24",
};
const DEVICE = join(
  import.meta.dirname,
  "../../../../../../max-for-live-device/Producer_Pal.amxd",
);

/**
 * The device's `live.drop` and `buffer~`, acting as they do in Live: the drop
 * loads the buffer as it is set, and each `set` that takes is one undo step.
 */
class FakePatch {
  /** Every message and undo, in order. */
  log: string[] = [];
  /** What `live.drop` holds after each undo step. */
  history: string[] = [""];
  bufferFrames = 1;
  /** Audio frames per file Live can find, or null for one it can't load. */
  readonly files = new Map<string, number | null>([[SOURCE, 1000]]);
  /** What `live.drop` answers when it holds nothing. */
  emptyValue: unknown = [""];
  /** The user's steps, under ours. */
  userSteps = 1;
  /** As on Windows: the drop keeps showing a file whose `set` was undone. */
  keepsValueAfterUndo = false;
  /** A message that throws. */
  broken?: string;
  /** Which reading of `live.drop`'s value throws, counting from 1. */
  brokenReading?: number;
  #readings = 0;
  #shown = "";

  get held(): string {
    return this.history.at(-1) as string;
  }

  getnamed(name: string): object | null {
    const target = new Map([
      [SAMPLE_DECODER, "drop"],
      [SAMPLE_DECODE_BUFFER, "buffer"],
    ]).get(name);

    return target == null
      ? null
      : {
          message: (word: string, value?: string | number) =>
            this.#message(target, word, value),
          getvalueof: () => this.#value(),
        };
  }

  undo(): void {
    this.log.push("undo");

    if (this.broken === "undo") {
      throw new Error("no undo");
    }

    if (this.history.length > 1) {
      this.#shown = this.history.pop() as string;
    } else {
      this.userSteps--;
    }
  }

  #value(): unknown {
    this.#readings++;

    if (this.#readings === this.brokenReading) {
      throw new Error("no value");
    }

    const value =
      this.keepsValueAfterUndo && this.held === "" ? this.#shown : this.held;

    return value === "" ? this.emptyValue : [value];
  }

  #message(target: string, name: string, value?: string | number): void {
    this.log.push(
      [target, name, value].filter((word) => word != null).join(" "),
    );

    if (name === this.broken) {
      throw new Error(`no ${name}`);
    }

    if (name === "sizeinsamps") {
      this.bufferFrames = value as number;
    } else if (name === "set" && this.files.has(value as string)) {
      this.history.push(value as string);
      // A load that fails leaves the audio as it was.
      this.bufferFrames = this.files.get(value as string) ?? this.bufferFrames;
    }
  }
}

describe("decodeEncryptedAiff", () => {
  const globals = globalThis as { patcher?: unknown };
  let patch: FakePatch;
  let liveSet: RegisteredMockObject;

  beforeEach(() => {
    patch = new FakePatch();
    globals.patcher = patch;
    liveSet = registerMockObject("live_set", {
      path: livePath.liveSet,
      methods: { undo: () => patch.undo() },
    });
    vi.stubGlobal(
      "Buffer",
      class {
        readonly name: string;

        constructor(name: string) {
          this.name = name;
        }

        framecount(): number {
          return this.name === SAMPLE_DECODE_BUFFER_NAME
            ? patch.bufferFrames
            : -1;
        }
      },
    );
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    delete globals.patcher;
  });

  /** How many times Live was told to undo. */
  function undos(): number {
    return patch.log.filter((entry) => entry === "undo").length;
  }

  it("writes the WAV, then undoes its own step", () => {
    expect(decodeEncryptedAiff(SOURCE, DECODE)).toBe(true);
    expect(patch.log).toStrictEqual([
      "buffer sizeinsamps 1",
      `drop set ${SOURCE}`,
      "buffer samptype int24",
      "buffer writewave /tmp/a.wav",
      "undo",
      "buffer sizeinsamps 1",
    ]);
    expect(patch.history).toStrictEqual([""]);
    expect(patch.userSteps).toBe(1);
  });

  it.each([
    { what: "another file", old: "/packs/old.aif" },
    { what: "the same file", old: SOURCE },
  ])("sets over $what left in the drop, in one step", ({ old }) => {
    patch.history = [old];

    expect(decodeEncryptedAiff(SOURCE, DECODE)).toBe(true);
    expect(patch.log).not.toContain("drop clear");
    expect(undos()).toBe(1);
    expect(patch.history).toStrictEqual([old]);
    expect(patch.userSteps).toBe(1);
  });

  // Seen in Live on Windows: every read after the first finds its own file.
  it("undoes one step each time when the drop keeps showing the file", () => {
    patch.keepsValueAfterUndo = true;

    expect(decodeEncryptedAiff(SOURCE, DECODE)).toBe(true);
    expect(decodeEncryptedAiff(SOURCE, DECODE)).toBe(true);
    expect(undos()).toBe(2);
    expect(patch.history).toStrictEqual([""]);
    expect(patch.userSteps).toBe(1);
  });

  it.each([
    { what: "an empty drop", old: "" },
    { what: "a drop holding a file", old: "/packs/old.aif" },
  ])("undoes nothing for a missing file, set in $what", ({ old }) => {
    patch.history = [old];

    expect(decodeEncryptedAiff("/packs/gone.aif", DECODE)).toBe(false);
    expect(patch.log).toStrictEqual([
      "buffer sizeinsamps 1",
      "drop set /packs/gone.aif",
      "buffer sizeinsamps 1",
    ]);
    expect(liveSet.call).not.toHaveBeenCalled();
  });

  it.each([null, undefined])(
    "takes a value of %s as empty, and undoes no edit of the user's",
    (emptyValue) => {
      patch.emptyValue = emptyValue;

      expect(decodeEncryptedAiff("/packs/gone.aif", DECODE)).toBe(false);
      expect(liveSet.call).not.toHaveBeenCalled();
    },
  );

  it("undoes a file the drop took but couldn't load", () => {
    patch.files.set(SOURCE, null);
    patch.bufferFrames = 500;

    expect(decodeEncryptedAiff(SOURCE, DECODE)).toBe(false);
    expect(patch.log).toStrictEqual([
      "buffer sizeinsamps 1",
      `drop set ${SOURCE}`,
      "undo",
      "buffer sizeinsamps 1",
    ]);
  });

  // No audio and the same value: it can't be told from a missing file.
  it("undoes nothing when the file it already showed loads no audio", () => {
    patch.history = [SOURCE];
    patch.files.set(SOURCE, null);

    expect(decodeEncryptedAiff(SOURCE, DECODE)).toBe(false);
    expect(liveSet.call).not.toHaveBeenCalled();
  });

  it("still undoes and frees the audio when a message throws", () => {
    patch.broken = "writewave";

    expect(decodeEncryptedAiff(SOURCE, DECODE)).toBe(false);
    expect(patch.log.slice(-2)).toStrictEqual(["undo", "buffer sizeinsamps 1"]);
    expect(patch.history).toStrictEqual([""]);
    expect(patch.bufferFrames).toBe(1);
  });

  it.each([
    { what: "set throws", broken: "set", frames: 1000, count: 0 },
    // Audio arrived, so the step is ours whatever the value was.
    {
      what: "the value can't be read",
      brokenReading: 1,
      frames: 1000,
      count: 1,
    },
    // No audio, and no value to compare.
    {
      what: "the first value is missing",
      brokenReading: 1,
      frames: null,
      count: 0,
    },
    {
      what: "the second value is missing",
      brokenReading: 2,
      frames: null,
      count: 0,
    },
  ])(
    "undoes $count step(s) when $what",
    ({ broken, brokenReading, frames, count }) => {
      patch.files.set(SOURCE, frames);
      patch.bufferFrames = 500;
      Object.assign(patch, { broken, brokenReading });

      decodeEncryptedAiff(SOURCE, DECODE);

      expect(undos()).toBe(count);
      expect(patch.log.at(-1)).toBe("buffer sizeinsamps 1");
      expect(patch.bufferFrames).toBe(1);
    },
  );

  it("undoes nothing when Live has nothing to undo", () => {
    liveSet.get.mockImplementation((property: string) =>
      property === "can_undo" ? [0] : [1],
    );

    expect(decodeEncryptedAiff(SOURCE, DECODE)).toBe(true);
    expect(liveSet.call).not.toHaveBeenCalled();
  });

  it("frees the audio even when the undo throws", () => {
    patch.broken = "undo";

    expect(decodeEncryptedAiff(SOURCE, DECODE)).toBe(false);
    expect(patch.log.slice(-2)).toStrictEqual(["undo", "buffer sizeinsamps 1"]);
    expect(patch.bufferFrames).toBe(1);
  });

  it.each([
    ["there is no patcher", undefined],
    ["the patcher can't look objects up", {}],
    ["the patch has neither object", { getnamed: () => null }],
    [
      "the patch has only the drop",
      {
        getnamed: (name: string) =>
          name === SAMPLE_DECODER ? patch.getnamed(name) : undefined,
      },
    ],
  ])("decodes nothing when %s", (_what, patcher) => {
    globals.patcher = patcher;

    expect(decodeEncryptedAiff(SOURCE, DECODE)).toBe(false);
    expect(patch.log).toStrictEqual([]);
  });
});

describe("the device's patch", () => {
  interface Box {
    id: string;
    varname?: string;
    maxclass: string;
    text?: string;
    parameter_enable?: number;
  }

  interface Cord {
    patchline: { source: [string, number]; destination: [string, number] };
  }

  // The file is a 32-byte header, then the patch as JSON.
  const json = readFileSync(DEVICE, "utf8").slice(32);
  const { patcher } = JSON.parse(json.slice(0, json.lastIndexOf("}") + 1)) as {
    patcher: { boxes: Array<{ box: Box }>; lines: Cord[] };
  };

  function boxNamed(name: string): Box | undefined {
    return patcher.boxes.find(({ box }) => box.varname === name)?.box;
  }

  /**
   * @param box - A box in the patch
   * @returns Every box feeding it, with the outlet used
   */
  function feeding(box?: Box): Array<{ box?: Box; outlet: number }> {
    return patcher.lines
      .filter(({ patchline }) => patchline.destination[0] === box?.id)
      .map(({ patchline: { source } }) => ({
        box: patcher.boxes.find((other) => other.box.id === source[0])?.box,
        outlet: source[1],
      }));
  }

  it("has a live.drop saved as a parameter, or it decrypts nothing", () => {
    expect(boxNamed(SAMPLE_DECODER)).toStrictEqual(
      expect.objectContaining({ maxclass: "live.drop", parameter_enable: 1 }),
    );
  });

  it("has the buffer~", () => {
    expect(boxNamed(SAMPLE_DECODE_BUFFER)?.text).toBe(
      `buffer~ ${SAMPLE_DECODE_BUFFER_NAME}`,
    );
  });

  // A `none` from live.drop must stop at `route none`: as a `replace` with no
  // file it could open a dialog that blocks Max.
  it("feeds the buffer~ from the live.drop alone, without its none", () => {
    const [replace, ...others] = feeding(boxNamed(SAMPLE_DECODE_BUFFER));
    const [route, ...otherNames] = feeding(replace?.box);
    const [drop, ...otherDrops] = feeding(route?.box);

    expect([...others, ...otherNames, ...otherDrops]).toStrictEqual([]);
    expect([replace?.box?.text, replace?.outlet]).toStrictEqual([
      "prepend replace",
      0,
    ]);
    // Outlet 1 passes on what isn't `none`.
    expect([route?.box?.text, route?.outlet]).toStrictEqual(["route none", 1]);
    expect([drop?.box?.varname, drop?.outlet]).toStrictEqual([
      SAMPLE_DECODER,
      0,
    ]);
  });
});
