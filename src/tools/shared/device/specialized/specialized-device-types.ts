// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

// Types for the specialized-device interface layer. Devices with a specialized
// Live API class (Roar, Drift, Wavetable, Compressor, ...) expose state that
// can't be reached as DeviceParameters. Each such device contributes a
// `SpecializedDeviceSpec` that plugs into the shared read/update plumbing:
//
//   - `params`     → writable/read-only pseudo-params (flow through the
//                    existing `params` arg / `parameters` output)
//   - `actions`    → handlers for the `actions` arg on update-device
//   - `readOptions`→ dynamic catalogs surfaced via `include: ["options"]`
//   - `readModulations` → the `modulations` output field (Wavetable only)
//
// See dev/live-api/specialized-devices/README.md for the full design.

import { type ClearedWrite } from "#src/tools/shared/device/helpers/param-reading.ts";

/**
 * A pseudo-parameter: a named value that behaves like a DeviceParameter from
 * the LLM's perspective but is actually backed by a class-level Live API
 * property (or function). Every pseudo-param is readable (it appears in the
 * `parameters` output); omit `write` for read-only ones.
 */
export interface PseudoParam {
  /** Canonical camelCase name (e.g. "routingMode", "voiceCount"). */
  name: string;
  /**
   * Valid values for a writable param, surfaced under `paramOptions` by
   * `ppal-read-device include: ["options"]` so the model can discover the
   * accepted values without a failed write. An array lists discrete choices
   * (enum labels or a fixed numeric set); a string states a constraint (e.g.
   * "0-12"). Reuse the same constant passed to `read`/`write` so the catalog
   * can't drift from validation. Omit for booleans, free-form values, read-only
   * params, and params whose choices are dynamic (those come from `readOptions`).
   */
  options?: readonly (string | number)[] | string;
  /**
   * Read the current value. Return `undefined` to omit the entry from the
   * `parameters` output (e.g. a value that doesn't apply in the current
   * device state).
   */
  read: (device: LiveAPI) => unknown;
  /**
   * Apply a new value. Answer with the reason an invalid value was refused
   * rather than throwing; it becomes that param's own `ok: false` result entry.
   * Null says the write ran — the `params` result reports a value only then, so
   * a refusal that answered null would report the unchanged value as if the
   * write had landed.
   */
  write?: (device: LiveAPI, value: string | number) => string | null;
  /**
   * Write this ahead of the call's other params, because writing it makes Live
   * undo a param written just before it in the same request. The undo comes
   * after the call, so a read-back can't catch it.
   */
  writeFirst?: true;
  /**
   * Why a write that ran did not land, or undefined when it did. Only for a
   * param a device takes whole or ignores — Simpler's `sample`, where a path
   * naming no loadable file leaves the old sample in place, so the read-back
   * would report it as the value the call wrote. Everything else is left off:
   * a value that reads back the way it already was is a write that landed.
   * A reason alone means nothing changed; a `ClearedWrite` means the param lost
   * the value it had.
   */
  writeFailed?: (write: PseudoParamWrite) => string | ClearedWrite | undefined;
  /**
   * For a read-only param holding something the user made: why `copyParamsFrom`
   * left it behind, or undefined when there is nothing to say. Asked after the
   * settings listed before it have copied.
   */
  notCopied?: (source: LiveAPI, target: LiveAPI) => string | undefined;
}

/** What a pseudo-param write asked for, and what the param read before/after. */
export interface PseudoParamWrite {
  /** The value the param read before the write. */
  before: unknown;
  /** The value it reads at the end of the call. */
  after: unknown;
  /** The value the call asked for. */
  requested: string | number;
}

/** A parsed `actions` entry: a name plus positional literal args. */
export interface ParsedAction {
  name: string;
  args: Array<string | number>;
}

/** What an action handler answers with, like `PseudoParam.write`: `null` ran, a
 * string is why it refused (`ok: false` on its entry), `{ detail }` ran
 * and has something to say, such as nothing to change. Handlers never warn. */
