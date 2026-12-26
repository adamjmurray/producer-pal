// Arrangement automation lanes of a Set, for read-als.mjs.
//
// Live keeps each lane on the track that owns the parameter, as timed events
// pointing at the parameter's AutomationTarget id. The main track's lanes hold
// the tempo and time signature.

import {
  child,
  children,
  iterate,
  setUnique,
  text,
  value,
} from "./als-xml.mjs";

// Live writes the value a lane has before its first point as an event this far
// in the past.
const BEFORE_EVERYTHING = -63072000;
// The bottom of Live's volume fader and sends, which Live shows as -inf.
const SILENCE_GAIN = 0.0003162277571;

const MAX_POINTS_PER_LANE = 100;
// Across all lanes of a Set, unless one lane is allowed more.
const MAX_POINTS_PER_SET = 2000;

const SIGNATURE = "Time Signature";
const MIXER_NAMES = {
  CrossFade: "Crossfader",
  On: "Mixer On",
  Panorama: "Pan",
  TimeSignature: SIGNATURE,
};
// Elements that can hold copies of a device, not the device itself.
const SKIP_TAGS = new Set(["LastPresetRef", "SourceContext"]);
const CHAIN_LISTS = new Set(["Branches", "ReturnBranches"]);
const CURVE_ATTRS = [
  "CurveControl1X",
  "CurveControl1Y",
  "CurveControl2X",
  "CurveControl2Y",
];

/**
 * Prepares to read the automation of a Set's tracks. The returned function
 * shares one point budget, so call it once per track.
 * @param {object} mainTrack - The main track's node
 * @param {object[]} tracks - The other tracks' nodes
 * @param {{ bars?: string, maxPoints?: number }} options
 * @returns {(track: object) => object[]} Reads one track's lanes
 */
export function automationReader(mainTrack, tracks, options) {
  const meter = meterMap(mainTrack);
  const bars = parseBars(options.bars);
  const perLane = options.maxPoints ?? MAX_POINTS_PER_LANE;
  if (!Number.isInteger(perLane) || perLane < 1) {
    throw new Error("maxPoints must be a whole number, 1 or more");
  }
  const context = {
    meter,
    // A point a hair before a bar line prints as that line, so it counts as on it.
    from: bars ? meter.barStart(bars.first) - 1e-6 : 0,
    to: bars ? meter.barStart(bars.last + 1) - 1e-6 : Infinity,
    perLane,
    left: Math.max(MAX_POINTS_PER_SET, perLane),
    returnNames: tracks
      .filter((t) => t.tag === "ReturnTrack")
      .map((t) => text(t, "Name", "EffectiveName")),
  };
  return (track) => readLanes(track, context);
}

// Live stores a time signature as denominatorIndex * 99 + numerator - 1, where
// the denominator is 2 ** denominatorIndex. 201 is 4/4.
export function decodeTimeSignature(encoded) {
  if (typeof encoded !== "number") {
    return undefined;
  }
  const numerator = (encoded % 99) + 1;
  const denominator = 2 ** Math.floor(encoded / 99);
  return `${numerator}/${denominator}`;
}

function parseBars(bars) {
  if (bars == null) {
    return undefined;
  }
  const match = /^(\d+)(?:-(\d+))?$/.exec(bars.trim());
  const first = Number(match?.[1]);
  const last = Number(match?.[2] ?? first);
  if (!(first >= 1 && last >= first)) {
    throw new Error(
      `Invalid bars "${bars}". Use a bar or bars, like 9 or 9-16`,
    );
  }
  return { first, last };
}

// ---------------------------------------------------------------------------
// Bar numbers. Events are timed in quarter notes; bars follow the Set's time
// signature changes, and beats count in the signature's denominator.

