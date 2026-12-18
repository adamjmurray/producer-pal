// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

/**
 * Releases the path listeners Live arms behind every LiveAPI object.
 *
 * Live installs a listener on each collection along a path-based object's path
 * (live_set.tracks, track.devices, ...) and never takes them down. Assigning an
 * empty path is the only thing that does. Every armed listener has to be
 * notified on any later structural change to the Live Set, so unreleased
 * objects make those changes slower: on 12.4.3, adding and deleting a track
 * took 120 ms with none held and 630 ms with 7,190 held. Clearing the paths
 * gives all of it back.
 *
 * So objects are tracked as they are built and released when the request that
 * built them ends. Identity and lifetime *within* a request are untouched.
 *
 * ============================================================================
 * NOTHING MAY HOLD A LiveAPI OBJECT ACROSS REQUESTS.
 *
 * Not in module state, not in a cache, not captured in a callback that outlives
 * the call. Every object a request builds is released when it ends, and reused
 * by a later one.
 *
 * A stale reference fails quietly. Straight after release it at least reads as
 * nonexistent — cleared path, id "0". Once the object is recycled it points at
 * something else entirely, and reads and writes land on the wrong Live object
 * with no error anywhere.
 *
 * Build objects where you use them (debug builds warn if not). The exception
 * is the Producer Pal device's own object, held below: nothing else is safe.
 *
 * Mode 1 (follow the object) is not the way around this — it is the worst case
 * measured. The same 7,190 held objects at mode 1 took that track add and
 * delete to 5.7 s, nine times the mode 0 cost. Caching by id across requests
 * is the most expensive thing you can do here.
 * ============================================================================
 *
 * Clearing the path is not the whole story, which is why released objects are
 * pooled rather than dropped. Construction registers a context in MxDCore that
 * clearing the path does not take back, and only a device reload clears it. So
 * a released object goes on a free list and the next request retargets it.
 *
 * That costs two ways, and pooling avoids both. Building an object runs about
 * 14 ms slower than retargeting a pooled one, and each build also slows every
 * later read a little. Measured on 12.4.3 over 2,500 read-track calls: pooled,
 * a read went from 54 ms to 90 ms; unpooled, from 534 ms to 1.1 s. Same work
 * either way — 90,006 objects.
 *
 * Both target forms retarget, so a warm pool builds nothing. Getting there took
 * two goes: pooling paths alone still left getChildren building a few objects a
 * request, because only a path was known to retarget. Assigning `id` turned out
 * to work as well, and closing that gap took the same read-track loop from 34.8
 * to 11.6 ms/call.
 *
 * All of that is about latency. Memory is a separate story: Live's memory grows
 * about 3.2 KB per object resolved and never saturates, however many times the
 * same path is revisited, with the pool serving every call and nothing being
 * constructed. Holding objects across requests instead cuts that to 0.149 MB
 * per full read from 0.39 — and buys it back as armed listeners, the cost this
 * file exists to remove. Taking the leak is the deliberate trade: it needs tens
 * of thousands of requests to matter, where the listeners slow Live down while
 * you work. See dev/live-api/performance.md.
 *
 * Pooling does not make the cost vanish, and measuring it as though it should
 * will read as failure. Visiting a path registers something too, so latency
 * still rises while a session reaches new corners of the Live Set — that 54 to
 * 90 ms is the pool working, not failing. The difference is that the path cost
 * is paid once per path and saturates, while the construction cost never does.
 *
 * Don't reach for freepeer(), and don't count on the garbage collector. Both
 * free the JS peer and leave the listener armed, and the slowdown then never
 * comes back: 7,190 objects in that state held a track add and delete at 1.0 s
 * (freepeer) and 3.5 s (collected) until the device was reloaded.
 */

import { errorMessage } from "#src/shared/error-message.ts";
import { maxError } from "#src/shared/max/v8-max-console.ts";
import { markReleased, unguard } from "./live-api-stale-check.ts";

const trackedObjects: LiveAPI[] = [];

