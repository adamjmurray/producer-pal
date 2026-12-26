// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { probePluginHost } from "#src/live-api-adapter/protocols/plugin-host-v8-protocol.ts";
import { livePath } from "#src/shared/live-api-path-builders.ts";
import { idOrPathRequired } from "#src/tools/shared/validation/id-validation.ts";
import {
  namedTargets,
  targetObject,
} from "#src/tools/shared/validation/lists/named-targets.ts";
import { objectPathForApi } from "#src/tools/shared/validation/object-path-for-api.ts";
import { trackIdAtPath } from "#src/tools/shared/validation/path-target-lookup.ts";
import { type AppliedTarget } from "#src/tools/shared/write-pipeline/write-pipeline-types.ts";

const MAX_INPUTS_ERROR = "Choose up to three tracks plus Main";

type Tap = "pre-fx" | "post-fx" | "post-mixer" | "main";
export interface ListenSource {
  id: string;
  path: string;
  name: string;
  tap: Tap;
}

export interface SourceArgs {
  path?: string;
  id?: string;
  tap?: Tap;
  expectedIds?: string[];
}

/**
 * Resolve every tap in Producer Pal before yielding to the other device.
 * @param args - Sources in the requested pass
 * @returns One target per stereo pair in caller order
 */
export function listenSources(args: SourceArgs): AppliedTarget<ListenSource>[] {
  const names = namedTargets(args);

  if (names.length === 0) {
    throw new Error(idOrPathRequired("track"));
  }

  if (names.length > 4) {
    throw new Error(MAX_INPUTS_ERROR);
  }

  const seen = new Set<string>();
  const targets = names.map((named) => {
    const track = targetObject(named, "track", trackIdAtPath);
    const path = objectPathForApi(track);

    if (path == null) {
      throw new Error(`Cannot address track ${named.value}`);
    }

    if (seen.has(track.id)) {
      throw new Error(`Track ${path} was named twice`);
    }

    seen.add(track.id);
    const tap = path === "mt" ? "main" : (args.tap ?? "post-fx");

    if (path !== "mt" && tap === "main") {
      throw new Error("Only Main supports the main tap");
    }

    if (path !== "mt" && !track.getProperty("has_audio_output")) {
      throw new Error(`${path} has no audio output`);
    }

    if (tap === "pre-fx" && !track.getProperty("has_audio_input")) {
      throw new Error(`${path} has no audio input for pre-fx`);
    }

    return {
      named,
      key: track.id,
      data: { id: track.id, path, name: track.getName(), tap },
    };
  });

  const tracks = targets.filter(({ data }) => data.path !== "mt");

  if (tracks.length > 3) {
    throw new Error(MAX_INPUTS_ERROR);
  }

  if (tracks.length === 0 && args.tap != null && args.tap !== "main") {
    throw new Error("Main only supports the main tap");
  }

  const ids = args.expectedIds;

  if (
    ids != null &&
    (ids.length !== targets.length ||
      targets.some(({ key }, i) => key !== ids[i]))
  ) {
    throw new Error("Capture sources changed since the last pass");
  }

  return targets;
}

/**
 * Probe only top-level Max audio effects. Display names can be changed.
 * @returns The one capture device's bus address
 */
export function captureDeviceId(): string {
  const main = LiveAPI.from(livePath.masterTrack());
  const found: string[] = [];

  for (const id of main.getChildIds("devices")) {
    const device = LiveAPI.from(id);

    if (device.getProperty("class_name") !== "MxDeviceAudioEffect") {
      continue;
    }

    const reply = probePluginHost(device.id, "capture_info");

    if (reply?.success === true && reply.capture === true) {
      found.push(device.id);
    }
  }

  if (found.length !== 1) {
    throw new Error("Place exactly one PPal Capture device on Main");
  }

  return found[0] as string;
}