function meterMap(mainTrack) {
  const signature = child(mainTrack, "DeviceChain", "Mixer", "TimeSignature");
  const target = Number(child(signature, "AutomationTarget")?.attrs.Id);
  const envelope = children(mainTrack, "AutomationEnvelopes", "Envelopes").find(
    (e) => value(e, "EnvelopeTarget", "PointeeId") === target,
  );
  const events = envelope ? eventsOf(envelope) : [];
  // A lane overrides the stored value, so only one of the two can be trusted.
  const opening = envelope
    ? events.findLast((e) => e.time <= 0)?.value
    : value(signature, "Manual");
  if (opening == null) {
    throw new Error(
      "Can't number bars: the file doesn't say the opening time signature",
    );
  }

  const segments = [{ beat: 0, bar: 1, ...meterOf(opening) }];
  for (const event of events.filter((e) => e.time > 0)) {
    const last = segments.at(-1);
    const bar =
      last.bar + Math.ceil((event.time - last.beat) / last.length - 1e-6);
    segments.push({ beat: event.time, bar, ...meterOf(event.value) });
  }

  return {
    barStart(bar) {
      const segment = segments.findLast((s) => s.bar <= bar);
      return segment.beat + (bar - segment.bar) * segment.length;
    },
    position(time) {
      // A point before the song starts counts in the opening meter.
      const segment =
        segments.findLast((s) => s.beat <= time + 1e-6) ?? segments[0];
      // Round before splitting into bar and beat, so a beat never reads as one
      // past the end of its bar.
      const beats = round((time - segment.beat) * segment.unit, 3);
      const bar = Math.floor(beats / segment.numerator);
      const beat = round(beats - bar * segment.numerator + 1, 3);
      return `${segment.bar + bar}|${beat}`;
    },
  };
}

// numerator, beats per quarter note, and the bar's length in quarter notes
function meterOf(encoded) {
  const [numerator, denominator] = decodeTimeSignature(encoded)
    .split("/")
    .map(Number);
  return {
    numerator,
    unit: denominator / 4,
    length: (numerator * 4) / denominator,
  };
}

// ---------------------------------------------------------------------------
// Lanes

// In time order. Two events at one time are a jump, and keep their file order.
function eventsOf(envelope) {
  return children(envelope, "Automation", "Events")
    .map((e) => ({
      time: Number(e.attrs.Time),
      // Switches store true or false; everything else is a number.
      value: /^(true|false)$/.test(e.attrs.Value)
        ? e.attrs.Value === "true"
        : Number(e.attrs.Value),
      stepped: e.tag !== "FloatEvent",
      ...(e.attrs.CurveControl1X != null && {
        curve: CURVE_ATTRS.map((name) => Number(e.attrs[name])),
      }),
    }))
    .sort((a, b) => a.time - b.time);
}

function readLanes(track, context) {
  const envelopes = children(track, "AutomationEnvelopes", "Envelopes");
  if (envelopes.length === 0) {
    return [];
  }
  const parameters = nameParameters(track, context);

  return envelopes.flatMap((envelope) => {
    const target = value(envelope, "EnvelopeTarget", "PointeeId");
    const events = eventsOf(envelope);
    const points = events.filter((e) => e.time > BEFORE_EVERYTHING);
    // No points: Live only stores the value here (every Set's tempo does).
    if (points.length === 0) {
      return [];
    }
    const parameter = parameters.get(target) ?? {
      parameter: `unknown parameter (target ${target})`,
    };
    const lane = {
      stepped: events[0].stepped,
      opening: events.findLast((e) => e.time <= BEFORE_EVERYTHING),
      points,
    };
    return [readLane(parameter, lane, context)];
  });
}

