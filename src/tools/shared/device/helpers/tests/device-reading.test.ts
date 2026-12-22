// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { describe, expect, it } from "vitest";
import {
  DEVICE_TYPE,
  LIVE_API_DEVICE_TYPE_AUDIO_EFFECT,
  LIVE_API_DEVICE_TYPE_INSTRUMENT,
  STATE,
} from "#src/tools/constants.ts";
import { children } from "#src/test/mocks/mock-live-api.ts";
import {
  type RegisteredMockObject,
  registerMockObject,
} from "#src/test/mocks/mock-registry.ts";
import { updateDrumPadSoloStates } from "../pads/drum-pads-from-chains.ts";

// Types for tests (not exported from source modules)
interface DrumPadInfo {
  note: number;
  pitch: string;
  name?: string;
  state?: string;
}
import {
  buildChainInfo,
  isRedundantDeviceClassName,
  readDeviceParameters,
  readMacroVariations,
  readABCompare,
} from "../device-reading.ts";
import { computeState, deviceHasInstrument } from "../chain-info.ts";
import "#src/live-api-adapter/live-api-extensions.ts";

// Helper types used in tests
type ChainOverrides = {
  type?: string;
  // number simulates Live returning an all-digit name as a number
  name?: string | number;
  mute?: number;
  solo?: number;
  muted_via_solo?: number;
  choke_group?: number;
  out_note?: number | null;
  color?: string | null;
};

