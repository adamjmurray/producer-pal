// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

/* eslint-disable @stylistic/padding-line-between-statements -- switch fallthrough patterns */
/* eslint-disable @typescript-eslint/no-explicit-any -- dynamic property handling requires any */
import { snapToPalette } from "#src/live-api-adapter/color/snap-to-palette.ts";
import { errorMessage } from "#src/shared/error-message.ts";
import { type PathLike } from "#src/shared/live-api-path-builders.ts";
import { emitWarning } from "#src/shared/max/v8-max-console.ts";
import { LIVE_API_DEVICE_TYPE_MIDI_EFFECT } from "#src/tools/constants.ts";
import { liveVersionAtLeast } from "#src/tools/shared/helpers/live-api-values.ts";
import { buildOrReuse } from "./live-api-build.ts";
import { NONEXISTENT_ID, parseIdOrPath } from "./live-api-id-or-path.ts";
import { requestMemo } from "./live-api-release.ts";

// Before Live 12.4.15, Max's LiveAPI lists no members for CC Control, so every
// device-level read fails on it. What it still answers is its `type` field,
// `getcount` and each `parameters N` child. These are the properties we know
// for it. They only apply when a normal read comes back empty, so they do
// nothing on 12.4.15 and later.
const CC_CONTROL_TYPE = "CcControlDevice";
const CC_CONTROL_PROPERTIES: Record<string, unknown> = {
  type: LIVE_API_DEVICE_TYPE_MIDI_EFFECT,
  class_display_name: "CC Control",
  class_name: CC_CONTROL_TYPE,
};

// Max rewrites the backslashes in a string it reads from Live, so a Windows
// share's `\\server\share\…` arrives as `server:/share/…`. A one-letter
// "server" is a drive (`C:/…`), and a macOS path starts with `/`, so neither
// matches.
const MAX_SHARE_PATH = /^([^:/\\]{2,}):\/(.+)$/;

