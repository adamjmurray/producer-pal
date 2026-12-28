#!/usr/bin/env node
// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

/**
 * live.drop probe: show that a Max for Live device can decrypt Ableton's own
 * AIFF (AIFF-C of type `able`, most factory samples) and write it as WAV.
 *
 * `set <path>` into `live.drop` outputs a temp name that only Max objects can
 * open. `buffer~` loads it and writes the WAV. The design this supports is in
 * dev/tools/encrypted-aiff-sample-audio.md.
 *
 * Usage: run it with no arguments to list the commands, then:
 *   1. Build the device into the User Library's
 *      `Presets/Audio Effects/Max Audio Effect/`.
 *   2. Load it in Live. With the Producer Pal remote script, by file name:
 *      curl -X POST localhost:3349/load \
 *        -d '{"type":"mfl-device","name":"Live Drop Probe"}'
 *      Load only one, since the ports are fixed.
 *   3. Run decode or lifetime. Use a new file to time a first decode, in case
 *      Live cached the last one.
 *   4. Remove the device from the Set and delete the .amxd.
 */

import dgram from "node:dgram";
import { EventEmitter, once } from "node:events";
import { existsSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { parseArgs } from "node:util";
import {
  type Box,
  buildGeneratedDevice,
  deviceLabel,
  newObject,
  patchCord,
  v8CodeBox,
} from "../live-api/devices/generated-device.ts";

const USAGE = `Usage: node scripts/probes/live-drop-probe.ts <command>

  build <out.amxd> [--hidden]
      Write the probe device. --hidden hides live.drop and keeps it off the
      device face.

  decode <file.aif> [out.wav] [samptype]
      Decrypt a file and time each step. With out.wav, also write it. samptype
      is a buffer~ sample type, e.g. int24; without it, buffer~ keeps the one
      it has.

  lifetime <a.aif> <b.aif> [hold-seconds]
      Check when a temp name stops working: after another file replaces it,
      while live.drop still holds it, and after a clear.

Lines starting with "max:" are from the Max console, from any device.`;

/** UDP port the probe device listens on. */
const DEVICE_PORT = 39556;

/** UDP port the probe device replies to. */
const REPLY_PORT = 39555;

const BUFFER = "ldprobe";

// One route outlet each, in this order. /bang and /decodemode reach live.drop
// for trying it by hand; the CLI doesn't send them.
const ROUTES = [
  "/set",
  "/bang",
  "/decodemode",
  "/read",
  "/stat",
  "/write",
  "/buf",
  "/drop",
];

const STAT_CODE = `function bang() {
  var b = new Buffer("${BUFFER}");
  var frames = b.framecount();
  var len = Math.min(frames, 200000);
  var samples = len > 0 ? b.peek(1, 0, len) : [];
  var peak = 0;
  var sum = 0;
  for (var i = 0; i < len; i++) {
    peak = Math.max(peak, Math.abs(samples[i]));
    sum += samples[i] * samples[i];
  }
  outlet(0, "/stat", frames, b.channelcount(), peak, len > 0 ? Math.sqrt(sum / len) : 0);
}`;

/** Long enough for a file of 100 MB or more. */
const REPLY_TIMEOUT_MS = 60_000;

/** How long to wait before calling a temp name dead. */
const DEAD_NAME_TIMEOUT_MS = 3000;

/** For messages Max doesn't answer. */
const SETTLE_MS = 200;

type OscValue = string | number;

/** Sends OSC messages to the probe device and waits for its replies. */
class ProbeLink {
  readonly #socket = dgram.createSocket("udp4");
  readonly #replies = new EventEmitter();

  async open(): Promise<void> {
    this.#socket.on("message", (message) => {
      const [address, ...values] = decodeOsc(message);

      if (address === "/msg") {
        console.log(`max: ${values.join(" ")}`);
      } else {
        this.#replies.emit(String(address), values);
      }
    });
    this.#socket.bind(REPLY_PORT, "127.0.0.1");
    await once(this.#socket, "listening");
  }

  close(): void {
    this.#socket.close();
  }

  send(address: string, ...args: string[]): void {
    const typeTags = `,${"s".repeat(args.length)}`;

    this.#socket.send(
      Buffer.concat([address, typeTags, ...args].map(oscString)),
      DEVICE_PORT,
      "127.0.0.1",
    );
  }

  /**
   * Send a message and wait for the reply it causes.
   * @param replyAddress - Address of the reply
   * @param timeoutMs - How long to wait
   * @param message - Address and arguments to send
   * @returns The reply's values, or null if none came
   */
  async request(
    replyAddress: string,
    timeoutMs: number,
    ...message: [string, ...string[]]
  ): Promise<OscValue[] | null> {
    const signal = AbortSignal.timeout(timeoutMs);
    const reply = once(this.#replies, replyAddress, { signal });

    this.send(...message);

    try {
      const [values] = (await reply) as [OscValue[]];

      return values;
    } catch (error) {
      if (signal.aborted) {
        return null;
      }

      throw error;
    }
  }
}

