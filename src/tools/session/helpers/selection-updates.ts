// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Codex (OpenAI), Claude (Anthropic)
// SPDX-License-Identifier: MIT

import {
  type TrackPath,
  livePath,
} from "#src/shared/live-api-path-builders.ts";
import { LIVE_API_VIEW_NAMES } from "#src/tools/constants.ts";
import {
  type AnySlotPosition,
  slotLivePath,
} from "#src/tools/shared/clip/slot-contents/slot-position.ts";
import {
  liveVersionAtLeast,
  toLiveApiId,
  toLiveApiView,
} from "#src/tools/shared/helpers/live-api-values.ts";
import { validateIdType } from "#src/tools/shared/validation/id-validation.ts";
import { type Call } from "#src/tools/shared/write-pipeline/write-pipeline-types.ts";

export type TrackCategory = "regular" | "return" | "master";

export interface TrackSelectionResult {
  selectedTrackId?: string;
}

export interface SceneSelectionResult {
  selectedSceneId?: string;
}

interface UpdateTrackSelectionOptions {
  songView: LiveAPI;
  trackId?: string;
  category?: TrackCategory;
  trackIndex?: number;
}

interface UpdateSceneSelectionOptions {
  songView: LiveAPI;
  sceneId?: string;
  sceneIndex?: number;
}

interface UpdateDeviceSelectionOptions {
  songView: LiveAPI;
  deviceId?: string;
  /** The device a path named, resolved while checking the call */
  resolvedDevice?: LiveAPI;
}

interface UpdateHighlightedClipSlotOptions {
  songView: LiveAPI;
  clipSlot?: AnySlotPosition;
}

/**
 * Build track path string based on category and index
 * @param category - Track category ('regular', 'return', or 'master')
 * @param trackIndex - Track index (0-based)
 * @returns Track path string or null if invalid category
 */
export function buildTrackPath(
  category?: string | null,
  trackIndex?: number | null,
): TrackPath | null {
  const finalCategory = category ?? "regular";

  if (finalCategory === "regular") {
    if (trackIndex == null) {
      return null;
    }

    return livePath.track(trackIndex);
  }

  if (finalCategory === "return") {
    if (trackIndex == null) {
      return null;
    }

    return livePath.returnTrack(trackIndex);
  }

  if (finalCategory === "master") {
    return livePath.masterTrack();
  }

  return null;
}

/**
 * Update track selection in Live
 * @param options - Selection parameters
 * @param options.songView - LiveAPI instance for live_set view
 * @param options.trackId - Track ID to select
 * @param options.category - Track category
 * @param options.trackIndex - Track index
 * @returns Selection result with track info
 */
export function updateTrackSelection({
  songView,
  trackId,
  category,
  trackIndex,
}: UpdateTrackSelectionOptions): TrackSelectionResult {
  const result: TrackSelectionResult = {};

  if (trackId != null) {
    const trackAPI = validateIdType(trackId, "track");
    const liveApiTrackId = toLiveApiId(trackAPI.id);

    songView.setProperty("selected_track", liveApiTrackId);
    result.selectedTrackId = liveApiTrackId;
  } else if (category != null || trackIndex != null) {
    const trackPath = buildTrackPath(category, trackIndex);

    if (trackPath) {
      const liveApiTrackId = toLiveApiId(LiveAPI.from(trackPath).id);

      songView.setProperty("selected_track", liveApiTrackId);
      result.selectedTrackId = liveApiTrackId;
    }
  }

  return result;
}

/**
 * Update scene selection in Live
 * @param options - Selection parameters
 * @param options.songView - LiveAPI instance for live_set view
 * @param options.sceneId - Scene ID to select
 * @param options.sceneIndex - Scene index
 * @returns Selection result with scene info
 */
export function updateSceneSelection({
  songView,
  sceneId,
  sceneIndex,
}: UpdateSceneSelectionOptions): SceneSelectionResult {
  const result: SceneSelectionResult = {};

  if (sceneId != null) {
    const sceneAPI = validateIdType(sceneId, "scene");
    const liveApiSceneId = toLiveApiId(sceneAPI.id);

    songView.setProperty("selected_scene", liveApiSceneId);
    result.selectedSceneId = liveApiSceneId;
  } else if (sceneIndex != null) {
    const finalSceneId = toLiveApiId(
      LiveAPI.from(livePath.scene(sceneIndex)).id,
    );

    songView.setProperty("selected_scene", finalSceneId);
    result.selectedSceneId = finalSceneId;
  }

  return result;
}