/**
 * Ceiling on the free list.
 *
 * Both target forms retarget a pooled object now, so a request hands back
 * exactly what it took and the free list settles at the largest single request
 * the session has seen. That is bounded, but not small: reading a big Live Set
 * touches an object per clip.
 *
 * The ceiling costs no peak memory, because every object on the list was alive
 * at once during the request that built it. All it decides is whether that
 * memory is given back afterwards — at the price of rebuilding it next time.
 *
 * So set it above the biggest request, not above an ordinary one. At 512, a
 * deep read of a 64-pad kit (1,314 objects) rebuilt 803 of them on *every*
 * repeat, and per-call latency climbed from 2.2 s to 5.9 s over twelve calls
 * and kept going. Raised to 4,096, the same call constructed on its first run
 * and nothing after, flat at 1.2 s. Measured on 12.4.3, where a 1,314-object
 * pool also left a track add and delete unchanged.
 *
 * 8,192 rather than the 4,096 that was measured, because 4,096 is exactly a
 * 64x64 session grid read — sitting on the boundary buys nothing when going
 * over it is free.
 */
export const MAX_POOLED_OBJECTS = 8192;

/**
 * Released objects with a cleared path, waiting to be retargeted.
 *
 * Released objects come back only when the last open scope closes, which is
 * what keeps a reused object from being handed to two requests at once.
 * Requests overlap whenever a tool awaits, and there is no way to tell which
 * request is calling — LiveAPI.from is a global with no request handle and Max
 * V8 has no async context — so "nothing is in flight" is the only safe moment
 * to recycle. Brand-new objects can go on at any time (poolNewObject).
 *
 * The cost is that concurrent requests never recycle: only the call-start fill
 * adds to the pool, and the rest is built. Sequential calls (the normal case)
 * recycle every request.
 */
const freeObjects: LiveAPI[] = [];

/**
 * How many free objects a tool call should start with.
 *
 * Code that runs after an awaited plug-in wrapper request can't add to the
 * pool: what it builds belongs to the wrapper (live-api-build.ts). So the call
 * start builds ahead what that code will need. Each object built for a wrapper
 * raises this by one, so later calls start with enough. Never above the free
 * list's cap.
 */
let poolReserve = 0;

/**
 * How many objects the last fill left the free list short, when it ran out of
 * time. Builds for a wrapper up to this many were already counted.
 */
let fillOwed = 0;

/**
 * Targets already resolved this request, so a repeat hands back the same object
 * instead of taking another one off the pool.
 *
 * Lives here because its lifetime is the request's: it is emptied at the same
 * moment tracked objects are released, so nothing in it outlives the scope that
 * filled it. Which targets may go in it — and why almost none may — is in
 * live-api-build.ts.
 */
const memoizedObjects = new Map<string, LiveAPI>();

/**
 * The Producer Pal device's own object: built once, kept for the life of the
 * device, never tracked and never pooled. live-api-build.ts says why.
 */
let hostDevice: LiveAPI | null = null;

/**
 * The held object for the Producer Pal device.
 * @returns The object, or null when none is held
 */
export function heldHostDevice(): LiveAPI | null {
  return hostDevice;
}

/**
 * Keep an object for the Producer Pal device across requests, or let go of it.
 * @param api - The object built from this_device, or null to hold none
 */
export function holdHostDevice(api: LiveAPI | null): void {
  hostDevice = api;
}

/**
 * Look up the object this request already resolved a target to.
 * @param target - Path or "id N" string, already normalized
 * @returns The object, or undefined when the target hasn't been resolved yet
 */
export function memoizedObject(target: string): LiveAPI | undefined {
  return memoizedObjects.get(target);
}

/**
 * Remember the object a target resolved to, for the rest of the request.
 * @param target - Path or "id N" string, already normalized
 * @param api - The object it resolved to
 */
export function memoizeObject(target: string, api: LiveAPI): void {
  memoizedObjects.set(target, api);
}

/**
 * Values a request read out of the Live Set once and may reuse, keyed by what
 * they describe. A rack's return chain names are settled for one request and
 * stale for the next, so this is emptied at every scope boundary — not only
 * when the last one closes, the way the object memo above is.
 */