describe("device-reading", () => {
  describe("buildChainInfo", () => {
    const createMockChain = (overrides: ChainOverrides = {}) =>
      ({
        id: "chain-123",
        type: overrides.type ?? "Chain",
        getProperty: (prop: string) => {
          if (prop === "name") {
            return overrides.name ?? "Test Chain";
          }

          if (prop === "mute") {
            return overrides.mute ?? 0;
          }

          if (prop === "solo") {
            return overrides.solo ?? 0;
          }

          if (prop === "muted_via_solo") {
            return overrides.muted_via_solo ?? 0;
          }

          if (prop === "choke_group") {
            return overrides.choke_group ?? 0;
          }

          if (prop === "out_note") {
            return overrides.out_note === undefined ? 60 : overrides.out_note;
          }

          return 0;
        },
        getName: () => String(overrides.name ?? "Test Chain"),
        getColor: () => overrides.color ?? null,
        // No mixer device: buildChainInfo adds no mixer fields.
        child: () => ({ exists: () => false }),
      }) as unknown as LiveAPI;

    it("builds chain info with id, type and name", () => {
      const chain = createMockChain({ name: "My Chain" });
      const result = buildChainInfo(chain);

      expect(result).toStrictEqual({
        id: "chain-123",
        type: "chain",
        name: "My Chain",
      });
    });

    it("reports an all-digit chain name as a string", () => {
      const chain = createMockChain({ name: 5678 });
      const result = buildChainInfo(chain);

      expect(result.name).toBe("5678");
    });

    it("publishes the tools' word for a drum chain, not Live's class", () => {
      const chain = createMockChain({ type: "DrumChain" });
      const result = buildChainInfo(chain);

      expect(result.type).toBe("drum-chain");
    });

    it("includes path when provided", () => {
      const chain = createMockChain();
      const result = buildChainInfo(chain, { path: "t0/d0/c0" });

      expect(result.path).toBe("t0/d0/c0");
    });

    it("omits path when not provided", () => {
      const chain = createMockChain();
      const result = buildChainInfo(chain);

      expect(result.path).toBeUndefined();
    });

    it("includes color when chain has color", () => {
      const chain = createMockChain({ color: "#FF5500" });
      const result = buildChainInfo(chain);

      expect(result.color).toBe("#FF5500");
    });

    it("omits color when chain has no color", () => {
      const chain = createMockChain({ color: null });
      const result = buildChainInfo(chain);

      expect(result.color).toBeUndefined();
    });

    it("includes chokeGroup for DrumChain when greater than 0", () => {
      const chain = createMockChain({ type: "DrumChain", choke_group: 5 });
      const result = buildChainInfo(chain);

      expect(result.chokeGroup).toBe(5);
    });

    it("omits chokeGroup for DrumChain when 0", () => {
      const chain = createMockChain({ type: "DrumChain", choke_group: 0 });
      const result = buildChainInfo(chain);

      expect(result.chokeGroup).toBeUndefined();
    });

    it("includes mappedPitch for DrumChain", () => {
      const chain = createMockChain({ type: "DrumChain", out_note: 36 });
      const result = buildChainInfo(chain);

      expect(result.mappedPitch).toBe("C1");
    });

    it("omits mappedPitch for regular Chain", () => {
      const chain = createMockChain({ type: "Chain", out_note: 36 });
      const result = buildChainInfo(chain);

      expect(result.mappedPitch).toBeUndefined();
    });

    it("omits mappedPitch for a DrumChain with no out_note", () => {
      // Live answers null for a pad that maps nothing; reading it must not
      // reach midiToNoteName with a null pitch.
      const chain = createMockChain({ type: "DrumChain", out_note: null });
      const result = buildChainInfo(chain);

      expect("mappedPitch" in result).toBe(false);
    });

    it("omits mappedPitch for a DrumChain whose out_note is out of MIDI range", () => {
      // out_note 200 → midiToNoteName returns null, so mappedPitch must be
      // omitted (not set to null) — guards the `noteName != null` check.
      const chain = createMockChain({ type: "DrumChain", out_note: 200 });
      const result = buildChainInfo(chain);

      expect(result.mappedPitch).toBeUndefined();
      expect("mappedPitch" in result).toBe(false);
    });

    it("includes state when muted", () => {
      const chain = createMockChain({ mute: 1 });
      const result = buildChainInfo(chain);

      expect(result.state).toBe(STATE.MUTED);
    });

    it("includes state when soloed", () => {
      const chain = createMockChain({ solo: 1 });
      const result = buildChainInfo(chain);

      expect(result.state).toBe(STATE.SOLOED);
    });

    it("omits state when active", () => {
      const chain = createMockChain();
      const result = buildChainInfo(chain);

      expect(result.state).toBeUndefined();
    });

    it("includes devices when provided", () => {
      const chain = createMockChain();
      const devices = [{ id: "dev-1" }, { id: "dev-2" }];
      const result = buildChainInfo(chain, { devices });

      expect(result.devices).toStrictEqual(devices);
    });

    it("omits devices when not provided", () => {
      const chain = createMockChain();
      const result = buildChainInfo(chain);

      expect(result.devices).toBeUndefined();
    });

    it("builds complete DrumChain info with all properties", () => {
      const chain = createMockChain({
        type: "DrumChain",
        name: "Full Chain",
        color: "#00FF00",
        out_note: 48,
        choke_group: 3,
        mute: 1,
      });
      const devices = [{ id: "dev-1" }];
      const result = buildChainInfo(chain, {
        path: "t0/d0/c0",
        devices,
      });

      expect(result).toStrictEqual({
        id: "chain-123",
        path: "t0/d0/c0",
        type: "drum-chain",
        name: "Full Chain",
        color: "#00FF00",
        mappedPitch: "C2",
        chokeGroup: 3,
        state: STATE.MUTED,
        devices: [{ id: "dev-1" }],
      });
    });

    it("omits chokeGroup for regular Chain even if choke_group property exists", () => {
      const chain = createMockChain({ type: "Chain", choke_group: 5 });
      const result = buildChainInfo(chain);

      expect(result.chokeGroup).toBeUndefined();
    });
  });

  describe("isRedundantDeviceClassName", () => {
    const redundantCases: [string, string, string, boolean][] = [
      [DEVICE_TYPE.INSTRUMENT_RACK, "Instrument Rack", "matching", true],
      [DEVICE_TYPE.INSTRUMENT_RACK, "My Rack", "non-matching", false],
      [DEVICE_TYPE.DRUM_RACK, "Drum Rack", "matching", true],
      [DEVICE_TYPE.DRUM_RACK, "Custom Drums", "non-matching", false],
      [DEVICE_TYPE.AUDIO_EFFECT_RACK, "Audio Effect Rack", "matching", true],
      [DEVICE_TYPE.AUDIO_EFFECT_RACK, "FX Chain", "non-matching", false],
      [DEVICE_TYPE.MIDI_EFFECT_RACK, "MIDI Effect Rack", "matching", true],
      [DEVICE_TYPE.MIDI_EFFECT_RACK, "Arp Chain", "non-matching", false],
    ];

    it.each(redundantCases)(
      "returns correct result for %s with %s class (%s)",
      (deviceType, className, _, expected) => {
        expect(isRedundantDeviceClassName(deviceType, className)).toBe(
          expected,
        );
      },
    );

    it("returns false for non-rack device types", () => {
      expect(
        isRedundantDeviceClassName(DEVICE_TYPE.INSTRUMENT, "Wavetable"),
      ).toBe(false);
      expect(
        isRedundantDeviceClassName(DEVICE_TYPE.AUDIO_EFFECT, "Reverb"),
      ).toBe(false);
    });

    it("does not match a rack class name against a mismatched device type", () => {
      // A non-MIDI-effect-rack device type must not be judged redundant just
      // because its class name happens to read "MIDI Effect Rack" — each check
      // is gated on the specific device type, not any rack.
      expect(
        isRedundantDeviceClassName(DEVICE_TYPE.INSTRUMENT, "MIDI Effect Rack"),
      ).toBe(false);
    });
  });

  describe("computeState", () => {
    type StatePropConfig = {
      mute?: number;
      solo?: number;
      muted_via_solo?: number;
    };
    const createMockLiveObj = (props: StatePropConfig) => ({
      getProperty: (p: string) => props[p as keyof StatePropConfig] ?? 0,
    });

    const stateCases: [string, StatePropConfig, string | undefined, string][] =
      [
        ["ACTIVE for master category", {}, "master", STATE.ACTIVE],
        [
          "ACTIVE for master category even when mute is set",
          { mute: 1 },
          "master",
          STATE.ACTIVE,
        ],
        [
          "MUTED_AND_SOLOED when both muted and soloed",
          { mute: 1, solo: 1 },
          undefined,
          STATE.MUTED_AND_SOLOED,
        ],
        ["SOLOED when only solo is true", { solo: 1 }, undefined, STATE.SOLOED],
        [
          "MUTED_ALSO_VIA_SOLO when both muted and muted_via_solo",
          { mute: 1, muted_via_solo: 1 },
          undefined,
          STATE.MUTED_ALSO_VIA_SOLO,
        ],
        [
          "MUTED_VIA_SOLO when only muted_via_solo",
          { muted_via_solo: 1 },
          undefined,
          STATE.MUTED_VIA_SOLO,
        ],
        ["MUTED when only muted", { mute: 1 }, undefined, STATE.MUTED],
        ["ACTIVE when not muted or soloed", {}, undefined, STATE.ACTIVE],
      ];

    it.each(stateCases)("returns %s", (_, props, category, expected) => {
      expect(
        computeState(createMockLiveObj(props) as unknown as LiveAPI, category),
      ).toBe(expected);
    });
  });

  describe("deviceHasInstrument", () => {
    /**
     * Register a device, plus one chain holding the given devices when it's a rack
     * @param id - Mock-registry id
     * @param type - Live's device type number
     * @param rackDevices - Ids of devices in the rack's single chain, or null
     *   for a device that can't have chains
     * @returns The registered device
     */
    function registerDevice(
      id: string,
      type: number,
      rackDevices: string[] | null = null,
    ): RegisteredMockObject {
      const device = registerMockObject(id, {
        properties: {
          type,
          can_have_chains: rackDevices == null ? 0 : 1,
          ...(rackDevices != null && { chains: children(`${id}-chain`) }),
        },
      });

      if (rackDevices != null) {
        registerMockObject(`${id}-chain`, {
          properties: { devices: children(...rackDevices) },
        });
      }

      return device;
    }

    /**
     * Point a fresh LiveAPI at a registered device
     * @param id - Mock-registry id
     * @returns The device object
     */
    function deviceApi(id: string): LiveAPI {
      return LiveAPI.from(`id ${id}`);
    }

    it("is true for a plain instrument", () => {
      registerDevice("dev", LIVE_API_DEVICE_TYPE_INSTRUMENT);

      expect(deviceHasInstrument(deviceApi("dev"))).toBe(true);
    });

    it("is false for an effect", () => {
      registerDevice("dev", LIVE_API_DEVICE_TYPE_AUDIO_EFFECT);

      expect(deviceHasInstrument(deviceApi("dev"))).toBe(false);
    });

    it("is true for a rack holding an instrument", () => {
      registerDevice("rack", LIVE_API_DEVICE_TYPE_INSTRUMENT, ["inner"]);
      registerDevice("inner", LIVE_API_DEVICE_TYPE_INSTRUMENT);

      expect(deviceHasInstrument(deviceApi("rack"))).toBe(true);
    });

    // Live types a rack as an instrument even when it holds nothing that makes
    // sound, which would otherwise list a silent pad in the drum map.
    it("is false for an empty rack", () => {
      registerDevice("rack", LIVE_API_DEVICE_TYPE_INSTRUMENT, []);

      expect(deviceHasInstrument(deviceApi("rack"))).toBe(false);
    });

    it("is false for a rack holding only effects", () => {
      registerDevice("rack", LIVE_API_DEVICE_TYPE_INSTRUMENT, ["inner"]);
      registerDevice("inner", LIVE_API_DEVICE_TYPE_AUDIO_EFFECT);

      expect(deviceHasInstrument(deviceApi("rack"))).toBe(false);
    });

    it("finds an instrument nested two racks deep", () => {
      registerDevice("outer", LIVE_API_DEVICE_TYPE_INSTRUMENT, ["mid"]);
      registerDevice("mid", LIVE_API_DEVICE_TYPE_INSTRUMENT, ["inner"]);
      registerDevice("inner", LIVE_API_DEVICE_TYPE_INSTRUMENT);

      expect(deviceHasInstrument(deviceApi("outer"))).toBe(true);
    });
  });

  describe("updateDrumPadSoloStates", () => {
    // Helper to create drum pad chain objects
    const drumPad = (
      pitch: string,
      name: string,
      state?: string,
    ): DrumPadInfo =>
      state !== undefined
        ? { note: 36, pitch, name, state }
        : { note: 36, pitch, name };

    it("does nothing when no drum chain is soloed", () => {
      const chains = [drumPad("C3", "Kick"), drumPad("D3", "Snare")];

      updateDrumPadSoloStates(chains);
      expect(chains[0]!.state).toBeUndefined();
      expect(chains[1]!.state).toBeUndefined();
    });

    it("keeps soloed state unchanged and sets others to MUTED_VIA_SOLO", () => {
      const chains = [
        drumPad("C3", "Kick", STATE.SOLOED),
        drumPad("D3", "Snare"),
      ];

      updateDrumPadSoloStates(chains);
      expect(chains[0]!.state).toBe(STATE.SOLOED);
      expect(chains[1]!.state).toBe(STATE.MUTED_VIA_SOLO);
    });

    it("sets muted chains to MUTED_ALSO_VIA_SOLO when another is soloed", () => {
      const chains = [
        drumPad("C3", "Kick", STATE.SOLOED),
        drumPad("D3", "Snare", STATE.MUTED),
      ];

      updateDrumPadSoloStates(chains);
      expect(chains[0]!.state).toBe(STATE.SOLOED);
      expect(chains[1]!.state).toBe(STATE.MUTED_ALSO_VIA_SOLO);
    });
  });

  describe("readMacroVariations", () => {
    it("returns empty object for non-rack device", () => {
      const device = {
        getProperty: () => 0, // can_have_chains = 0
      };

      expect(readMacroVariations(device as unknown as LiveAPI)).toStrictEqual(
        {},
      );
    });

    it("returns empty object for rack with no variations", () => {
      const device = {
        getProperty: (prop: string) => (prop === "can_have_chains" ? 1 : 0),
      };

      expect(readMacroVariations(device as unknown as LiveAPI)).toStrictEqual(
        {},
      );
    });

    it("returns variations object with count and selected", () => {
      const device = {
        getProperty: (prop: string) => {
          switch (prop) {
            case "can_have_chains":
              return 1;
            case "variation_count":
              return 5;
            case "selected_variation_index":
              return 2;
            default:
              return 0;
          }
        },
      };

      expect(readMacroVariations(device as unknown as LiveAPI)).toStrictEqual({
        variations: {
          count: 5,
          selected: 2,
        },
      });
    });

    it("returns macros info when visible macros exist", () => {
      const device = {
        getProperty: (prop: string) => {
          switch (prop) {
            case "can_have_chains":
              return 1;
            case "visible_macro_count":
              return 8;
            case "has_macro_mappings":
              return 1;
            default:
              return 0;
          }
        },
      };

      expect(readMacroVariations(device as unknown as LiveAPI)).toStrictEqual({
        macros: { count: 8, hasMappings: true },
      });
    });

    it("omits macros when visible_macro_count is 0", () => {
      const device = {
        getProperty: (prop: string) => {
          switch (prop) {
            case "can_have_chains":
              return 1;
            default:
              return 0;
          }
        },
      };

      expect(readMacroVariations(device as unknown as LiveAPI)).toStrictEqual(
        {},
      );
    });

    it("returns both variations and macros when both exist", () => {
      const device = {
        getProperty: (prop: string) => {
          switch (prop) {
            case "can_have_chains":
              return 1;
            case "variation_count":
              return 3;
            case "selected_variation_index":
              return 1;
            case "visible_macro_count":
              return 4;
            case "has_macro_mappings":
              return 0;
            default:
              return 0;
          }
        },
      };

      expect(readMacroVariations(device as unknown as LiveAPI)).toStrictEqual({
        variations: { count: 3, selected: 1 },
        macros: { count: 4, hasMappings: false },
      });
    });
  });

  describe("readDeviceParameters", () => {
    // name as a number simulates Live returning an all-digit name as a number
    const mockParam = (id: string, name: string | number) =>
      ({
        id,
        getProperty: (prop: string) =>
          prop === "name" || prop === "original_name" ? name : undefined,
        getName: () => String(name),
      }) as unknown as LiveAPI;

    const mockDeviceWithParams = (params: LiveAPI[]) =>
      ({
        getChildren: (child: string) => (child === "parameters" ? params : []),
      }) as unknown as LiveAPI;

    it("reads basic (id + name only) parameters by default", () => {
      // No options → includeValues defaults false → readParameterBasic, so the
      // result must NOT carry value/min/max fields.
      const device = mockDeviceWithParams([mockParam("p1", "Cutoff")]);

      expect(readDeviceParameters(device).parameters).toStrictEqual([
        { id: "p1", name: "Cutoff" },
      ]);
    });

    it("trims the search term before matching parameter names", () => {
      // A padded search ("  rev  ") must still match "Reverb"; without the trim
      // the padded term would never be a substring of any name.
      const device = mockDeviceWithParams([
        mockParam("p1", "Reverb"),
        mockParam("p2", "Cutoff"),
      ]);

      const result = readDeviceParameters(device, {
        search: "  rev  ",
      }).parameters;

      expect(result).toStrictEqual([{ id: "p1", name: "Reverb" }]);
    });

    it("matches an all-digit param name against a search term", () => {
      // `.toLowerCase()` on that used to throw while filtering by paramSearch.
      const device = mockDeviceWithParams([mockParam("p1", 5678)]);

      const result = readDeviceParameters(device, {
        search: "567",
      }).parameters;

      expect(result).toStrictEqual([{ id: "p1", name: "5678" }]);
    });
  });

  describe("readABCompare", () => {
    it("returns empty object for device without AB support", () => {
      const device = {
        getProperty: () => 0, // can_compare_ab = 0
      };

      expect(readABCompare(device as unknown as LiveAPI)).toStrictEqual({});
    });

    it("returns { abCompare: 'a' } when on preset A", () => {
      const device = {
        getProperty: (prop: string) => {
          switch (prop) {
            case "can_compare_ab":
              return 1;
            case "is_using_compare_preset_b":
              return 0;
            default:
              return 0;
          }
        },
      };

      expect(readABCompare(device as unknown as LiveAPI)).toStrictEqual({
        abCompare: "a",
      });
    });

    it("returns { abCompare: 'b' } when on preset B", () => {
      const device = {
        getProperty: (prop: string) => {
          switch (prop) {
            case "can_compare_ab":
              return 1;
            case "is_using_compare_preset_b":
              return 1;
            default:
              return 0;
          }
        },
      };

      expect(readABCompare(device as unknown as LiveAPI)).toStrictEqual({
        abCompare: "b",
      });
    });
  });
});