/**
 * Update device selection in Live
 * @param options - Selection parameters
 * @param options.songView - LiveAPI instance for live_set view
 * @param options.deviceId - Device ID to select
 * @param options.resolvedDevice - The device a path named, already resolved
 * @returns The selected device, or undefined if none was targeted
 */
export function updateDeviceSelection({
  songView,
  deviceId,
  resolvedDevice,
}: UpdateDeviceSelectionOptions): LiveAPI | undefined {
  const device =
    deviceId != null ? validateIdType(deviceId, "device") : resolvedDevice;

  if (device != null) {
    selectDevice(songView, device);
  }

  return device;
}

/**
 * Select a device and show the track it's on. Live's select_device only picks
 * the device within its own track, and leaves another track on screen.
 * @param songView - LiveAPI instance for live_set view
 * @param device - The device to select
 */
export function selectDevice(songView: LiveAPI, device: LiveAPI): void {
  selectOwnerTrack(songView, device);
  songView.call("select_device", toLiveApiId(device.id));
}

/**
 * Where an object's track lives, the way `buildTrackPath` spells it.
 * @param object - A clip, device, or rack target
 * @returns The track's path, or null when the object sits on none
 */
export function ownerTrackPath(object: LiveAPI): TrackPath | null {
  const category = object.category;

  return buildTrackPath(
    category,
    category === "return" ? object.returnTrackIndex : object.trackIndex,
  );
}

/** Live before 12.4 has no `is_editor_open`, and setting it does nothing. */
const PLUGIN_WINDOW_MIN_VERSION = "12.4";

/**
 * Open or close a plug-in's (VST/AU) floating editor window. The `is_editor_open`
 * property is specific to the PluginDevice LOM class (Live 12.4+), so for any
 * other device this skips rather than throwing.
 * @param device - The resolved target device, or undefined if none was targeted
 * @param open - true to open the editor window, false to close it
 * @param call - The call, to warn through when there is no device
 * @returns Whether the property was written, and what the device's entry should
 *   say when it wasn't; with no device there is no entry, so that warns
 */
export function applyPluginEditorWindow(
  device: LiveAPI | undefined,
  open: boolean,
  call: Call,
): { applied: boolean; detail?: string } {
  if (device == null) {
    call.ignored(
      "openPluginWindow",
      "it needs a plug-in device; specify id or path",
    );

    return { applied: false };
  }

  if (device.type !== "PluginDevice") {
    return {
      applied: false,
      detail: "openPluginWindow ignored: not a plug-in (VST/AU)",
    };
  }

  if (!liveVersionAtLeast(PLUGIN_WINDOW_MIN_VERSION)) {
    return {
      applied: false,
      detail: `openPluginWindow ignored: requires Live ${PLUGIN_WINDOW_MIN_VERSION} or later`,
    };
  }

  device.setProperty("is_editor_open", open ? 1 : 0);

  return { applied: true };
}

/**
 * Update highlighted clip slot in Live
 * @param options - Selection parameters
 * @param options.songView - LiveAPI instance for live_set view
 * @param options.clipSlot - Clip slot coordinates
 */
export function updateHighlightedClipSlot({
  songView,
  clipSlot,
}: UpdateHighlightedClipSlotOptions): void {
  if (clipSlot != null) {
    const clipSlotAPI = LiveAPI.from(slotLivePath(clipSlot));

    if (clipSlotAPI.exists()) {
      songView.setProperty(
        "highlighted_clip_slot",
        toLiveApiId(clipSlotAPI.id),
      );
    }
  }
}

interface UpdateClipSlotSelectionOptions {
  songView: LiveAPI;
  clipSlot: AnySlotPosition;
}

/**
 * Highlight a clip slot and select its clip if present
 * @param options - Selection parameters
 * @param options.songView - LiveAPI instance for live_set view
 * @param options.clipSlot - Parsed clip slot coordinates
 * @returns Whether the slot contained a clip
 */
