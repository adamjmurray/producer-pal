// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

/**
 * Type declarations for Max/MSP V8 JavaScript environment globals.
 * These are available in the Max for Live runtime but not in Node.js.
 */

/**
 * Context object passed to tool functions.
 * Contains runtime state managed by the live-api-adapter.
 */
interface ToolContext {
  projectContext: {
    content: string;
  };
  smallModelMode: boolean;
  /**
   * Global notation setting for the clip tools' note read/write seams.
   * Mirrors the `Notation` union in src/notation/notation.ts (inlined here to
   * keep this ambient .d.ts import-free). Undefined ⇒ bar|beat default.
   */
  notation?: "barbeat" | "midi-json" | "stark";
  /**
   * Whether this request's caller can use ppal-manage. Undefined ⇒ true unless
   * small-model mode is on.
   */
  manageAvailable?: boolean;
  /** Whether this request's caller can use ppal-playback. Undefined ⇒ true. */
  playbackAvailable?: boolean;
  silenceWavPath?: string;
  /** Text that blocks a hosted plug-in's param whose name contains it. */
  blockedPluginParams?: readonly string[];
  timeoutMs?: number;
  /**
   * Absolute timestamp the request must finish by, derived from timeoutMs by
   * the tool that owns the loop. Long inner loops check it so they can stop and
   * report partial progress before the Node-side timeout discards the response.
   */
  deadline?: number | null;
  /**
   * Per-request override for output format. true = compact JS-literal,
   * false = JSON. When undefined, V8 uses the global compactOutput config.
   */
  compactOutput?: boolean;
  /**
   * Paths of the audio files this request attaches to its result, set by the
   * tool. Node reads them: V8 has no filesystem.
   */
  audioFiles?: string[];
  /**
   * The arrangement lanes this request has read and written, shared by every
   * arrangement write in it. Made by the outermost update-clip or duplicate
   * call, which removes it when done; a helper given a context without one
   * reads its lanes fresh.
   */
  lanes?: import("#src/tools/shared/arrangement/helpers/arrangement-lane-view.ts").LaneView;
}

/**
 * Max Dict object for storing and retrieving named dictionaries.
 */
declare class Dict {
  constructor(name?: string);

  /** The name of the dictionary */
  readonly name: string;

  /** Replace this dictionary with the parsed JSON. */
  parse(json: string): void;

  /** Empty the dictionary. */
  clear(): void;

  /** Release this reference to the native dictionary. */
  freepeer(): void;

  /** Serialize the dictionary to a JSON string */
  stringify(): string;
}

/**
 * Max V8 global function to post messages to the Max console.
 */
declare function post(...args: unknown[]): void;

/**
 * Max V8 global function to post error messages to the Max console.
 */
declare function error(...args: unknown[]): void;

/**
 * Max V8 global function to send messages to outlets.
 * @param outletNumber - The outlet index (0-based)
 * @param args - The message selector and arguments
 */
declare function outlet(outletNumber: number, ...args: unknown[]): void;

/**
 * Max V8 global function to send a message to every `[receive]` with this name.
 * @param name - The receive name
 * @param args - The message to send
 */
declare function messnamed(name: string, ...args: unknown[]): void;

/**
 * Max V8 global variable to declare the number of outlets.
 * Set at module load to configure outlet count before any outlet() calls.
 */
declare let outlets: number;

/**
 * Max V8 global function to set the assistance message for an outlet.
 * @param outletNumber - The outlet index (0-based)
 * @param message - The assistance message shown on hover
 */
declare function setoutletassist(outletNumber: number, message: string): void;

/**
 * Max V8 Task object for scheduling callbacks.
 */
declare class Task {
  constructor(callback: () => void);
  /** Schedule the task to run after a delay in milliseconds */
  schedule(delayMs: number): void;
  /** Cancel the scheduled task */
  cancel(): void;
}
