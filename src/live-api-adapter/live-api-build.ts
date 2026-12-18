// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

/**
 * Where every LiveAPI object comes from: the memo, the pool, or a fresh build.
 * `LiveAPI.from` and the collection accessors in live-api-extensions.ts are the
 * only callers.
 *
 * Tools resolve the same handful of paths over and over in one request —
 * live_set once per clip to read the Set's scale, say — and each repeat used to
 * take another object off the pool. The memo hands back the one already
 * resolved, and is emptied along with the tracked objects when the last scope
 * closes, so nothing survives the request (see live-api-release.ts).
 *
 * ONLY THE PATHS BELOW GO IN IT, AND THE REASON IS THE WHOLE DESIGN.
 *
 * A memo is only safe for a target whose meaning cannot change while the memo
 * holds it. That is a much shorter list than it looks:
 *
 *   - An id target is out. At mode 0 an id resolves to a path once and follows
 *     that path afterward, so after a mutation it can name a different object
 *     than a fresh lookup of the same id would. Delete depends on the
 *     difference — the object the delete ran through still reports its old id,
 *     so it asks the list that held the object whether the delete landed.
 *
 *   - An ordinary path is out too. Tools read a path, mutate, then read the
 *     same path again to compare: copyClipToSlot reads the destination slot's
 *     clip id, calls duplicate_clip_to, and re-reads to tell a real copy from
 *     the clip that was already sitting there. Handing back the first object
 *     turns every copy into "no clip landed".
 *
 * Invalidating on mutation instead was considered and rejected, even though it
 * catches about four times as many repeats as the list below. There is no
 * complete list of mutations to hook. Method calls could be caught, but writing
 * selected_track, selected_scene, detail_clip or highlighted_clip_slot moves
 * what a *path* names without a method call, and the user editing the Set while
 * a request is in flight has no hook at all. A rule that has to be remembered
 * at every future call site buys speed with silent wrong answers.
 *
 * What is left is targets that name one object at a path that cannot move.
 * There is exactly one Song, one Application and one master track, and no tool,
 * user, or concurrent request can repoint any of them.
 *
 * this_device IS NEVER RESOLVED THROUGH A POOLED OBJECT. It means "the device
 * this object was built for", and an object built in the code after an awaited
 * plug-in wrapper request was built for the wrapper. Sent to this_device it
 * lands on the wrapper, even once pooled and reused by later requests, and so
 * does a new object built there. Other targets resolve normally on it.
 *
 * So one object is built from this_device at the start of a tool call, where
 * the caller is always Producer Pal's own patch, and held. `this_device <more>`
 * is rewritten to start at its path. See dev/live-api/object-reuse.md.
 *
 * Repeats of anything else are fixed where they happen, by resolving once and
 * passing the object down.
 *
 * Memoizing read *values* rather than objects was rejected too: resolving the
 * target is the expensive half and this already removes it, so a value memo
 * would need its own invalidation for very little.
 */

import {
  recordLiveApiBuildAhead,
  recordLiveApiConstruct,
  recordLiveApiResolve,
} from "./live-api-build-stats.ts";
import {
  HOST_DEVICE,
  NONEXISTENT_ID,
  parseHostDevicePath,
} from "./live-api-id-or-path.ts";
import { errorMessage } from "#src/shared/error-message.ts";
import { maxError } from "#src/shared/max/v8-max-console.ts";
import { guardStale } from "./live-api-stale-check.ts";
import {
  acquirePooledObject,
  heldHostDevice,
  holdHostDevice,
  keepOutOfPool,
  memoizeObject,
  memoizedObject,
  noteFillOwed,
  poolNewObject,
  poolShortfall,
  raisePoolReserve,
  trackLiveApiObject,
} from "./live-api-release.ts";

/**
 * Longest one call's pool fill runs, at about 13 ms per object. Longer makes
 * that call slower (its deadline counts it); shorter leaves code after wrapper
 * awaits building objects it can't pool while later fills catch up.
 */
const FILL_BUDGET_MS = 2000;

/**
 * The only targets that may be memoized. Each names one LOM object for the life
 * of the Set. Do not add a literal path with an index in it, and do not add a
 * view pointer like `live_set view selected_track` — those name whatever is
 * selected right now.
 */
const STABLE_TARGETS = new Set([
  "live_app",
  "live_app view",
  "live_set",
  "live_set master_track",
  "live_set view",
]);