export function updateClipSlotSelection({
  songView,
  clipSlot,
}: UpdateClipSlotSelectionOptions): boolean {
  updateHighlightedClipSlot({ songView, clipSlot });

  const clipSlotAPI = LiveAPI.from(slotLivePath(clipSlot));

  const hasClip = clipSlotAPI.getProperty("has_clip") as number;

  if (!hasClip) {
    return false;
  }

  const clipInSlot = clipSlotAPI.child("clip");

  if (clipInSlot.exists()) {
    songView.setProperty("detail_clip", toLiveApiId(clipInSlot.id));
  }

  return true;
}

interface ApplyDetailViewOptions {
  appView: LiveAPI;
  detailView: "clip" | "device" | "none";
}

/**
 * Apply a detail view change
 * @param options - View parameters
 * @param options.appView - LiveAPI instance for live_app view
 * @param options.detailView - Detail view to show or hide
 */
export function applyDetailView({
  appView,
  detailView,
}: ApplyDetailViewOptions): void {
  if (detailView === "clip") {
    appView.call("focus_view", LIVE_API_VIEW_NAMES.DETAIL_CLIP);
  } else if (detailView === "device") {
    appView.call("focus_view", LIVE_API_VIEW_NAMES.DETAIL_DEVICE_CHAIN);
  } else {
    appView.call("hide_view", LIVE_API_VIEW_NAMES.DETAIL);
  }
}

interface UpdateClipSelectionOptions {
  appView: LiveAPI;
  songView: LiveAPI;
  clipId: string;
  /** Switch to the clip's view (session/arrangement). False when the caller
   * gave an explicit `view` — that wins, so this only selects the clip. */
  switchView: boolean;
}

/**
 * Update clip selection in Live, inferring session/arrangement view from
 * where the clip lives unless the caller already picked a view explicitly.
 * @param options - Selection parameters
 * @param options.appView - LiveAPI instance for live_app view
 * @param options.songView - LiveAPI instance for live_set view
 * @param options.clipId - Clip ID to select
 * @param options.switchView - Whether to switch to the clip's required view
 * @returns The view the clip lives in
 */
export function updateClipSelection({
  appView,
  songView,
  clipId,
  switchView,
}: UpdateClipSelectionOptions): "session" | "arrangement" {
  const clipAPI = validateIdType(clipId, "clip");
  // A return track's clip sits in a slot too, so it is a session clip.
  const returnSlot =
    clipAPI.returnTrackIndex != null && clipAPI.returnClipSlotIndex != null
      ? {
          returnIndex: clipAPI.returnTrackIndex,
          sceneIndex: clipAPI.returnClipSlotIndex,
        }
      : null;
  const regularSlot =
    clipAPI.trackIndex != null && clipAPI.clipSlotIndex != null
      ? { trackIndex: clipAPI.trackIndex, sceneIndex: clipAPI.clipSlotIndex }
      : null;
  const slot = returnSlot ?? regularSlot;
  const isSessionClip = slot != null;
  const requiredView = isSessionClip ? "session" : "arrangement";

  // Live API ignores a detail_clip set if in the wrong view.
  if (switchView) {
    appView.call("show_view", toLiveApiView(requiredView));
  }

  // Setting detail_clip moves Live to an arrangement clip's track without
  // updating selected_track, and Live then ignores a later write that names the
  // track selected before. A session clip's slot updates it below.
  if (slot == null) {
    selectOwnerTrack(songView, clipAPI);
  }

  songView.setProperty("detail_clip", toLiveApiId(clipAPI.id));

  // For session clips, also highlight the clip slot
  if (slot != null) {
    updateHighlightedClipSlot({ songView, clipSlot: slot });
  }

  return requiredView;
}

/**
 * Select the track an object sits on.
 * @param songView - LiveAPI instance for live_set view
 * @param object - A clip or device
 */
function selectOwnerTrack(songView: LiveAPI, object: LiveAPI): void {
  const trackPath = ownerTrackPath(object);

  if (trackPath != null) {
    songView.setProperty(
      "selected_track",
      toLiveApiId(LiveAPI.from(trackPath).id),
    );
  }
}
