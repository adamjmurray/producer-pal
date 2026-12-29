// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { type TrackToDrumRackResult } from "#src/tools/shared/remote-script/device-conversions/device-conversions-contract.ts";
import { lostRoutingChannels } from "./lost-routing-channels.ts";

/**
 * Say that Live removed a converted track, and what of it isn't on the new one.
 * Call it once the call's own values are written to the new track: it waits for
 * Live to settle the routing channels, and a write after that wait would be an
 * undo step of its own.
 * @param made - The new track
 * @param result - What the remote script answered
 * @param own - The call's own values that the new track took, keyed by param
 *   name. A param in it needs no carrying.
 * @returns The detail
 */
export async function removedSourceDetail(
  made: LiveAPI,
  result: TrackToDrumRackResult,
  own: Record<string, unknown>,
): Promise<string> {
  const removed = "the track had no clips, so Live removed it: its devices";

  // An older remote script carries nothing.
  if (result.not_carried == null) {
    return `${removed} and name are on the new track, but not its mixer, routing or monitoring, apart from what this call set`;
  }

  const channels = channelsWanted(result.routing_channels ?? {}, own);
  const settings = result.not_carried.filter(
    // The call may have written only some of the sends.
    (setting) => setting === "sends" || own[paramFor(setting)] == null,
  );
  // Routings go with their value: the source is gone, so nothing else has it.
  const values = { ...result.lost_routing_types, ...channels };
  const lost = [
    ...settings,
    ...(await lostRoutingChannels(made, channels)),
  ].map((setting) =>
    values[setting] == null
      ? paramFor(setting)
      : `${paramFor(setting)} "${values[setting]}"`,
  );
  const except = lost.length === 0 ? "" : `, except ${lost.join(", ")}`;

  return `${removed}, name, mixer, routing and monitoring are on the new track${except}${automationDetail(result.automation_lost)}`;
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

/**
 * What the call names a setting.
 * @param setting - Its Live API name
 * @returns The param, or the setting's own name when they are the same
 */
function paramFor(setting: string): string {
  return SETTING_PARAMS[setting] ?? setting;
}

/**
 * The channels the new track should end up on: the source's, but the call's own
 * where it names one. That one can be lost too, when Live refreshes the
 * channels after the write.
 * @param channels - The source's channel names, by Live routing property
 * @param own - The call's own values that the new track took
 * @returns The channel names, by Live routing property
 */
function channelsWanted(
  channels: Record<string, string>,
  own: Record<string, unknown>,
): Record<string, string> {
  const wanted: Record<string, string> = {};

  for (const [property, name] of Object.entries(channels)) {
    const channel = own[paramFor(property)];

    if (channel == null) {
      // A channel of the type the call replaced means nothing on its own type.
      if (own[paramFor(property.replace("_channel", "_type"))] == null) {
        wanted[property] = name;
      }
    } else {
      // An identifier isn't a name to compare.
      wanted[property] =
        typeof channel === "string" && Number.isNaN(Number(channel))
          ? channel
          : name;
    }
  }

  return wanted;
}

/**
 * Say what became of the removed track's mixer automation.
 * @param lost - Whether it had any, or null when Live couldn't say
 * @returns The end of the detail, empty when there was none
 */
function automationDetail(lost: boolean | null | undefined): string {
  if (lost == null) {
    return "; mixer automation, if it had any, is gone";
  }

  return lost ? "; its mixer automation is gone" : "";
}
