// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { type DependentRouting } from "#src/tools/shared/remote-script/device-conversions/device-conversions-contract.ts";
import { targetLabel } from "#src/tools/shared/validation/object-path-for-api.ts";
import { idIsGone } from "#src/tools/shared/write-pipeline/object-is-gone.ts";
import { type WantedRouting, lostRoutings } from "./lost-routings.ts";
import { paramFor } from "./setting-params.ts";

/** A track Live removed when it was converted. */
export interface ReplacedTrack {
  /** The target's place in the call */
  index: number;
  /** The ids of the removed track and of the one that took its place */
  source: string;
  made: string;
  /** Other tracks' routings that led to it, or null when they can't be told */
  dependents: Dependent[] | null;
}

/** A routing on another track, or on a device of one, by id: paths can shift. */
interface Dependent extends Pick<DependentRouting, "routing" | "channel"> {
  /** The track or device that has the routing */
  holder: string;
  /** Its track; the holder itself, unless that is a device */
  track: string;
}

/**
 * Whether a target after a given one set a routing type of a track itself, so
 * it isn't lost: the call replaced it.
 * @param track - The track's id
 * @param param - The routing type param
 * @param after - The given target's place in the call
 */
export type SetByCall = (
  track: string,
  param: string,
  after: number,
) => boolean;

/**
 * Record a track Live removed, right after it did: a later target's conversion
 * can shift the paths the remote script answered with. Never throws.
 * @param ids - The target's place, and the removed and new tracks' ids
 * @param routings - Other tracks' routings that led to it; none from an older
 *   remote script
 * @returns The record, for {@link lostDependentsDetails}
 */
export function replacedTrack(
  ids: Omit<ReplacedTrack, "dependents">,
  routings: DependentRouting[] = [],
): ReplacedTrack {
  try {
    const dependents = routings.flatMap(({ path, routing, channel }) => {
      const holder = LiveAPI.from(path);
      const track = LiveAPI.from(path.split(" devices ")[0] as string);

      return holder.exists()
        ? [{ holder: holder.id, track: track.id, routing, channel }]
        : [];
    });

    return { ...ids, dependents };
  } catch {
    // The conversion already landed, so this can only be reported.
    return { ...ids, dependents: null };
  }
}

/**
 * Say which routings other tracks lost with the tracks Live removed, as the
 * params and values that set them again. Call it once every target is done:
 * it names each track where it sits then, and a track that was itself replaced
 * by the one that took its place. Only reads, never throws.
 * @param replaced - The tracks Live removed
 * @param setByCall - Whether a later target set a routing itself
 * @returns What each removed track's entry has to add, by the target's place
 */
export async function lostDependentsDetails(
  replaced: ReplacedTrack[],
  setByCall: SetByCall,
): Promise<Map<number, string>> {
  const said = new Map<number, string>();

  try {
    const successors = new Map(replaced.map((t) => [t.source, t.made]));
    const looks = replaced.map((track) => ({
      track,
      each: (track.dependents ?? [])
        .filter(
          ({ holder, track: on, routing }) =>
            holder !== on ||
            !setByCall(on, paramFor(`${routing}_type`), track.index),
        )
        .flatMap((dependent) => lookAt(dependent, track.made, successors)),
    }));
    const wanted = looks
      .flatMap(({ each }) => each)
      .flatMap(({ type, channel }) => [type, channel])
      .filter((routing) => routing != null);
    const lost = new Set(await lostRoutings(wanted));

    for (const { track, each } of looks) {
      const detail =
        track.dependents == null ? CANT_TELL : lostDetail(each, lost);

      if (detail != null) {
        said.set(track.index, detail);
      }
    }
  } catch {
    for (const { index, dependents } of replaced) {
      if (dependents?.length !== 0) {
        said.set(index, CANT_TELL);
      }
    }
  }

  return said;
}

// --- Helpers below main exports ---

/** Name this many routings. A Set can have a sidechain on every track. */
const MAX_LISTED = 8;

const CANT_TELL =
  "other tracks that were routed to it may have lost that routing";