/**
 * @param text - The string to encode
 * @returns It as an OSC string: null-terminated, padded to 4 bytes
 */
function oscString(text: string): Buffer {
  const bytes = Buffer.from(text, "utf8");

  return Buffer.concat([bytes, Buffer.alloc(4 - (bytes.length % 4))]);
}

/**
 * @param message - One OSC message
 * @returns Its address, then its values
 */
function decodeOsc(message: Buffer): OscValue[] {
  let position = 0;

  const readString = (): string => {
    const end = message.indexOf(0, position);
    const text = message.toString("utf8", position, end);

    position = (end + 4) & ~3;

    return text;
  };

  const values: OscValue[] = [readString()];

  for (const tag of readString().slice(1)) {
    if (tag === "s") {
      values.push(readString());
    } else {
      values.push(
        tag === "f"
          ? message.readFloatBE(position)
          : message.readInt32BE(position),
      );
      position += 4;
    }
  }

  return values;
}

/**
 * Give live.drop a file.
 * @param link - Link to the device
 * @param file - Absolute path
 * @returns The temp name live.drop answered with
 */
async function dropFile(link: ProbeLink, file: string): Promise<string> {
  const reply = await link.request("/left", REPLY_TIMEOUT_MS, "/set", file);

  if (reply?.[0] == null) {
    throw new Error("No answer from live.drop. Is the probe device loaded?");
  }

  return String(reply[0]);
}

/**
 * Decrypt a file, print what buffer~ got, and optionally write it as WAV.
 * @param link - Link to the device
 * @param file - Absolute path of the source
 * @param out - Absolute path of the WAV to write, if any
 * @param sampleType - buffer~ sample type for the WAV
 */
async function decode(
  link: ProbeLink,
  file: string,
  out: string | undefined,
  sampleType: string | undefined,
): Promise<void> {
  // Max would overwrite it, and it could be the source.
  if (out != null && existsSync(out)) {
    throw new Error(`Already exists: ${out}`);
  }

  console.log(`source: ${megabytes(file)}`);

  let started = performance.now();
  const tempName = await dropFile(link, file);

  console.log(`set: ${elapsed(started)}, temp name ${tempName}`);
  await sleep(SETTLE_MS);

  started = performance.now();

  if (!(await loadBuffer(link, tempName, REPLY_TIMEOUT_MS))) {
    throw new Error("buffer~ didn't load the temp name");
  }

  console.log(`read: ${elapsed(started)}`);

  const stat = await link.request("/stat", REPLY_TIMEOUT_MS, "/stat");

  if (stat == null) {
    throw new Error("No answer to /stat");
  }

  const [frames, channels, peak, rms] = stat;

  // Still-encrypted audio would look like loud noise: high peak, high RMS.
  console.log(
    `buffer: ${frames} frames, ${channels} channels, ` +
      `peak ${peak}, RMS ${rms} (start of channel 1)`,
  );

  if (out == null) {
    return;
  }

  if (sampleType != null) {
    link.send("/buf", "samptype", sampleType);
    await sleep(SETTLE_MS);
  }

  started = performance.now();
  await link.request("/bufdone", REPLY_TIMEOUT_MS, "/write", out);
  console.log(`write: ${elapsed(started)}`);
  await sleep(SETTLE_MS);

  if (!existsSync(out)) {
    throw new Error(`buffer~ didn't write ${out}`);
  }

  console.log(`wav: ${megabytes(out)}, ${describeWav(out)}`);
}

