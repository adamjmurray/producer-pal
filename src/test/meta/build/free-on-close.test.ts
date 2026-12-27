// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

// Max keeps a closed device's global scope in memory until Live quits. The
// device script lets go of itself when it closes, but a single leftover, such
// as one property on globalThis, keeps all of it. So this builds the real
// script, runs it with stand-ins for Max's globals, closes it, and looks for
// anything still attached. If it fails, add what was extended to
// EXTENDED_OBJECTS in config/rolldown-plugin-free-on-close.mjs.

import vm from "node:vm";
import { rolldown, type InputOptions, type OutputOptions } from "rolldown";
import { beforeAll, describe, expect, it } from "vitest";
import * as adapter from "#src/live-api-adapter/live-api-adapter.ts";
import { wrapScript } from "../../../../config/rolldown-plugin-free-on-close.mjs";

/** What Max puts in a v8 object's global scope, as far as loading needs it. */
const MAX_GLOBALS = `
  var outlets = 1;
  var sent = [];
  function outlet(...args) { sent.push(args); }
  function setoutletassist() {}
  function post() {}
  function error() {}
  function LiveAPI() {}
  // The native methods, so replacing one shows up as a change
  for (const name of ["get", "getcount", "set", "call", "goto"]) {
    LiveAPI.prototype[name] = function () { return []; };
  }
  function Dict() {}
  function File() {}
  function Task() {}
  Task.prototype.schedule = function () {};
  // Max's V8 lacks these, so the script's own versions have to load
  for (const name of ["toSorted", "toReversed", "toSpliced", "with"]) {
    delete Array.prototype[name];
  }
`;

/** Where an object was found, and its own properties at the time. */
interface Seen {
  path: string;
  properties: Map<PropertyKey, PropertyDescriptor>;
}

let script = "";

beforeAll(async () => {
  const config = await import("../../../../config/rolldown.config.mjs");
  const options = (config.default as InputOptions[])[0] as InputOptions & {
    output: OutputOptions;
  };
  const bundle = await rolldown(options);

  try {
    const { output } = await bundle.generate(options.output);

    script = output[0].code;
  } finally {
    await bundle.close();
  }
}, 60_000);

describe("the device script", () => {
  it("leaves nothing attached once Max closes it", async () => {
    const max = vm.createContext({});

    vm.runInContext(MAX_GLOBALS, max);

    const before = snapshot(max);

    vm.runInContext(script, max);

    // Proves the walk sees what the script adds, and that closing removes it
    expect(changes(before, max)).toStrictEqual(
      expect.arrayContaining([
        "globalThis.__zod_globalRegistry",
        "globalThis.LiveAPI.from",
        "globalThis.LiveAPI.prototype.trackIndex",
        "globalThis.Array.prototype.toSorted",
      ]),
    );

    // A call can attach something that loading doesn't
    await vm.runInContext(`mcp_request("1", "ppal-connect", "{}")`, max);

    expect(vm.runInContext("sent.at(-1)[1]", max)).toBe("mcp_response");

    vm.runInContext("notifydeleted(); sent.length = 0", max);

    expect(vm.runInContext("__bundle ?? __added", max)).toBeNull();
    expect(changes(before, max)).toStrictEqual(
      ["__added", "__bundle", "notifydeleted", ...maxFunctions()]
        .map((name) => `globalThis.${name}`)
        .toSorted(),
    );
  });

  it("gives Max every function the adapter exports", () => {
    const max = vm.createContext({});

    vm.runInContext(MAX_GLOBALS, max);
    vm.runInContext(script, max);

    for (const name of maxFunctions()) {
      expect(vm.runInContext(`typeof ${name}`, max)).toBe("function");
    }
  });

  it("ignores messages that arrive after it closes", () => {
    const max = vm.createContext({});
    const request = `mcp_request("1", "no-such-tool", "{}")`;

    vm.runInContext(MAX_GLOBALS, max);
    vm.runInContext(script, max);

    expect(vm.runInContext(request, max)).toHaveProperty("then");

    vm.runInContext("notifydeleted(); notifydeleted(); sent.length = 0", max);

    expect(vm.runInContext(request, max)).toBeUndefined();
    expect(vm.runInContext("sent.length", max)).toBe(0);
  });
});