const memoizedValues = new Map<string, unknown>();

/**
 * Read a derived value once per request, computing it the first time.
 *
 * Only while one request is in flight. Unlike a memoized object, whose target
 * never changes, these values describe things another request can change under
 * them: rename a return chain and the names cached here are wrong. With
 * requests overlapping there is no way to tell whose ask this is — LiveAPI has
 * no request handle — so each one reads afresh instead.
 * @param key - Names the value, including whatever it was derived from
 * @param compute - Produces the value when this request hasn't asked yet
 * @returns The value, computed now or on an earlier ask in this request
 */
export function requestMemo<T>(key: string, compute: () => T): T {
  if (openScopes !== 1) {
    return compute();
  }

  if (memoizedValues.has(key)) {
    return memoizedValues.get(key) as T;
  }

  const value = compute();

  memoizedValues.set(key, value);

  return value;
}

/**
 * Forget one {@link requestMemo} value, so the next ask for that key recomputes
 * it. For a value a write inside the same request can invalidate — a rack's
 * chain list, say, after a chain is inserted or deleted on it.
 * @param key - The key passed to {@link requestMemo}
 */
export function forgetRequestMemo(key: string): void {
  memoizedValues.delete(key);
}

/** Forget everything memoized, so the next lookup of each resolves afresh. */
export function clearLiveApiMemo(): void {
  memoizedObjects.clear();
  memoizedValues.clear();
}

/**
 * Open request scopes. Requests overlap whenever a tool awaits (code exec, node
 * requests, parallel tool calls), and releasing an object another request still
 * holds would silently turn it into a nonexistent one — a cleared path reports
 * id "0", so exists() goes false. Counting scopes instead of tagging objects
 * per request just defers the release until the last one finishes.
 */
let openScopes = 0;

/**
 * Track a LiveAPI object for release at the end of the current request.
 * @param api - The object to track
 * @returns The same object, for call-site chaining
 */
export function trackLiveApiObject(api: LiveAPI): LiveAPI {
  trackedObjects.push(api);

  return api;
}

/**
 * Forget a tracked object, so the release skips it and it never reaches the
 * free list.
 *
 * For an object whose peer is gone: releasing it would throw, and pooling it
 * would hand a freed peer to a later request. Dropping it leaks the path
 * listener, which is the lesser of the two and unavoidable either way.
 *
 * @param api - The object to forget
 */
export function untrackLiveApiObject(api: LiveAPI): void {
  // From the end: the object is usually the one just built.
  const index = trackedObjects.lastIndexOf(unguard(api));

  if (index !== -1) {
    trackedObjects.splice(index, 1);
  }
}

/**
 * Objects built for another device. They die with that device, so they are
 * released like any other but never reused. See live-api-build.ts.
 */
const unpooledObjects = new WeakSet<LiveAPI>();

/**
 * Keep an object off the free list when it is released.
 * @param api - The object, as built (not a stale-check wrapper)
 * @returns The same object, for call-site chaining
 */
export function keepOutOfPool(api: LiveAPI): LiveAPI {
  unpooledObjects.add(api);

  return api;
}

/**
 * Take an idle object off the free list, if there is one.
 *
 * The caller retargets it and tracks it. Returns undefined when the pool is
 * empty, which is the signal to build one instead.
 *
 * @returns A pooled object with a cleared path, or undefined
 */
export function acquirePooledObject(): LiveAPI | undefined {
  return freeObjects.pop();
}

/**
 * Put a brand-new object of Producer Pal's own on the free list now, rather
 * than when the last scope closes.
 *
 * Safe while requests overlap, which recycling isn't: no request has been
 * handed this object, so none can still be using it.
 *
 * @param api - The object, just built and tracked, its path cleared
 */
export function poolNewObject(api: LiveAPI): void {
  untrackLiveApiObject(api);
  freeObjects.push(api);
}

/**
 * @returns How many objects the free list is short of the reserve
 */