/**
 * Check when a temp name stops working.
 * @param link - Link to the device
 * @param first - Absolute path of a file to replace, then to clear
 * @param second - Absolute path of a file for live.drop to hold
 * @param holdSeconds - How long to hold it before loading it
 */
async function checkLifetime(
  link: ProbeLink,
  first: string,
  second: string,
  holdSeconds: number,
): Promise<void> {
  const report = async (label: string, tempName: string): Promise<void> => {
    const loaded = await loadBuffer(link, tempName, DEAD_NAME_TIMEOUT_MS);

    console.log(`${label}: ${loaded ? "loaded" : "NOT loaded"}`);
  };

  for (const file of [first, second]) {
    statSync(file);
  }

  const replaced = await dropFile(link, first);
  const held = await dropFile(link, second);

  await report("replaced by another file", replaced);
  await sleep(holdSeconds * 1000);
  await report(`held for ${holdSeconds} s`, held);

  const cleared = await dropFile(link, first);

  link.send("/drop", "clear");
  await sleep(SETTLE_MS);
  await report("cleared", cleared);
}

/**
 * @param link - Link to the device
 * @param tempName - Name from live.drop
 * @param timeoutMs - How long to wait for buffer~
 * @returns Whether buffer~ loaded it
 */
async function loadBuffer(
  link: ProbeLink,
  tempName: string,
  timeoutMs: number,
): Promise<boolean> {
  return (await link.request("/bufdone", timeoutMs, "/read", tempName)) != null;
}

/**
 * @param file - Path of a WAV file
 * @returns Its format, and for 24-bit whether the low byte is really used
 */
function describeWav(file: string): string {
  const wav = readFileSync(file);
  const format = wav.indexOf("fmt ") + 8;
  const data = wav.indexOf("data", format) + 8;
  const channels = wav.readUInt16LE(format + 2);
  const bits = wav.readUInt16LE(format + 14);
  const dataSize = wav.readUInt32LE(data - 4);
  const frames = dataSize / channels / (bits / 8);
  const summary =
    `format tag ${wav.readUInt16LE(format)}, ${bits}-bit, ` +
    `${channels} channels, ${wav.readUInt32LE(format + 4)} Hz, ${frames} frames`;

  if (bits !== 24) {
    return summary;
  }

  let used = 0;

  // 16-bit audio padded to 24 bits has a zero low byte in every sample.
  for (let i = data; i < data + dataSize; i += 3) {
    if (wav[i] !== 0) {
      used++;
    }
  }

  return `${summary}, low byte used in ${used} of ${dataSize / 3} samples`;
}

/**
 * @param file - Path of a file
 * @returns Its size
 */
function megabytes(file: string): string {
  return `${(statSync(file).size / 1e6).toFixed(1)} MB`;
}

/**
 * @param started - A `performance.now()` reading
 * @returns The time since then
 */
function elapsed(started: number): string {
  return `${(performance.now() - started).toFixed(0)} ms`;
}

/**
 * Build the probe device: an audio effect that passes UDP messages to
 * `live.drop` and `buffer~`, and sends back their output and the Max console.
 *
 * @param hidden - Hide `live.drop` and keep it off the device face
 * @returns The .amxd file
 */