/**
 * Point a pooled object at an "id N" target.
 *
 * Assigning the bare id is the only form that retargets. Measured on 12.4.3, a
 * cleared object given 106 came back at "live_set tracks 0 clip_slots 0 clip"
 * with the clip's name and length; the same value as "id 106" wipes the object,
 * and goto() ignores it either way.
 *
 * A bad id doesn't throw — it leaves the object wherever it already was, so the
 * write is read back. From a cleared object that's "nowhere", which is the right
 * answer for a bad id and counts as success. Anything else means Live ignored
 * the write and the object still points at the last request's target.
 *
 * @param api - The pooled object, its path already cleared
 * @param id - The target id, no "id " prefix
 * @returns Whether the object now points at that id, or at nothing
 */
function retargetToId(api: LiveAPI, id: string): boolean {
  (api as unknown as { id: string }).id = id;

  return api.id === id || api.id === NONEXISTENT_ID;
}

/**
 * Point a cleared object at a target.
 * @param api - The object, its path already cleared
 * @param target - Path or "id N" string, already normalized
 * @returns false when an id target didn't take, see {@link retargetToId}
 */
function pointAt(api: LiveAPI, target: string): boolean {
  if (target.startsWith("id ")) {
    return retargetToId(api, target.slice(3));
  }

  api.goto(target);

  return true;
}

/**
 * Point a pooled object at a target, or build one when the pool is empty.
 *
 * Construction is what registers a context in MxDCore, and nothing takes that
 * back short of a device reload, so reuse is much cheaper than a fresh object.
 * See live-api-release.ts for what pooling does and doesn't buy.
 *
 * @param target - Path or "id N" string, already normalized
 * @returns A tracked object pointing at the target
 */
function acquireObject(target: string): LiveAPI {
  const pooled = acquirePooledObject();

  if (pooled == null) {
    return constructObject(target);
  }

  // Track before retargeting: an object that throws partway through is off the
  // free list already, and leaving it untracked too would strand what it armed.
  trackLiveApiObject(pooled);

  // The fallback is only reachable if a non-cleared object reached the free
  // list, which the release guard exists to prevent.
  return pointAt(pooled, target) ? pooled : constructObject(target);
}

/**
 * Build a brand-new object, the expensive path the pool exists to avoid.
 *
 * An object built in the code after an awaited plug-in wrapper request belongs
 * to the wrapper, and stops resolving anything for good once the wrapper is
 * deleted. Pooled, it would make later requests report existing objects as
 * missing. So each new object is first sent to this_device to see whose it is,
 * and one that isn't Producer Pal's is used for this request only. Built on
 * every such call, it would cost the same again each time, so it also raises
 * the reserve {@link topUpPool} fills over the next calls. The reserve counts
 * only builds beyond what the last fill still owes.
 *
 * @param target - Path or "id N" string, already normalized
 * @returns A tracked object pointing at the target
 */
function constructObject(target: string): LiveAPI {
  const host = heldHostDevice();

  if (host == null) {
    recordLiveApiConstruct();

    // Nothing to compare against. Only outside a tool call, where no wrapper
    // request is awaited.
    return trackLiveApiObject(new LiveAPI(target));
  }

  const { api, own } = buildBlankObject(host);

  if (!own) {
    // So the next call starts with one more free object of its own.
    raisePoolReserve();
  }

  if (pointAt(api, target)) {
    return api;
  }

  // Live ignored the id write, so build from the target and don't reuse it:
  // whose it is was never checked.
  return keepOutOfPool(trackLiveApiObject(new LiveAPI(target)));
}

/**
 * Build a tracked object from this_device to see whose it is, then clear it.
 * One that isn't Producer Pal's is kept out of the pool.
 * @param host - The held Producer Pal device object
 * @param record - Counts the build for the build stats
 * @returns The object, and whether it is Producer Pal's
 */
function buildBlankObject(
  host: LiveAPI,
  record = recordLiveApiConstruct,
): { api: LiveAPI; own: boolean } {
  record();

  const api = trackLiveApiObject(new LiveAPI(HOST_DEVICE));
  const own = api.id === host.id;

  if (!own) {
    keepOutOfPool(api);
  }

  (api as unknown as { path: string }).path = "";

  return { api, own };
}

/**
 * Fill the free list up to the reserve, so code after an awaited wrapper
 * request finds free objects instead of building ones it can't pool.
 *
 * Run it at the start of a tool call, before anything is awaited. Each object
 * is still checked, since a call can start while another waits on a wrapper,
 * and the first that isn't Producer Pal's, or didn't clear, stops the fill and
 * is left to this request to release. A fill stops after FILL_BUDGET_MS and
 * the next calls go on with it.
 */