export function poolShortfall(): number {
  return Math.max(0, poolReserve - freeObjects.length);
}

/**
 * Count an object built for a wrapper: it uses up what the last fill still
 * owes, and past that asks for one more free object at each call's start, up
 * to the cap.
 */
export function raisePoolReserve(): void {
  if (fillOwed > 0) {
    fillOwed--;
  } else {
    poolReserve = Math.min(MAX_POOLED_OBJECTS, poolReserve + 1);
  }
}

/** Note what a fill that just ended still owes the reserve. */
export function noteFillOwed(): void {
  fillOwed = poolShortfall();
}

/**
 * @returns How many free objects a call should start with
 */
export function poolReserveSize(): number {
  return poolReserve;
}

/** Mark the start of a request that may build LiveAPI objects. */
export function beginLiveApiScope(): void {
  openScopes++;
  // The request starting here can change whatever an already-running one
  // derived, and the values are not the earlier request's to keep once it is
  // no longer alone. Objects stay: their targets don't move.
  memoizedValues.clear();
}

/** Mark the end of a request, releasing every tracked object once none remain. */
export function endLiveApiScope(): void {
  // A stray end (an entry point that forgot its begin) closes nothing, so it
  // must not release either: with no scope open the objects it would free
  // belong to whatever request is actually running.
  if (openScopes === 0) {
    return;
  }

  openScopes--;
  // Whatever the finishing request derived went with it, and a request left
  // running must not pick it up.
  memoizedValues.clear();

  if (openScopes === 0) {
    // Before the release, so a memo entry can never name an object whose path
    // has already been cleared.
    clearLiveApiMemo();
    releaseTrackedObjects();
  }
}

/** Drop tracked and pooled objects without releasing them. For test setup only. */
export function resetLiveApiTracking(): void {
  trackedObjects.length = 0;
  freeObjects.length = 0;
  poolReserve = 0;
  fillOwed = 0;
  hostDevice = null;
  clearLiveApiMemo();
  openScopes = 0;
}

/**
 * Clear every tracked object's path and move it to the free list.
 */
function releaseTrackedObjects(): void {
  let failures = 0;
  let firstError: string | null = null;

  for (const api of trackedObjects) {
    // Whatever this request was handed for it is stale from here, cleared or not.
    markReleased(api);

    try {
      // Mode first, so the clear below always runs against a path-following
      // object. Reusing without resetting would carry a mode of 1 into the next
      // request; the ppal-live-api set-mode operation is what can leave it
      // there. (Clearing from mode 1 works on 12.4.3 — this is just the order
      // that doesn't depend on that.)
      api.mode = 0;

      // `path` is readonly in the type so ordinary code can't retarget an
      // object. This is the release; the ppal-live-api set-path operation is
      // the only other write. Assigning "" retargets the object, not the set.
      (api as unknown as { path: string }).path = "";

      // Live ignores some path writes without saying so — an id string is
      // ignored outright — and a throw is not the only way this fails. A
      // cleared path reads back "" on 12.4.3, so anything else means the
      // listener is still armed and the object still points at this request's
      // target. Pooling it would hand that to the next request.
      if (api.path !== "") {
        failures++;
        firstError ??= `path did not clear: ${api.path}`;
        continue;
      }

      if (
        freeObjects.length < MAX_POOLED_OBJECTS &&
        !unpooledObjects.has(api)
      ) {
        freeObjects.push(api);
      }
    } catch (error) {
      failures++;
      // ??= not ||=: a failure with an empty message is still the first one,
      // and ||= would report the second one's message in its place.
      firstError ??= errorMessage(error);
    }
  }

  trackedObjects.length = 0;

  if (failures > 0) {
    // Max console, not the tool response. emitWarning() would put this in front of the
    // model, which can do nothing about a leaked path listener — and the release
    // runs after the response is already out, so it would land on some later
    // tool call. Reloading the device is the only fix, so tell the user.
    maxError(
      `Failed to release ${String(failures)} LiveAPI object(s): ${firstError ?? ""}`,
    );
  }
}