function readLane({ kind, ...parameter }, lane, context) {
  const { from, to, meter } = context;
  // A stepped lane changes with two events at one time, old value then new.
  // Only the new one is a change; a ramp needs both.
  const points = lane.stepped
    ? lane.points.filter((e, i) => lane.points[i + 1]?.time !== e.time)
    : lane.points;
  const show = (v) => displayValue(v, kind);
  const point = (e) => ({
    at: meter.position(e.time),
    value: show(e.value),
    ...(e.curve && { curve: e.curve.map((c) => round(c, 4)) }),
  });
  const inRange = points.filter((e) => e.time >= from && e.time < to);
  const earlier = points.findLast((e) => e.time < from);
  const next = points.find((e) => e.time >= to);
  const shown = inRange.slice(0, Math.min(context.perLane, context.left));
  context.left -= shown.length;

  return {
    ...parameter,
    ...(lane.stepped && { stepped: true }),
    before: earlier
      ? point(earlier)
      : { value: lane.opening ? show(lane.opening.value) : "unknown" },
    points: shown.map(point),
    ...(shown.length < inRange.length && {
      omitted: summarize(inRange, shown.length, meter, show),
    }),
    ...(next && { next: point(next) }),
  };
}

// What was left out: how many, where to carry on, and the values' extent.
function summarize(inRange, shownCount, meter, show) {
  const rest = inRange.slice(shownCount);
  const numbers = rest.map((e) => e.value).filter((v) => typeof v === "number");
  return {
    count: rest.length,
    from: meter.position(rest[0].time),
    ...(!rest[0].stepped && {
      min: show(numbers.reduce((a, b) => Math.min(a, b))),
      max: show(numbers.reduce((a, b) => Math.max(a, b))),
    }),
  };
}

function displayValue(raw, kind) {
  if (typeof raw === "boolean") {
    return raw;
  }
  if (kind === "signature") {
    return decodeTimeSignature(raw);
  }
  if (kind === "gain") {
    return raw <= SILENCE_GAIN * 1.001
      ? "-inf"
      : round(20 * Math.log10(raw), 2);
  }
  return round(raw, 6);
}

function round(number, places) {
  const scale = 10 ** places;
  return Math.round(number * scale) / scale;
}

// ---------------------------------------------------------------------------
// Which parameter each AutomationTarget id belongs to. A lane is better left
// unknown than wrongly named, so only the track's mixer and devices are named,
// and an id that appears twice on the track isn't named at all.

function nameParameters(track, context) {
  const found = new Map();
  const start = { devices: [], path: [], names: {} };
  const mixer = child(track, "DeviceChain", "Mixer");
  if (mixer) {
    indexParameters(mixer, { ...start, path: [mixer] }, found, context);
  }
  const devices = child(track, "DeviceChain", "DeviceChain", "Devices");
  if (devices) {
    indexParameters(devices, start, found, context);
  }

  const seen = new Set();
  for (const node of iterate(track)) {
    if (node.tag === "AutomationTarget") {
      const id = Number(node.attrs.Id);
      if (seen.has(id)) {
        found.delete(id);
      }
      seen.add(id);
    }
  }
  return found;
}

// `devices` names the devices and chains down to here; `path` is the elements
// below the last one, and `inDevice` tells a device apart from a track or chain.
function indexParameters(node, place, found, context) {
  const target = child(node, "AutomationTarget");
  // A record needs elements of its own to take a name from. Records can hold
  // further records, so carry on down either way.
  if (target && place.path.length > 0) {
    found.set(Number(target.attrs.Id), describeParameter(node, place, context));
  }
  if (node.tag === "Devices" || CHAIN_LISTS.has(node.tag)) {
    const used = {};
    const inDevice = node.tag === "Devices";
    for (const item of node.children) {
      const label = inDevice
        ? deviceLabel(item)
        : text(item, "Name", "EffectiveName") || item.tag;
      const devices = [...place.devices, setUnique(used, label, true)];
      const next = { devices, inDevice, owner: item, path: [], names: {} };
      indexParameters(item, next, found, context);
    }
    return;
  }
  for (const c of node.children) {
    if (!SKIP_TAGS.has(c.tag)) {
      const path = [...place.path, c];
      indexParameters(c, { ...place, path }, found, context);
    }
  }
}