export function topUpPool(): void {
  const host = heldHostDevice();

  if (host == null) {
    return;
  }

  try {
    fillPool(host);
  } catch (error) {
    // The call can go on without it: what it needs is built as it goes.
    maxError(`Could not fill the LiveAPI pool: ${errorMessage(error)}`);
  } finally {
    // So objects built for a wrapper while the fill catches up don't raise
    // the reserve a second time.
    noteFillOwed();
  }
}

/**
 * Build objects onto the free list until it holds the reserve, time runs out,
 * or one isn't Producer Pal's.
 * @param host - The held Producer Pal device object
 */
function fillPool(host: LiveAPI): void {
  const started = Date.now();

  for (let missing = poolShortfall(); missing > 0; missing--) {
    if (Date.now() - started >= FILL_BUDGET_MS) {
      return;
    }

    const { api, own } = buildBlankObject(host, recordLiveApiBuildAhead);

    if (!own || api.path !== "") {
      return;
    }

    poolNewObject(api);
  }
}

/**
 * Resolve a target, reusing this request's object when the target is one of the
 * stable few.
 *
 * A hit is checked with exists() before it is handed back, so a Live version
 * that drops one of these paths costs a rebuild rather than a wrong answer.
 *
 * @param target - Path or "id N" string, already normalized
 * @returns A tracked object pointing at the target
 */
export function buildOrReuse(target: string): LiveAPI {
  recordLiveApiResolve(target);

  const hostPath = parseHostDevicePath(target);

  if (hostPath === "") {
    return hostDeviceObject();
  }

  if (hostPath != null) {
    // A pooled object takes this_device for another device just the same, so
    // address the path under the host's own object instead.
    const hostObjectPath = hostDeviceObject().path;

    return guardStale(
      acquireObject(
        hostObjectPath === "" ? target : `${hostObjectPath} ${hostPath}`,
      ),
    );
  }

  if (!STABLE_TARGETS.has(target)) {
    return guardStale(acquireObject(target));
  }

  const memoized = memoizedObject(target);

  if (memoized != null && memoized.exists()) {
    return memoized;
  }

  // The memo keeps the wrapper, so repeats hand back the very same object.
  const api = guardStale(acquireObject(target));

  memoizeObject(target, api);

  return api;
}

/**
 * Build the held object for the Producer Pal device, unless a live one is
 * already held.
 *
 * Call it only where the caller is Producer Pal's own patch: at the start of a
 * tool call, before anything is awaited. An object built later in the call can
 * belong to another device.
 */
export function prepareHostDevice(): void {
  const held = heldHostDevice();

  if (held != null && isOnItsDevice(held)) {
    return;
  }

  if (held != null) {
    // Its device is gone, so hand it to this request to release.
    trackLiveApiObject(held);
  }

  holdNewHostDevice();
}

/**
 * Give up the held object if this is it, so the caller can retarget it. It is
 * released with the request, and a new one is held in its place.
 *
 * The replacement is built here, not on the next lookup: that lookup can come
 * from an overlapping request running after a wrapper's reply. So call this
 * only from a tool's own synchronous code.
 *
 * @param api - The object about to be retargeted
 */
export function surrenderHostDevice(api: LiveAPI): void {
  if (api === heldHostDevice()) {
    trackLiveApiObject(api);
    holdNewHostDevice();
  }
}

/**
 * Whether a held object still points at its device. A deleted object keeps its
 * id, so exists() stays true: only its path clears.
 * @param api - The held object
 * @returns true when it can still be used
 */
function isOnItsDevice(api: LiveAPI): boolean {
  return api.exists() && api.path !== "";
}

/** Build an object from this_device and hold it, untracked and unpooled. */
function holdNewHostDevice(): void {
  recordLiveApiConstruct();
  holdHostDevice(new LiveAPI(HOST_DEVICE));
}

/**
 * The object for the Producer Pal device: the held one, or a newly built one
 * when none is held. Never a pooled object, which can belong to another device.
 *
 * The built one is only right outside the code after a wrapper await. A tool
 * call always holds one, so that takes a held object whose device is gone.
 *
 * @returns An object pointing at the Producer Pal device
 */
function hostDeviceObject(): LiveAPI {
  const held = heldHostDevice();

  if (held != null && isOnItsDevice(held)) {
    return held;
  }

  const memoized = memoizedObject(HOST_DEVICE);

  if (memoized?.exists() === true) {
    return memoized;
  }

  const api = constructObject(HOST_DEVICE);

  memoizeObject(HOST_DEVICE, api);

  return api;
}
