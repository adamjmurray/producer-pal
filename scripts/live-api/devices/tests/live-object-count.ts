// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

/** A Live API stand-in, as far as counting it goes */
interface Pointed {
  readonly path?: unknown;
}

/**
 * The Live API objects a device script builds. Every one built costs Live
 * until the device reloads, and one left pointing somewhere keeps a Live
 * listener armed.
 */
export class LiveObjectCount {
  readonly #objects: Pointed[] = [];

  /** How many have been built */
  get built(): number {
    return this.#objects.length;
  }

  /**
   * Record an object as it is built.
   * @param api - The new object
   */
  add(api: Pointed): void {
    this.#objects.push(api);
  }

  /**
   * How many still point at a path.
   * @returns The count
   */
  pointing(): number {
    return this.#objects.filter((api) => api.path != null && api.path !== "")
      .length;
  }
}