function deviceLabel(device) {
  const userName = text(device, "UserName");
  if (userName) {
    return userName;
  }
  if (device.tag === "PluginDevice") {
    const info = child(device, "PluginDesc")?.children[0];
    // VST2 calls it PlugName.
    return text(info, "Name") || text(info, "PlugName") || device.tag;
  }
  if (device.tag.startsWith("MxDevice")) {
    const ref = [...iterate(device)].find((n) => n.tag === "FileRef");
    const file = /([^/\\]+)\.amxd$/i.exec(text(ref, "Path") ?? "");
    return file?.[1] ?? device.tag;
  }
  return device.tag;
}

function describeParameter(node, place, context) {
  const device = place.devices.join(" > ");
  const inMixer =
    !place.inDevice && place.path.some((n) => /^Mixer(Device)?$/.test(n.tag));
  const described = inMixer
    ? describeMixer(node, place, context)
    : describeDeviceParameter(node, place);
  if (!inMixer) {
    // Two macros or plug-in parameters can share a name.
    described.parameter = setUnique(place.names, described.parameter, true);
  }
  return { ...(device && { device }), ...described };
}

function describeMixer(node, place, context) {
  if (node.tag === "Send") {
    return describeSend(place, context);
  }
  if (node.tag === "Volume") {
    return { parameter: "Volume", unit: "dB", kind: "gain" };
  }
  if (node.tag === "Speaker") {
    return { parameter: place.devices.length > 0 ? "Chain On" : "Track On" };
  }
  const parameter = MIXER_NAMES[node.tag] ?? node.tag;
  return {
    parameter,
    ...(node.tag === "Tempo" && { unit: "BPM" }),
    ...(parameter === SIGNATURE && { kind: "signature" }),
    // A tempo's stored range is only what a MIDI mapping covers.
    ...(node.tag !== "Tempo" &&
      parameter !== SIGNATURE &&
      parameterRange(node)),
  };
}

// Sends sit in a list, in the order of the return tracks (or return chains).
function describeSend(place, context) {
  const holders = place.path.at(-3).children;
  const index = holders.indexOf(place.path.at(-2));
  // Sends only match the return tracks by order while there is one for each.
  const to =
    place.devices.length === 0 &&
    holders.length === context.returnNames.length &&
    context.returnNames[index];
  return {
    parameter: to ? "Send" : `Send ${index + 1}`,
    ...(to && { to }),
    unit: "dB",
    kind: "gain",
  };
}

function describeDeviceParameter(node, place) {
  const plugin = place.path.find((n) => /^Plugin\w*Parameter$/.test(n.tag));
  if (plugin) {
    const name = text(plugin, "ParameterName");
    return {
      parameter: name || `unnamed plug-in parameter (slot ${plugin.attrs.Id})`,
      ...parameterRange(node),
    };
  }
  const max = place.path.find((n) => /^MxD\w*Parameter$/.test(n.tag));
  if (max) {
    return describeMaxParameter(max);
  }
  const macro = /^MacroControls\.(\d+)$/.exec(node.tag);
  if (macro) {
    const index = Number(macro[1]);
    const name = text(place.owner, `MacroDisplayNames.${index}`);
    return {
      parameter: name || `Macro ${index + 1}`,
      ...parameterRange(node),
    };
  }
  const name = place.path
    .map((n) => n.tag)
    .filter((tag) => tag !== "Timeable")
    .join(".");
  return {
    parameter: name === "On" ? "Device On" : name,
    ...parameterRange(node),
  };
}

function describeMaxParameter(max) {
  const names = children(max, "Names").map((n) => text(n, "Name"));
  const min = value(max, "MinValue");
  return {
    parameter: text(max, "Name"),
    ...(names.length > 0 && { values: names }),
    ...(names.length === 0 &&
      min != null && { range: [min, value(max, "MaxValue")] }),
  };
}

function parameterRange(node) {
  const min = value(node, "MidiControllerRange", "Min");
  const max = value(node, "MidiControllerRange", "Max");
  return min == null || max == null ? undefined : { range: [min, max] };
}
