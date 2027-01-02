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
 * loads the buffer as it is set, and each change to it is one undo step.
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
  /** The user's steps, under ours or (`userStepOnTop`) over them. */
  userSteps = 1;
  userStepOnTop = false;
  /** A `set` that loads the file but adds no undo step. */
  setAddsNoStep = false;
  /** A message that throws. */
  broken?: string;
  /** Which reading of `live.drop`'s value throws, counting from 1. */
  brokenReading?: number;
  #readings = 0;

  /** Deleted files: the drop shows one it holds, but an undo can't load it. */
  readonly deleted = new Set<string>();
  #unloadable = new Set<string>();

  get held(): string {
    const file = this.history.at(-1) as string;

    return this.#unloadable.has(file) ? "" : file;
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

    if (this.history.length > 1 && !this.userStepOnTop) {
      this.history.pop();
    } else {
      this.userSteps--;
    }
  }

  redo(): void {
    this.log.push("redo");
    this.userSteps++;
  }

  #value(): unknown {
    this.#readings++;

    if (this.#readings === this.brokenReading) {
      throw new Error("no value");
    }

    return this.held === "" ? this.emptyValue : [this.held];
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
    } else if (name === "clear") {
      this.#unloadable = new Set(this.deleted);
      this.history.push("");
    } else if (name === "set" && this.files.has(value as string)) {
      if (this.setAddsNoStep) {
        this.history.pop();
      }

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
      methods: { undo: () => patch.undo(), redo: () => patch.redo() },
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
  });

  it("clears a file left in the drop, and undoes both steps", () => {
    patch.history = ["/packs/old.aif"];

    expect(decodeEncryptedAiff(SOURCE, DECODE)).toBe(true);
    expect(patch.log).toStrictEqual([
      "drop clear",
      "buffer sizeinsamps 1",
      `drop set ${SOURCE}`,
      "buffer samptype int24",
      "buffer writewave /tmp/a.wav",
      "undo",
      "undo",
      "buffer sizeinsamps 1",
    ]);
    expect(patch.history).toStrictEqual(["/packs/old.aif"]);
  });

  it("undoes nothing for a missing file, which adds no step", () => {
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
      expect(patch.log).not.toContain("drop clear");
      expect(liveSet.call).not.toHaveBeenCalled();
    },
  );

  it("writes nothing when the buffer stays empty, whatever it held before", () => {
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

  it("still undoes and frees the audio when a message throws", () => {
    patch.broken = "writewave";

    expect(decodeEncryptedAiff(SOURCE, DECODE)).toBe(false);
    expect(patch.log.slice(-2)).toStrictEqual(["undo", "buffer sizeinsamps 1"]);
    expect(patch.history).toStrictEqual([""]);
    expect(patch.bufferFrames).toBe(1);
  });

  it.each([
    // The steps it took before the throw, in a drop that held an old file.
    { what: "clear", broken: "clear", undos: 0 },
    { what: "set", broken: "set", undos: 1 },
    { what: "the first value", brokenReading: 1, undos: 0 },
    { what: "the value after set", brokenReading: 2, undos: 1 },
  ])(
    "undoes the steps it counted when $what throws",
    ({ broken, brokenReading, undos }) => {
      patch.history = ["/packs/old.aif"];
      patch.bufferFrames = 500;
      Object.assign(patch, { broken, brokenReading });

      expect(decodeEncryptedAiff(SOURCE, DECODE)).toBe(false);
      expect(patch.log.filter((entry) => entry === "undo")).toHaveLength(undos);
      expect(patch.log.at(-1)).toBe("buffer sizeinsamps 1");
      expect(patch.bufferFrames).toBe(1);
    },
  );

  // Seen in Live with an undo too many forced: the redo put the edit back.
  it.each([
    { what: "a set that added no step", flag: "setAddsNoStep" },
    { what: "a step on top of ours", flag: "userStepOnTop" },
  ])("redoes an undo that took back $what, and stops", ({ flag }) => {
    Object.assign(patch, { [flag]: true });

    expect(decodeEncryptedAiff(SOURCE, DECODE)).toBe(true);
    expect(patch.log.slice(-3)).toStrictEqual([
      "undo",
      "redo",
      "buffer sizeinsamps 1",
    ]);
    expect(patch.userSteps).toBe(1);
    expect(patch.held).toBe(SOURCE);
  });

  it("stops at the redo, with a step of its own still to undo", () => {
    patch.history = ["/packs/old.aif"];
    patch.userStepOnTop = true;

    expect(decodeEncryptedAiff(SOURCE, DECODE)).toBe(true);
    expect(patch.log.slice(-3)).toStrictEqual([
      "undo",
      "redo",
      "buffer sizeinsamps 1",
    ]);
    expect(patch.log.filter((entry) => entry === "undo")).toHaveLength(1);
  });

  // Seen in Live: undoing the clear leaves the drop empty then.
  it("undoes both steps when the file it cleared is gone", () => {
    patch.history = ["/packs/old.aif"];
    patch.deleted.add("/packs/old.aif");

    expect(decodeEncryptedAiff(SOURCE, DECODE)).toBe(true);
    expect(patch.log.filter((entry) => entry === "undo")).toHaveLength(2);
    expect(patch.log).not.toContain("redo");
    expect(patch.held).toBe("");
  });

  it("undoes nothing when Live has nothing to undo", () => {
    liveSet.get.mockImplementation((property: string) =>
      property === "can_undo" ? [0] : [1],
    );

    expect(decodeEncryptedAiff(SOURCE, DECODE)).toBe(true);
    expect(liveSet.call).not.toHaveBeenCalled();
  });

  it.each([3, 4])(
    "undoes as counted when reading %i of the value throws",
    (brokenReading) => {
      patch.brokenReading = brokenReading;

      expect(decodeEncryptedAiff(SOURCE, DECODE)).toBe(true);
      expect(patch.log).not.toContain("redo");
      expect(patch.history).toStrictEqual([""]);
    },
  );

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
