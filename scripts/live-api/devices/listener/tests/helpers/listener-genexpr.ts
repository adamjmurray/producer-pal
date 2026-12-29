// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

// Runs the real listener.genexpr, turned into JavaScript. GenExpr is close to it:
// what differs is the declarations at the top, which this rewrites, and a few
// functions, which it supplies. A History changes as soon as it is written, in a
// codebox as here. Only Live shows that gen~ itself agrees (see the e2e test
// ppal-read-track-audio-timing).

import { readFileSync } from "node:fs";
import { join } from "node:path";
import vm from "node:vm";

const source = readFileSync(
  join(
    import.meta.dirname,
    "../../../../../../max-for-live-device/listener/listener.genexpr",
  ),
  "utf8",
);

/** One sample through the code; the audio comes out unchanged. */
export interface GenCode {
  tick: (left: number, right: number, ramp: number) => void;
  /** Sets a Param. */
  set: (name: string, value: number) => void;
}

const DECLARATION = /^(Data|History|Delay|Param|Buffer) (.+);$/gm;
const FUNCTION = /^(\w+)\((.*)\) \{$/gm;
const ASSIGNED = /(?<![\w.])([a-z]\w*) = /g;
// The filters take most of the time, and most tests don't need them.
const FILTERED =
  /^(?:inited|lowl|lowr|[vwecq]\d|l[lr]r|lll|m[lmh]|s[lmh]|[ms](?:lo|mid|hi)|k[lr]) = .*;$/gm;

/**
 * @param stats - The stats buffer it writes to
 * @param rate - The sample rate
 * @param filters - Whether to run the filters: without, the bands stay empty and
 *   the loudness is the plain power
 * @returns The code, ready to run
 */
export function loadGenCode(
  stats: Float32Array,
  rate: number,
  filters = false,
): GenCode {
  const names = { state: [] as string[], params: [] as string[] };
  let code = source.replaceAll(/\/\/.*$/gm, "");

  if (!filters) {
    code = code
      .replace(/if \(inited != samplerate\) \{[^}]*\}/, "")
      .replaceAll(FILTERED, "")
      .replace("ks = ks + kl * kl + kr * kr;", "ks = ks + hl * hl + hr * hr;");
  }

  const functions = code.slice(0, code.search(/^Data co/m));
  const body = code
    .slice(functions.length)
    .replaceAll(DECLARATION, (_, kind: string, list: string) =>
      declare(kind, list, names),
    );
  const declarations = body
    .split("\n")
    .filter((line) => line.startsWith("let "));
  const statements = body
    .split("\n")
    .filter((line) => !line.startsWith("let "))
    .join("\n");
  const known = new Set([...names.state, ...names.params]);
  const locals = [...statements.matchAll(ASSIGNED)]
    .map(([, name]) => name as string)
    .filter((name) => !known.has(name));

  return vm.runInThisContext(`(stats, samplerate) => {
    const { floor, max, min, abs, cos, sin, tan, pow, PI: pi } = Math;
    const twopi = 2 * pi;
    const table = (size, channels = 1) => ({ values: new Float64Array(size * channels), channels });
    const peek = (t, i, c = 0) => t === stats ? stats[i] : t.values[i * t.channels + c];
    const poke = (t, v, i, c = 0) => { if (t === stats) stats[i] = v; else t.values[i * t.channels + c] = v; };
    const delay = (size) => {
      const values = new Float64Array(size + 1);
      let at = 0;
      return {
        write: (v) => { at = (at + 1) % values.length; values[at] = v; },
        read: (n) => values[(at - n + values.length) % values.length],
      };
    };
    ${withLocals(functions)}
    ${declarations.join("\n")}
    return {
      tick: (in1, in2, in3) => {
        let ${[...new Set([...locals, "out1", "out2"])].join(", ")};
        ${statements}
      },
      set: (name, value) => { ${names.params.map((p) => `if (name === "${p}") ${p} = value;`).join(" ")} },
    };
  }`)(stats, rate) as GenCode;
}

// `History a(0), b(1);` as a let, by what each kind is.
function declare(
  kind: string,
  list: string,
  names: { state: string[]; params: string[] },
): string {
  if (kind === "Buffer") {
    return "";
  }

  return [...list.matchAll(/(\w+)\(([^)]*)\)/g)]
    .map(([, name, args]) => {
      (kind === "Param" ? names.params : names.state).push(name as string);

      const value = {
        Data: `table(${args})`,
        Delay: `delay(${args})`,
      }[kind];

      return `let ${name} = ${value ?? args};`;
    })
    .join("\n");
}

// GenExpr functions, with their variables declared.
function withLocals(functions: string): string {
  return functions
    .split(/^(?=\w+\(.*\) \{$)/m)
    .map((text) => {
      const locals = [...text.matchAll(ASSIGNED)].map(([, name]) => name);

      return text.replaceAll(
        FUNCTION,
        (_, name: string, args: string) =>
          `function ${name}(${args}) {${
            locals.length > 0 ? ` let ${[...new Set(locals)].join(", ")};` : ""
          }`,
      );
    })
    .join("");
}