export type ActionOutcome = string | { detail: string } | null;

/** Handler for a single named action. */
export type ActionHandler = (
  device: LiveAPI,
  args: Array<string | number>,
) => ActionOutcome;

/** One entry of the `actions` an update-device result reports, addressed by the
 * action string as written: the action alone when it ran, plus a `detail` when
 * it found nothing to change, a later mention of the same action runs instead,
 * or what it did needs saying (`sliceToDrumRack` makes a new device), and
 * `ok: false` with one when nothing was done. `ok` never appears without a
 * detail. */
export type ActionResult =
  | { action: string }
  | { action: string; detail: string }
  | { action: string; ok: false; detail: string };

/**
 * A named action's full definition: the handler plus the discovery metadata
 * surfaced by `ppal-read-device include: ["actions"]`. Co-located with the
 * handler so the docs can't drift from the implementation.
 */
export interface ActionDef {
  /** The action implementation. */
  handler: ActionHandler;
  /** Call form shown to the model, e.g. `warpAs(beats)` or `reverse`. */
  signature: string;
  /** One-line description of what the action does. */
  description: string;
}

/**
 * The full contribution a specialized device makes to the tool surface.
 * Dispatched by `class_display_name` (consistent with the existing Simpler
 * `sample` handling — display names are stable English device names).
 */
export interface SpecializedDeviceSpec {
  /** `class_display_name` value(s) this spec handles (e.g. ["Roar"]). */
  displayNames: string[];
  /**
   * `class_name` value(s) this spec handles, for a device matched by class
   * instead of display name (e.g. Live 13's ["DrumSynth"]). A display name wins
   * when both match. Leave `displayNames` empty for such a device.
   */
  classNames?: string[];
  /** Writable / read-only pseudo-params (empty array if the device has none). */
  params: PseudoParam[];
  /** Action definitions, keyed by action name (matched case-insensitively). */
  actions?: Record<string, ActionDef>;
  /** Dynamic catalogs for the `options` include. */
  readOptions?: (device: LiveAPI) => Record<string, unknown>;
  /** Structured modulation-matrix state (Wavetable). */
  readModulations?: (device: LiveAPI) => unknown[];
  /**
   * Sibling-driven inactivity rules (applied only when reading param values).
   * Live's own `parameter.state` already greys out some conditional params
   * (e.g. an off oscillator section), but it inconsistently leaves "alternate
   * rate" params active: a tempo-synced LFO still reports its free-running Hz
   * `Rate` as active alongside the synced note-value param, so an LLM can't tell
   * which one is in effect. Each rule names a controller param and, per
   * controller value, the sibling params that don't apply in that mode; the
   * reader marks them `state: "inactive"` (never overriding a state Live already
   * set). Only patch devices Live leaves unmarked — e.g. Echo handles its own
   * delay/mod sync, so it needs no rule.
   */
  inactiveWhen?: InactiveWhenRule[];
}

/**
 * One inactivity rule: when `controller`'s current display value matches a key
 * in `cases`, the named sibling params are marked inactive. A controller value
 * with no `cases` entry leaves every sibling untouched.
 */
export interface InactiveWhenRule {
  /** Display name of the controlling param (e.g. "LFO 1 Sync"). */
  controller: string;
  /** Controller display value → param names that are inactive at that value. */
  cases: Record<string, string[]>;
  /**
   * For a controller whose value picks a family of params that share a name
   * prefix (Drum Synth's models): controller value → the prefix, or prefixes, of
   * the params that apply at that value, or null when none do. Every param that starts
   * with any listed prefix (followed by a space) is inactive unless it starts
   * with the active one. A controller value missing here is a value this rule
   * knows nothing about, so every listed prefix goes inactive. Params with no
   * listed prefix are never touched. Works alongside `cases`.
   */
  prefixes?: Record<string, string | readonly string[] | null>;
}