describe("wrapScript", () => {
  const run = (code: string): vm.Context => {
    const max = vm.createContext({});

    vm.runInContext(MAX_GLOBALS, max);
    vm.runInContext(wrapScript(code), max);

    return max;
  };

  it("passes arguments and results through", () => {
    const max = run("function add(a, b) { return a + b; }\nexport { add };\n");

    expect(vm.runInContext("add(1, 2)", max)).toBe(3);
    vm.runInContext("notifydeleted()", max);
    expect(vm.runInContext("add(1, 2)", max)).toBeUndefined();
  });

  it("uses the exported name of a function the bundler renamed", () => {
    const max = run("function a$1() { return 1; }\nexport { a$1 as a };\n");

    expect(vm.runInContext("a()", max)).toBe(1);
  });

  it("leaves out exports that aren't functions", () => {
    const max = run("const NAMES = [];\nexport { NAMES };\n");

    expect(vm.runInContext("typeof NAMES", max)).toBe("undefined");
  });

  it("answers a message Max sends while the script is loading", () => {
    const max = run(
      "globalThis.ping();\nfunction ping() { outlet(0, 'pong'); }\n" +
        "export { ping };\n",
    );

    expect(vm.runInContext("sent.length", max)).toBe(1);
  });

  it("keeps a string that looks like an export", () => {
    const max = run(
      "function a() { return `\nexport { b };\n`; }\nexport { a };\n",
    );

    expect(vm.runInContext("a()", max)).toContain("export { b };");
  });

  it("fails the build when there is no export trailer", () => {
    expect(() => wrapScript("function a() {}\n")).toThrow("free-on-close");
  });
});

/**
 * The functions the adapter exports, which are the ones Max can call.
 *
 * @returns Their names
 */
function maxFunctions(): string[] {
  return Object.entries(adapter)
    .filter(([, value]) => typeof value === "function")
    .map(([name]) => name);
}

/**
 * Record every object reachable from a context's global scope.
 *
 * @param max - The context
 * @returns What was found, by object
 */
function snapshot(max: vm.Context): Map<object, Seen> {
  const seen = new Map<object, Seen>();
  const queue = [
    {
      path: "globalThis",
      object: vm.runInContext("globalThis", max) as object,
    },
  ];

  for (const { path, object } of queue) {
    if (seen.has(object)) {
      continue;
    }

    const properties = ownProperties(object);

    seen.set(object, { path, properties });

    for (const [key, { value, get, set }] of properties) {
      for (const child of [value, get, set] as unknown[]) {
        if (isObject(child)) {
          queue.push({ path: `${path}.${String(key)}`, object: child });
        }
      }
    }

    const parent: unknown = Object.getPrototypeOf(object);

    if (isObject(parent)) {
      queue.push({ path: `${path}.__proto__`, object: parent });
    }
  }

  return seen;
}

/**
 * List the properties added to or replaced on objects that already existed.
 *
 * @param before - The snapshot to compare with
 * @param max - The context it was taken from
 * @returns Sorted paths, e.g. `globalThis.LiveAPI.from`
 */
function changes(before: Map<object, Seen>, max: vm.Context): string[] {
  expect(before.has(vm.runInContext("globalThis", max) as object)).toBe(true);

  const changed: string[] = [];

  for (const [object, { path, properties }] of before) {
    for (const [key, now] of ownProperties(object)) {
      const was = properties.get(key);

      if (
        was == null ||
        !Object.is(was.value, now.value) ||
        was.get !== now.get ||
        was.set !== now.set
      ) {
        changed.push(`${path}.${String(key)}`);
      }
    }
  }

  return changed.toSorted();
}

/**
 * Read an object's own properties without running any getter.
 *
 * @param object - The object
 * @returns Its properties, by key
 */
function ownProperties(object: object): Map<PropertyKey, PropertyDescriptor> {
  return new Map(
    Reflect.ownKeys(object).flatMap((key) => {
      const descriptor = Reflect.getOwnPropertyDescriptor(object, key);

      return descriptor == null ? [] : [[key, descriptor] as const];
    }),
  );
}

/**
 * Whether a value can have properties of its own.
 *
 * @param value - The value
 * @returns True for objects and functions
 */
function isObject(value: unknown): value is object {
  return (
    (typeof value === "object" && value !== null) || typeof value === "function"
  );
}
