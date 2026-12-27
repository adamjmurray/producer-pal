// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

// Frees the V8 script's memory when its device closes.
//
// Max keeps a closed v8 object's global scope alive until Live quits, along
// with everything reachable from it. So the bundle runs inside a function, and
// Max sees only small stand-ins for the functions it calls. Max calls
// notifydeleted() when it frees the object, and that drops the bundle.
// See dev/live-api/v8-heap-leak.md.

/** Rolldown's re-export trailer, always the last statement in the chunk. */
const EXPORT_TRAILER = /\nexport\s*\{([^{}]*)\};?\s*$/;

/**
 * Everything outside the bundle that it adds properties to. One missed addition
 * keeps the whole bundle in memory; free-on-close.test.ts finds those.
 */
const EXTENDED_OBJECTS =
  "[globalThis, LiveAPI, LiveAPI.prototype, Array.prototype]";

/**
 * Build the plugin. Max runs its output as a plain script, so it also removes
 * the export trailer, which would be a SyntaxError there.
 *
 * @returns A rolldown plugin
 */
export function freeOnClose() {
  return { name: "free-on-close", renderChunk: wrapScript };
}

/**
 * Wrap a bundled ES module as a script that can let go of itself.
 *
 * @param code - The chunk rolldown rendered
 * @returns The script for Max
 */
export function wrapScript(code) {
  // Anchored to the END: a bundled string can hold a line starting with
  // "export". Nothing downstream parses the result, so a miss has to throw.
  const trailer = code.match(EXPORT_TRAILER);

  if (trailer == null) {
    throw new Error(
      "free-on-close: no `export { … };` trailer at the end of " +
        "live-api-adapter.js — check what rolldown emitted before shipping " +
        "it to Max.",
    );
  }

  const body = code.slice(0, trailer.index);
  const functions = exportedFunctions(body, trailer[1]);

  // __bundle is set before the body runs, which hoisting allows: Max can send
  // the script a message while it is still loading.
  return `var __bundle = null;
var __added = ${EXTENDED_OBJECTS}.map((object) => [object, new Set(Reflect.ownKeys(object))]);
(() => {
__bundle = { ${functions.map(([name, local]) => `${name}: ${local}`).join(", ")} };
${body}
})();
${functions.map(([name]) => `function ${name}(...args) { return __bundle?.${name}(...args); }`).join("\n")}
function notifydeleted() {
	__bundle = null;
	for (const [object, before] of __added ?? []) {
		for (const key of Reflect.ownKeys(object)) {
			if (!before.has(key)) Reflect.deleteProperty(object, key);
		}
	}
	__added = null;
}
`;
}

/**
 * Pick the exports Max can call, which are the functions.
 *
 * @param body - The chunk without its export trailer
 * @param list - What the trailer exports, e.g. `a, b$1 as b`
 * @returns Pairs of the exported name and its name inside the bundle
 */
function exportedFunctions(body, list) {
  return list
    .split(",")
    .map((entry) => entry.trim())
    .filter((entry) => entry !== "")
    .map((entry) => {
      const [local, name = local] = entry.split(/\s+as\s+/);

      return [name, local];
    })
    .filter(([, local]) => body.search(functionDeclaration(local)) !== -1);
}

/**
 * Match a top-level declaration of one function.
 *
 * @param name - The function's name inside the bundle
 * @returns The pattern
 */
function functionDeclaration(name) {
  return new RegExp(
    `^(?:async )?function ${name.replaceAll("$", "\\$")}\\(`,
    "m",
  );
}