if (typeof LiveAPI !== "undefined") {
  /**
   * Create a LiveAPI instance from an ID or path, automatically handling ID prefixing
   * @param idOrPath - ID number/string, full path, PathLike, or ["id", "123"] array
   * @returns New LiveAPI instance
   */
  LiveAPI.from = function (
    idOrPath: string | number | [string, string | number] | PathLike,
  ): LiveAPI {
    return buildOrReuse(parseIdOrPath(idOrPath));
  };
  LiveAPI.prototype.exists = function (this: LiveAPI): boolean {
    // A nonexistent object reports id "0" (a string) on Live 12.4.3. The other
    // two comparisons have never been seen to fire — cheap insurance for other
    // Live versions, not documentation that `id` can be a number (see the
    // contract on `id` in src/types/live-api.d.ts).
    //
    // Don't replace this with the LiveAPI `valid` field, obvious as that looks.
    // On 12.4.3 it reads 1 for a bad path, index, id, and a cleared path — it
    // describes the wrapper, not the target.
    const id = this.id as string | number;

    return id !== "id 0" && id !== NONEXISTENT_ID && id !== 0;
  };

  /**
   * Get a child object as a LiveAPI instance by appending a sub-path to this
   * object's runtime path. Use this instead of `LiveAPI.from(api.path + " name")`.
   * @param name - Sub-path component(s) to append (e.g., "mixer_device", "panning")
   * @returns LiveAPI for the child object
   */
  LiveAPI.prototype.child = function (
    this: LiveAPI,
    ...name: string[]
  ): LiveAPI {
    return LiveAPI.from(`${this.path} ${name.join(" ")}`);
  };

  /**
   * Get a Live API property value with type-appropriate handling
   * @param property - Property name to get
   * @returns Property value
   */
  LiveAPI.prototype.getProperty = function (
    this: LiveAPI,
    property: string,
  ): unknown {
    switch (property) {
      case "scale_intervals":
      case "available_warp_modes":
        return this.get(property);
      case "available_input_routing_channels":
      case "available_input_routing_types":
      case "available_output_routing_channels":
      case "available_output_routing_types":
      case "input_routing_channel":
      case "input_routing_type":
      case "output_routing_channel":
      case "output_routing_type": {
        const rawValue = this.get(property);
        if (Array.isArray(rawValue) && rawValue[0]) {
          try {
            const parsed = JSON.parse(rawValue[0] as string);

            return parsed[property];
          } catch (error) {
            emitWarning(
              `LiveAPI getProperty: failed to parse "${property}" response ${JSON.stringify(rawValue[0])}: ${errorMessage(error)}`,
            );
            return null;
          }
        }

        return null;
      }
      default: {
        // get() returns the number 1, not an array, when there is no object.
        // Array.isArray is what keeps that sentinel from reaching callers as a
        // value. See the note on get() in src/types/live-api.d.ts.
        const result = this.get(property);
        const value = Array.isArray(result) ? result[0] : undefined;

        if (property === "file_path" && typeof value === "string") {
          return liveFilePath(value);
        }

        return value === undefined &&
          Object.hasOwn(CC_CONTROL_PROPERTIES, property) &&
          this.type === CC_CONTROL_TYPE
          ? CC_CONTROL_PROPERTIES[property]
          : value;
      }
    }
  };

  /**
   * Get a Live API list-valued property as a full array. Unlike getProperty,
   * which unwraps to the first element for scalar ergonomics, this returns the
   * entire array — use for list properties (e.g. wavetable catalogs, IR lists).
   * @param property - Property name to get
   * @returns The property value as an array (empty when unset)
   */
  LiveAPI.prototype.getPropertyList = function (
    this: LiveAPI,
    property: string,
  ): unknown[] {
    // Not defensive coding: get() returns the number 1 when there is no
    // object, so this is the check that turns "no object" into an empty list.
    const result = this.get(property);

    return Array.isArray(result) ? result : [];
  };

  /**
   * Set a Live API property with type-appropriate handling
   * @param property - Property name to set
   * @param value - Property value to set
   * @returns void
   */
  LiveAPI.prototype.setProperty = function (
    this: LiveAPI,
    property: string,
    value: unknown,
  ): void {
    const val = value as any;

    switch (property) {
      case "input_routing_type":
      case "input_routing_channel":
      case "output_routing_type":
      case "output_routing_channel": {
        // Convert value to JSON format expected by Live API
        const jsonValue = JSON.stringify({ [property]: val });
        this.set(property, jsonValue);
        return;
      }
      case "selected_track":
      case "selected_scene":
      case "detail_clip":
      case "highlighted_clip_slot": {
        // Properties that expect "id X" format - automatically format IDs
        const formattedValue =
          typeof val === "string" && !val.startsWith("id ") && /^\d+$/.test(val)
            ? `id ${val}`
            : val;
        this.set(property, formattedValue);
        return;
      }
      default:
        // For all other properties, use regular set
        this.set(property, val);
    }
  };

  /**
   * Get child object IDs for a named collection
   * @param name - Collection name to query
   * @returns Array of child IDs in "id X" format
   */
  LiveAPI.prototype.getChildIds = function (
    this: LiveAPI,
    name: string,
  ): string[] {
    const idArray = this.get(name);
    const children: string[] = [];

    // get() returns the number 1 when there is no object, so this is what makes
    // a missing collection read as empty rather than throwing.
    if (Array.isArray(idArray)) {
      for (let i = 0; i < idArray.length; i += 2) {
        if (idArray[i] === "id") {
          children.push(`id ${String(idArray[i + 1])}`);
        }
      }
    }

    return children.length === 0 && this.type === CC_CONTROL_TYPE
      ? indexedChildIds(this, name)
      : children;
  };

  /**
   * Get child LiveAPI instances for a named collection
   * @param name - Collection name to query
   * @returns Array of child LiveAPI instances
   */
  LiveAPI.prototype.getChildren = function (
    this: LiveAPI,
    name: string,
  ): LiveAPI[] {
    return this.getChildIds(name).map((id) => buildOrReuse(id));
  };

  /**
   * Count a collection without building it. Use this instead of
   * `getChildren(name).length`, which builds every child to read one number.
   * @param name - Collection name to query
   * @returns Number of children
   */
  LiveAPI.prototype.getChildCount = function (
    this: LiveAPI,
    name: string,
  ): number {
    return this.getChildIds(name).length;
  };

  /**
   * Get one child of a collection, building only that one.
   * @param name - Collection name to query
   * @param index - Child index
   * @returns The child, or null when the index is out of range
   */
  LiveAPI.prototype.getChildAt = function (
    this: LiveAPI,
    name: string,
    index: number,
  ): LiveAPI | null {
    const id = this.getChildIds(name)[index];

    return id == null ? null : buildOrReuse(id);
  };

  /**
   * Whether any child passes a test, building children one at a time and
   * stopping at the first pass. `getChildren(name).some(...)` builds the whole
   * collection first, however early the answer is known.
   * @param name - Collection name to query
   * @param predicate - Test run against each child in order
   * @returns True as soon as a child passes
   */
  LiveAPI.prototype.someChild = function (
    this: LiveAPI,
    name: string,
    predicate: (child: LiveAPI) => boolean,
  ): boolean {
    for (const id of this.getChildIds(name)) {
      if (predicate(buildOrReuse(id))) {
        return true;
      }
    }

    return false;
  };

  LiveAPI.prototype.getColor = function (this: LiveAPI): string | null {
    const colorValue = this.getProperty("color") as number | undefined;
    if (colorValue == null) {
      return null;
    }

    const r = (colorValue >> 16) & 0xff;
    const g = (colorValue >> 8) & 0xff;
    const b = colorValue & 0xff;

    return (
      "#" +
      r.toString(16).padStart(2, "0").toUpperCase() +
      g.toString(16).padStart(2, "0").toUpperCase() +
      b.toString(16).padStart(2, "0").toUpperCase()
    );
  };

  /**
   * Set color from CSS hex format. Every color write goes through here, and it
   * writes the nearest palette entry (by OKLab distance) so Live never snaps.
   * @param cssColor - Color in "#RRGGBB" format
   * @param raw - Write the color as given and let Live snap it (the raw
   *   `ppal-live-api` tool uses this to probe Live's own behavior)
   */
  LiveAPI.prototype.setColor = function (
    this: LiveAPI,
    cssColor: string,
    raw = false,
  ): void {
    if (!cssColor.startsWith("#") || cssColor.length !== 7) {
      throw new Error(`Invalid color format: must be "#RRGGBB"`);
    }

    if (!/^#[0-9a-fA-F]{6}$/.test(cssColor)) {
      throw new Error(`Invalid hex values in color: ${cssColor}`);
    }

    // Live's color format is 0x00RRGGBB
    const color = raw ? cssColor : snapToPalette(cssColor);

    this.set("color", Number.parseInt(color.slice(1), 16));
  };

  /**
   * Get the object's name as a string. Live hands back an all-digit name
   * (e.g. a locator, chain, or track named "5678") as a number, not a
   * string — this normalizes that, and reports "" instead of "undefined"
   * for an object with no name property. A backslash doesn't survive Max's
   * read: macOS drops it and Windows turns it into a slash.
   * @returns The name, always a string
   */
  LiveAPI.prototype.getName = function (this: LiveAPI): string {
    const raw = this.getProperty("name") as string | number | undefined;

    return String(raw ?? "");
  };

  /**
   * Set multiple properties at once
   * @param properties - Properties to set
   * @param landed - Told after each property is written, so a caller whose
   *   later write throws knows which ones stuck
   */
  LiveAPI.prototype.setAll = function (
    this: LiveAPI,
    properties: Record<string, unknown>,
    landed?: (property: string) => void,
  ): void {
    for (const [property, value] of Object.entries(properties)) {
      if (value != null) {
        if (property === "color") {
          this.setColor(value as string);
        } else {
          this.set(property, value);
        }

        landed?.(property);
      }
    }
  };

  defineGetter("trackIndex", function (this: LiveAPI) {
    return pathIndex(this.path, /live_set tracks (\d+)/);
  });

  defineGetter("returnTrackIndex", function (this: LiveAPI) {
    return pathIndex(this.path, /live_set return_tracks (\d+)/);
  });

  defineGetter("category", function (this: LiveAPI) {
    if (this.path.includes("live_set tracks")) {
      return "regular";
    } else if (this.path.includes("live_set return_tracks")) {
      return "return";
    } else if (this.path.includes("live_set master_track")) {
      return "master";
    }
    return null;
  });

  // In session view a scene index and a clip slot index are the same number, so
  // each getter answers from whichever path spelling it is given.
  defineGetter("sceneIndex", function (this: LiveAPI) {
    return pathIndex(
      this.path,
      /live_set scenes (\d+)/,
      /live_set tracks \d+ clip_slots (\d+)/,
    );
  });

  defineGetter("clipSlotIndex", function (this: LiveAPI) {
    return pathIndex(
      this.path,
      /live_set tracks \d+ clip_slots (\d+)/,
      /live_set scenes (\d+)/,
    );
  });

  // Live 13 return tracks have clip slots. They are not regular tracks' slots,
  // so `trackIndex`, `sceneIndex` and `clipSlotIndex` stay null for them: many
  // callers read a null `sceneIndex` as "arrangement clip".
  defineGetter("returnClipSlotIndex", function (this: LiveAPI) {
    return pathIndex(this.path, /live_set return_tracks \d+ clip_slots (\d+)/);
  });

  defineGetter("takeLaneIndex", function (this: LiveAPI) {
    return pathIndex(this.path, /take_lanes (\d+)/);
  });

  // The LAST "devices N", so a device nested in a rack reports its own index.
  defineGetter("deviceIndex", function (this: LiveAPI) {
    const last = [...this.path.matchAll(/devices (\d+)/g)].at(-1);

    return last == null ? null : Number(last[1]);
  });

  // A Live 13 step sequencer clip reads `midi_clip_type` as the list [1]; a
  // notes clip reads [0]. Live 12 has no such property and Max answers a bare 1,
  // not a list, so only a real list counts, and Live 12 isn't asked at all. An
  // audio clip refuses the read. For a caller that has just read `is_midi_clip`.
  defineGetter("midiClipIsStepSequencer", function (this: LiveAPI) {
    return requestMemo(
      `step-sequencer-clip ${this.id}`,
      () =>
        liveVersionAtLeast("13.0") &&
        this.getPropertyList("midi_clip_type")[0] === 1,
    );
  });

  defineGetter("isStepSequencerClip", function (this: LiveAPI) {
    return (
      this.getProperty("is_midi_clip") === 1 && this.midiClipIsStepSequencer
    );
  });

  // Live 13 envelope clips are neither MIDI nor audio. Live 12 has none, so it
  // isn't asked, and a clip whose audio flag isn't 0 is not one. Call it only
  // for a clip whose `is_midi_clip` read 0.
  defineGetter("nonMidiClipIsEnvelope", function (this: LiveAPI) {
    return requestMemo(
      `envelope-clip ${this.id}`,
      () =>
        liveVersionAtLeast("13.0") && this.getProperty("is_audio_clip") === 0,
    );
  });

  defineGetter("timeSignature", function (this: LiveAPI) {
    // Scenes spell the properties differently from everything else.
    const prefix = this.type === "Scene" ? "time_signature" : "signature";
    const numerator = this.getProperty(`${prefix}_numerator`) as number | null;
    const denominator = this.getProperty(`${prefix}_denominator`) as
      | number
      | null;

    if (numerator != null && denominator != null) {
      return `${String(numerator)}/${String(denominator)}`;
    }

    return null;
  });
}