/** What to look at for one routing, and how to name it when it's lost. */
interface Look {
  label: string;
  /** Absent for a device that is gone, which can't be read */
  type?: WantedRouting;
  channel?: WantedRouting;
  /** The type's and the channel's params, with their values */
  typeParam: string;
  typeSaid: string;
  channelSaid?: string;
}

/**
 * What to look at for one routing.
 * @param dependent - The routing
 * @param madeId - The track it should lead to now
 * @param successors - The track that took each removed track's place, by id
 * @returns What to look at, or nothing when its track is gone
 */
function lookAt(
  dependent: Dependent,
  madeId: string,
  successors: ReadonlyMap<string, string>,
): Look[] {
  const { routing, channel, holder } = dependent;
  const isDevice = holder !== dependent.track;
  const trackId = successors.get(dependent.track) ?? dependent.track;
  const holderId = isDevice ? holder : trackId;
  const holderGone = idIsGone(holderId);

  if (holderGone && (!isDevice || idIsGone(trackId))) {
    return [];
  }

  const made = LiveAPI.from(madeId);
  const name = made.getName();
  const typeProperty = `${routing}_type`;
  const channelProperty = `${routing}_channel`;
  // The only device whose routing the Live API has is a Compressor, and it
  // takes its source by id.
  const [typeParam, value, channelParam] = isDevice
    ? ["sidechainSourceTrackId", made.id, "sidechainChannel"]
    : [paramFor(typeProperty), name, paramFor(channelProperty)];
  const phrases = {
    typeParam,
    typeSaid: `${typeParam} "${value}"`,
    ...(channel != null && { channelSaid: `${channelParam} "${channel}"` }),
  };

  if (holderGone) {
    const label = `a Compressor on ${targetLabel(LiveAPI.from(trackId))}`;

    return [{ label, ...phrases }];
  }

  const on = LiveAPI.from(holderId);

  return [
    {
      label: targetLabel(on),
      ...phrases,
      type: { on, property: typeProperty, name },
      ...(channel != null && {
        channel: { on, property: channelProperty, name: channel },
      }),
    },
  ];
}

/**
 * Say which of one removed track's routings were lost.
 * @param looks - The routings looked at
 * @param lost - The types and channels that aren't where they should be
 * @returns What to say, or undefined when none was lost
 */
function lostDetail(
  looks: Look[],
  lost: ReadonlySet<WantedRouting>,
): string | undefined {
  const again: string[] = [];
  const refused: string[] = [];

  for (const look of looks) {
    const { label, type, channel, typeSaid, channelSaid } = look;

    if (type == null || lost.has(type)) {
      if (type != null && !isOffered(type)) {
        refused.push(`${label} ${look.typeParam}`);
      } else {
        const channelToo = channelSaid == null ? "" : ` and ${channelSaid}`;

        again.push(`${label} ${typeSaid}${channelToo}`);
      }
    } else if (channel != null && lost.has(channel)) {
      again.push(`${label} ${channelSaid}`);
    }
  }

  const parts = [
    ...listed("to set again", again),
    ...listed("which the new track can't take", refused),
  ];

  return parts.length === 0 ? undefined : parts.join("; ");
}

/**
 * Whether a routing offers the type it should have. The new track takes MIDI
 * in and puts audio out, so it can't stand in for every track.
 * @param type - The routing type
 * @returns False when its options leave the type out
 */
function isOffered(type: WantedRouting): boolean {
  const { on, property, name } = type;
  const options = on.getProperty(`available_${property}s`) as Array<{
    display_name: string;
  }> | null;

  return (
    options == null || options.some((option) => option.display_name === name)
  );
}

/**
 * List lost routings, the first ones by name.
 * @param what - What about them
 * @param routings - The routings, in words
 * @returns The list, or nothing when there are none
 */
function listed(what: string, routings: string[]): string[] {
  if (routings.length === 0) {
    return [];
  }

  const shown = routings.slice(0, MAX_LISTED).join(", ");
  const more =
    routings.length > MAX_LISTED
      ? `, and ${routings.length - MAX_LISTED} more`
      : "";

  return [`routing lost on other tracks, ${what}: ${shown}${more}`];
}
