// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

// Embedded in the MPE adapter device's v8.codebox. Turns the device's
// per-pitch parameters ("E3 Bend", "E3 Pressure", "E3 Slide"), which clip
// envelopes automate, into per-note MIDI for the notes passing through.
//
// In:  raw MIDI bytes from midiin. The patcher has is_mpe on, so Live sends
//      each note on its own channel.
// Out: raw MIDI bytes to midiout.
//
// Each value is added to what the clip itself sends for that note, so with
// every parameter at 0 the clip's own messages pass through unchanged.

autowatch = 0;
inlets = 1;
outlets = 1;

const TICK_MS = 10;
const SLIDE_CC = 74;
const KINDS = ["bend", "pressure", "slide"];
const RESTING = { bend: 8192, pressure: 0, slide: 0 };
const TOP = { bend: 16383, pressure: 127, slide: 127 };

// Not named `patcher`: v8 already defines that, and redeclaring it stops the
// script loading.
const host = this.patcher;
const boxes = new Map();

// A parameter's value, by its box's varname. Missing reads as 0.
function param(varname) {
  if (!boxes.has(varname)) boxes.set(varname, host.getnamed(varname));

  const value = boxes.get(varname)?.getvalueof();

  return Number(Array.isArray(value) ? value[0] : value) || 0;
}

// The offset a kind's parameter adds, in MIDI units. Bend is in semitones.
function offset(kind, pitch) {
  const value = param(kind + pitch);

  if (kind !== "bend") return value * 127;

  return (value / Math.max(1, param("bendrange"))) * 8192;
}

// Per channel: what Live last sent, and what this device last sent.
const own = Array.from({ length: 16 }, () => ({ ...RESTING }));
const sent = Array.from({ length: 16 }, () => ({ ...RESTING }));
// channel -> pitch of the note last started there. Kept after its note-off, so
// the offset carries through the release tail until the next note-on.
const notes = new Map();
const ticker = new Task(tick);

ticker.interval = TICK_MS;

function sendBytes(bytes) {
  for (const byte of bytes) outlet(0, byte);
}

function sendKind(channel, kind, value) {
  sent[channel][kind] = value;

  if (kind === "bend") {
    sendBytes([0xe0 | channel, value & 0x7f, value >> 7]);
  } else if (kind === "pressure") {
    sendBytes([0xd0 | channel, value]);
  } else {
    sendBytes([0xb0 | channel, SLIDE_CC, value]);
  }
}

function combined(channel, kind) {
  const pitch = notes.get(channel);
  const value = own[channel][kind] + (pitch == null ? 0 : offset(kind, pitch));

  return Math.max(0, Math.min(TOP[kind], Math.round(value)));
}

function sendChanged(channel) {
  for (const kind of KINDS) {
    const value = combined(channel, kind);

    if (sent[channel][kind] !== value) sendKind(channel, kind, value);
  }
}

function tick() {
  for (const channel of notes.keys()) sendChanged(channel);
}

// Live's own bend, pressure or slide: remembered, then sent with the offset.
function ownKind(channel, kind, value) {
  own[channel][kind] = value;
  sendKind(channel, kind, combined(channel, kind));
}

function complete(bytes) {
  const type = bytes[0] & 0xf0;
  const channel = bytes[0] & 0x0f;

  if (type === 0x90 && bytes[2] > 0) {
    notes.set(channel, bytes[1]);
    // After Live's own reset of the channel, before the note-on.
    sendChanged(channel);

    if (!ticker.running) ticker.repeat();
  } else if (type === 0xe0) {
    return ownKind(channel, "bend", bytes[1] | (bytes[2] << 7));
  } else if (type === 0xd0) {
    return ownKind(channel, "pressure", bytes[1]);
  } else if (type === 0xb0 && bytes[1] === SLIDE_CC) {
    return ownKind(channel, "slide", bytes[2]);
  }

  sendBytes(bytes);
}

let pending = [];
let dataBytes = 0;

function dataLength(status) {
  const type = status & 0xf0;

  if (type === 0xc0 || type === 0xd0) return 1;

  return type === 0xf0 ? 0 : 2;
}

function msg_int(byte) {
  // Realtime, sysex and other system bytes pass straight through.
  if (byte >= 0xf8) return outlet(0, byte);

  if (byte >= 0x80) {
    pending = [byte];
    dataBytes = dataLength(byte);

    if (dataBytes === 0) outlet(0, byte);

    return;
  }

  if (pending.length === 0 || dataBytes === 0) return outlet(0, byte);

  pending.push(byte);

  if (pending.length === dataBytes + 1) {
    complete(pending);
    // Running status: the next data bytes reuse this status byte.
    pending = [pending[0]];
  }
}
