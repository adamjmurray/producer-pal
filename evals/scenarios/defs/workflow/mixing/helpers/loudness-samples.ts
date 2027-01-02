// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { type Client } from "@modelcontextprotocol/sdk/client/index.js";
import { TOOLS } from "#evals/shared/tool-names.ts";
import { setupCall as call } from "../analyzer-checks.ts";
import { removeDevices } from "./measured-take.ts";
import { type Frame, writeWav } from "./wav-file.ts";

// Two bars at 120 BPM.
const SECONDS = 4;

/**
 * Write two sustained parts that measure one way and sound the other: the dark
 * one has the higher peak and the more energy, the bright one sounds about
 * 3 LU louder, since hearing is keenest at 2-5 kHz.
 * @returns The files' paths
 */
export function writeLoudnessSamples(): { dark: string; bright: string } {
  return {
    dark: writeWav("bassoon-take.wav", SECONDS, (t) => both(darkAt(t))),
    bright: writeWav("violins-take.wav", SECONDS, (t) => both(brightAt(t))),
  };
}

/**
 * Add a looping "Bassoon" and a "Violins" audio track at the end of the Set,
 * from {@link writeLoudnessSamples}, with no other devices on them.
 * @param client - The MCP client
 * @param paths - Where the two tracks land: Bassoon, then Violins
 * @param analyzers - Put a PPal Analyzer on each
 */
export async function addLoudnessTracks(
  client: Client,
  paths: [bassoon: string, violins: string],
  analyzers = false,
): Promise<void> {
  const { dark, bright } = writeLoudnessSamples();

  for (const [name, path, file] of [
    ["Bassoon", paths[0], dark],
    ["Violins", paths[1], bright],
  ] as const) {
    await call(client, TOOLS.createTrack, { type: "audio", name });
    await removeDevices(client, path);
    await call(client, TOOLS.createClip, {
      path: `${path}/s0`,
      sampleFile: file,
      warping: false,
    });
    await call(client, TOOLS.updateClip, { path: `${path}/s0`, looping: true });

    if (analyzers) {
      await call(client, TOOLS.createDevice, {
        deviceName: "PPal Analyzer",
        path: `${path}/d+`,
      });
    }
  }
}

function both(sample: number): Frame {
  return [sample, sample];
}

// A low A with soft overtones. Peaks near -11 dBFS.
function darkAt(t: number): number {
  let sum = 0;

  for (let n = 1; n <= 4; n++) {
    sum += Math.sin(2 * Math.PI * 55 * n * t) / (n * n);
  }

  return 0.22 * sum;
}

// A high F with one overtone. Peaks near -15 dBFS.
function brightAt(t: number): number {
  const hz = 2793.83;

  return (
    0.14 *
    (Math.sin(2 * Math.PI * hz * t) + 0.3 * Math.sin(2 * Math.PI * 2 * hz * t))
  );
}
