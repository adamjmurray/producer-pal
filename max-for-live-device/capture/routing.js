// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

// The standalone codebox has no Producer Pal runtime. Reuse only cleared
// handles. A generator may span ticks, so never pass it a Live object.
const free = [];
let handles;

function scoped(fn) {
  const parent = handles;
  handles = new Map();
  try {
    return fn();
  } finally {
    for (const api of handles.values()) {
      try {
        api.path = "";
        if (!Number(api.id)) free.push(api);
      } catch (e) {
        report(["Could not clear Live path: " + e.message]);
      }
    }
    handles = parent;
  }
}

function live(target) {
  if (handles.has(target)) return handles.get(target);
  const api = target === "this_device" ? null : free.pop();
  const path = typeof target === "string" ? target : "id " + target;
  const handle = api || new LiveAPI(null, path);
  handles.set(target, handle);
  if (api) {
    if (typeof target === "number") api.id = target;
    else api.goto(path);
  }
  if (
    !Number(handle.id) ||
    (typeof target === "number" && Number(handle.id) !== target)
  )
    throw Error("Live object changed");
  return handle;
}

function prop(key) {
  const value = live("live_set").get(key)[0];
  if (!Number.isFinite(value) && typeof value !== "boolean")
    throw Error("Cannot verify Live " + key);
  return value;
}

function checkDevice() {
  const device = live(ownId);
  if (
    Number(device.get("canonical_parent")[1]) !==
    Number(live("live_set").get("master_track")[1])
  )
    throw Error("Place PPal Capture on Main");
  if (!device.get("is_active")[0] || !engineOn || !sampleRate)
    throw Error("Enable PPal Capture and Live audio");
}

const taps = {
  "pre-fx": "Pre FX",
  "post-fx": "Post FX",
  "post-mixer": "Post Mixer",
};
const rights = new Map();

function sourceId({ path, name, tap }) {
  const track = /^(r?)t(\d+)$/.exec(path);
  const main = path === "mt";
  if (!main && !track) throw Error("Invalid capture source");
  const collection = main
    ? "master_track"
    : track[1]
      ? "return_tracks"
      : "tracks";
  const index = main ? 0 : Number(track[2]);
  const id = Number(live("live_set").get(collection)[2 * index + 1]);
  if (!id) throw Error("Capture source missing");
  const source = live(id);
  if (String(source.get("name")[0]) !== name)
    throw Error("Capture source changed");
  if (
    main
      ? tap !== "main"
      : !taps[tap] ||
        !source.get("has_audio_output")[0] ||
        (tap === "pre-fx" && !source.get("has_audio_input")[0])
  )
    throw Error("Unsupported tap for " + path);
  return id;
}

// Live can spell a non-ASCII character as literal uXXXX in DeviceIO.
function routeName(name) {
  return name.replace(
    /[^\x00-\x7F]/g,
    (c) => "u" + c.charCodeAt(0).toString(16).padStart(4, "0"),
  );
}

function readOption(port, key) {
  return JSON.parse(port.get(key)[0])[key];
}

function sameOption(a, b) {
  if (a == null || b == null) return a === b;
  return (
    String(a.identifier) === String(b.identifier) &&
    a.display_name === b.display_name
  );
}

function select(port, key, option) {
  if (!option || !Number.isFinite(Number(option.identifier)))
    throw Error("Unavailable " + key);
  if (sameOption(readOption(port, key), option)) return;
  port.set(
    key,
    JSON.stringify({ [key]: { identifier: Number(option.identifier) } }),
  );
  if (!sameOption(readOption(port, key), option))
    throw Error("Live rejected " + key);
}

function pair(port) {
  return [
    readOption(port, "routing_type"),
    readOption(port, "routing_channel"),
  ];
}

function samePair(a, b) {
  return a.every((item, i) => sameOption(item, b[i]));
}

function selectTap(port, type, channel) {
  select(port, "routing_channel", channel);
  // Selecting a channel can also change its source.
  if (!samePair(pair(port), [type, channel]))
    throw Error("Source changed while selecting the tap");
}

function input(index) {
  if (index < 1 || index > 3)
    throw Error("Choose up to three stereo inputs plus Main");
  const id = Number(live(ownId).get("audio_inputs")[2 * index + 1]);
  if (!id) throw Error("Missing stereo sidechain input");
  return live(id);
}

function route(sources) {
  let index = 0;
  if (!sources.length || sources.length > 4)
    throw Error("Invalid number of sources");
  return sources.map((source) => {
    const { path, name, tap } = source;
    const localId = sourceId(source);
    const entry = {
      path,
      trackName: name,
      tap,
      localId,
      pair: 0,
      changed: false,
    };
    if (path === "mt") return entry;

    const port = input(++index);
    const types = readOption(port, "available_routing_types").filter(
      (t) => routeName(t.display_name) === routeName(name),
    );
    if (types.length !== 1)
      throw Error("Ambiguous or missing input for " + path);
    const before = pair(port);
    const right = rights.get(index) || { original: before, last: before };
    if (!samePair(before, right.last)) throw Error("Sidechain changed");
    rights.set(index, right);
    try {
      select(port, "routing_type", types[0]);
      const channels = readOption(port, "available_routing_channels").filter(
        (c) => c.display_name === taps[tap],
      );
      if (channels.length !== 1)
        throw Error("Ambiguous or missing tap for " + path);
      selectTap(port, types[0], channels[0]);
    } finally {
      right.last = pair(port);
    }
    return { ...entry, pair: index, changed: !samePair(before, right.last) };
  });
}

function verifyInputs() {
  checkDevice();
  for (const entry of job.inputs) {
    if (entry.localId !== sourceId({ ...entry, name: entry.trackName }))
      throw Error("Capture source changed");
    if (
      entry.pair &&
      !samePair(pair(input(entry.pair)), rights.get(entry.pair).last)
    )
      throw Error("Routing changed during capture");
  }
}

function releaseRoutes(warnings) {
  for (const [index, right] of rights) {
    try {
      const port = input(index);
      if (!samePair(pair(port), right.last)) continue;
      select(port, "routing_type", right.original[0]);
      if (right.original[1]?.display_name)
        selectTap(port, ...right.original);
    } catch (e) {
      warnings.push("Check input " + index + ": " + e.message);
    }
  }
  rights.clear();
}