/**
 * Add a getter to LiveAPI.prototype, unless something already defined it.
 * @param name - The property name
 * @param get - Reads the value off the object
 */
function defineGetter(name: string, get: (this: LiveAPI) => unknown): void {
  if (!Object.prototype.hasOwnProperty.call(LiveAPI.prototype, name)) {
    // Configurable, so the device can remove it when it closes. Otherwise the
    // getter keeps the whole script in memory.
    Object.defineProperty(LiveAPI.prototype, name, { get, configurable: true });
  }
}

/**
 * The number the first matching pattern captures in a path.
 * @param path - A Live API path
 * @param patterns - Patterns to try in order, each capturing one index
 * @returns The index, or null when none of them match
 */
function pathIndex(path: string, ...patterns: RegExp[]): number | null {
  for (const pattern of patterns) {
    const match = path.match(pattern);

    if (match) {
      return Number(match[1]);
    }
  }

  return null;
}

/**
 * List a collection by counting it and addressing each child (`name N`), for
 * CC Control before Live 12.4.15, whose collections `get()` can't list.
 * @param parent - The object that owns the collection
 * @param name - Collection name to query
 * @returns Array of child IDs in "id X" format
 */
function indexedChildIds(parent: LiveAPI, name: string): string[] {
  const ids: string[] = [];

  for (let i = 0; i < parent.getcount(name); i++) {
    const child = parent.child(name, String(i));

    if (child.exists()) {
      ids.push(`id ${child.id}`);
    }
  }

  return ids;
}

/**
 * A `file_path` read from Live, spelled so Live accepts it back. Turns Max's
 * `server:/share/…` spelling of a network share into `\\server\share\…`.
 * @param path - The path as Max read it
 * @returns The same path, with a share spelled the Windows way
 */
function liveFilePath(path: string): string {
  const [, server, rest] = MAX_SHARE_PATH.exec(path) ?? [];

  return rest == null ? path : `\\\\${server}\\${rest.replaceAll("/", "\\")}`;
}
