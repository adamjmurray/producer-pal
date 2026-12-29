// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

/**
 * What the call names a setting.
 * @param setting - Its Live API name
 * @returns The param, or the setting's own name when they are the same
 */
export function paramFor(setting: string): string {
  return SETTING_PARAMS[setting] ?? setting;
}

// --- Helpers below main export ---

/** What the call names each setting the remote script carries. */
const SETTING_PARAMS: Record<string, string> = {
  volume: "gainDb",
  panning: "pan",
  panning_mode: "panningMode",
  left_split_stereo: "leftPan",
  right_split_stereo: "rightPan",
  crossfade_assign: "crossfader assignment",
  current_monitoring_state: "monitoringState",
  input_routing_type: "inputRoutingType",
  input_routing_channel: "inputRoutingChannel",
  output_routing_type: "outputRoutingType",
  output_routing_channel: "outputRoutingChannel",
};