function buildDevice(hidden: boolean): Buffer {
  const boxes = [
    newObject("in", `udpreceive ${DEVICE_PORT}`, 1, 1, [20, 20]),
    newObject("rt", `route ${ROUTES.join(" ")}`, 1, 9, [20, 50]),
    newObject("pset", "prepend set", 1, 1, [20, 80]),
    newObject("pdec", "prepend decodemode", 1, 1, [240, 80]),
    dropBox(hidden),
    newObject("pread", "prepend replace", 1, 1, [460, 20]),
    newObject("pwrite", "prepend writewave", 1, 1, [680, 20]),
    newObject("buf", `buffer~ ${BUFFER}`, 1, 2, [460, 50], ["float", "bang"]),
    newObject("pdone", "prepend /bufdone", 1, 1, [460, 80]),
    v8CodeBox("stat", STAT_CODE, [900, 50]),
    newObject("pl", "prepend /left", 1, 1, [20, 180]),
    newObject("pr", "prepend /right", 1, 1, [240, 180]),
    newObject("con", "console", 1, 3, [460, 120], ["", "", "int"]),
    newObject("smsg", "tosymbol", 1, 1, [460, 150]),
    newObject("pmsg", "prepend /msg", 1, 1, [460, 180]),
    newObject("udp", `udpsend 127.0.0.1 ${REPLY_PORT}`, 1, 0, [20, 220]),
    deviceLabel("Live Drop Probe"),
  ];
  const lines = [
    patchCord("in", "rt"),
    routeCord("/set", "pset"),
    patchCord("pset", "drop"),
    routeCord("/bang", "drop"),
    routeCord("/decodemode", "pdec"),
    patchCord("pdec", "drop"),
    routeCord("/read", "pread"),
    patchCord("pread", "buf"),
    routeCord("/stat", "stat"),
    routeCord("/write", "pwrite"),
    patchCord("pwrite", "buf"),
    routeCord("/buf", "buf"),
    routeCord("/drop", "drop"),
    patchCord("drop", "pl", 0),
    patchCord("drop", "pr", 1),
    patchCord("buf", "pdone", 1),
    patchCord("con", "smsg", 1),
    patchCord("smsg", "pmsg"),
    ...["pl", "pr", "pdone", "stat", "pmsg"].map((id) => patchCord(id, "udp")),
  ];

  return buildGeneratedDevice({ type: "aaaa", boxes, lines });
}

/**
 * @param hidden - Hide it and keep it off the device face
 * @returns The live.drop box
 */
function dropBox(hidden: boolean): Box {
  return {
    id: "drop",
    maxclass: "live.drop",
    varname: "drop",
    numinlets: 1,
    numoutlets: 2,
    outlettype: ["", ""],
    parameter_enable: 1,
    patching_rect: [20, 120, 150, 40],
    ...(hidden
      ? { hidden: 1 }
      : { presentation: 1, presentation_rect: [8, 32, 150, 40] }),
    saved_attribute_attributes: {
      valueof: {
        parameter_longname: "drop",
        parameter_shortname: "drop",
        parameter_type: 4,
      },
    },
  };
}

/**
 * @param route - The message address
 * @param to - Destination box id
 * @returns A cord from that address's outlet
 */
function routeCord(route: string, to: string): Box {
  return patchCord("rt", to, ROUTES.indexOf(route));
}

/**
 * Run a command that talks to the device, then close the link so the process
 * can exit.
 * @param command - The command to run
 */
async function withLink(
  command: (link: ProbeLink) => Promise<void>,
): Promise<void> {
  const link = new ProbeLink();

  await link.open();

  try {
    await command(link);
  } finally {
    link.close();
  }
}

const { values: options, positionals } = parseArgs({
  allowPositionals: true,
  options: { hidden: { type: "boolean", default: false } },
});
const [command, first, second, third] = positionals;
const holdSeconds = Number(third ?? 0);

if (command === "build" && first != null) {
  writeFileSync(first, buildDevice(options.hidden));
  console.log(`Wrote ${resolve(first)}`);
} else if (command === "decode" && first != null) {
  const out = second == null ? undefined : resolve(second);

  await withLink((link) => decode(link, resolve(first), out, third));
} else if (
  command === "lifetime" &&
  first != null &&
  second != null &&
  holdSeconds >= 0
) {
  await withLink((link) =>
    checkLifetime(link, resolve(first), resolve(second), holdSeconds),
  );
} else {
  console.error(USAGE);
  process.exitCode = 1;
}
