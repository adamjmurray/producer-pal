// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { type ListArg } from "#src/tools/shared/validation/lists/list-lengths.ts";
import {
  type NamedTarget,
  type NoteEntry,
  type TargetSkip,
} from "#src/tools/shared/validation/lists/named-targets.ts";
import { type WithPieces } from "./entry-pieces.ts";

export type MaybePromise<T> = T | Promise<T>;

/**
 * What a target's write goes over: a session slot, or a stretch of one
 * arrangement lane. A later target that goes over all of it makes the earlier
 * write pointless; one that goes over part of it cuts the earlier one short.
 */
export type Cover =
  | {
      /** The slot, as a path ("t2/s1") */
      slot: string;
    }
  | {
      /** The lane, as a path ("t0", "t0/l1") */
      lane: string;
      /** The stretch, in beats */
      from: number;
      to: number;
      /** How an entry names the stretch ("t0[5|1]") */
      as: string;
    };

/** A target the tool will write to. */
export interface AppliedTarget<P> {
  /** The caller's spelling; it addresses this target's skip entries */
  named: NamedTarget;
  /** The resolved identity: same key, same object, whatever the spelling */
  key?: string;
  /**
   * The identities of every object it acts on, for a target that acts on
   * several (a name that matches many locators). Use instead of `key`.
   */
  keys?: string[];
  /** What the write goes over, for a later target to replace or cut short */
  covers?: Cover[];
  /**
   * What the caller's path named when the call began, for a tool with
   * `locate`: the object's id, or null when nothing was there. Left out for an
   * id, or when the tool can't tell.
   */
  atStart?: string | null;
  skip?: undefined;
  data: P;
}

/** A target that parsed but can't be applied: it gets a skip entry. */
export interface SkippedTarget {
  named: NamedTarget;
  key?: undefined;
  keys?: undefined;
  covers?: undefined;
  /** As on an applied target: what the caller's path named at the start */
  atStart?: string | null;
  /** Why, in the words a lone target throws */
  skip: string;
  data?: undefined;
}

export type Target<P> = AppliedTarget<P> | SkippedTarget;

/**
 * Where a tool's path-named objects sit, for a tool whose targets can move each
 * other's paths. A skip entry keeps the caller's spelling, so once a path no
 * longer names the object the target was found at, the pipeline adds where that
 * object is now.
 */
export interface Locate<Checked> {
  /**
   * The id of the object a path names now, as the tool's own lookup reads it;
   * null when it names nothing.
   */
  idAt: (path: string, checked: Checked) => string | null;
  /**
   * Where an object sits now and what to call it, with the path spelled the way
   * the caller spelled `spelled`; undefined when it is gone or has no path.
   */
  whereIs: (
    id: string,
    spelled: string,
  ) => { path: string; noun: string } | undefined;
}

/** What every hook of a call shares. */
export interface Call {
  ctx: Partial<ToolContext>;
  /** Warns that a whole-call param did nothing: `X ignored: reason` */
  ignored: (params: string | readonly string[], why: string) => void;
  /**
   * Say that something the whole call changes (the transport, a song-level
   * value) has changed Live. A throw from `before` or `settle` then says
   * `already changed: <phrases>`, so the caller isn't told only that it failed.
   * @param phrase - What landed, in a few words ("loop")
   */
  landed: (phrase: string) => void;
}

/** What one target's write hands the pipeline. */
export interface Step<Checked, Planned = undefined> {
  /** The target's place in the call, in the order named */
  index: number;
  checked: Checked;
  /** What the plan worked out for this target */
  planned: Planned;
  call: Call;
  /**
   * Say that something of this target has changed Live. A throw after this
   * keeps the target's normal entry, with a detail naming what landed.
   * @param phrase - What landed, in a few words ("name")
   * @param partial - Entry fields known so far, for that entry
   */
  landed: (phrase: string, partial?: Record<string, unknown>) => void;
  /**
   * Say that what this target declared in `covers` really was written. A target
   * that declares covers must call this once the ground is written, even if a
   * later step of its write throws: a replaced or cut-short earlier target is
   * only said to be so when the later write that covers it landed.
   */
  coverLanded: () => void;
}

/** What happened to one target. */
export type Outcome = "written" | "skipped" | "superseded";

/** One target's entry: its own, or the pipeline's skip or note. */
export type AnyEntry<E> = E | TargetSkip | NoteEntry;

/** The whole call, once every target has had its turn. */
export interface Done<P, Checked, E> {
  targets: Array<Target<P>>;
  checked: Checked;
  /** One per target, in the order named */
  entries: Array<AnyEntry<E>>;
  /** The extra entries each target's write made, in the order named */
  pieces: E[][];
  outcomes: Outcome[];
  /**
   * The targets a later one went over only part of. Their entries already say
   * so; a tool that finds the same thing out itself needn't say it twice.
   */
  shortened: ReadonlySet<number>;
}

/** What the targets make of each other, known before the first write. */
export interface Superseded {
  /** The targets nothing will write: skipped, named again, or replaced */
  unwritten: ReadonlySet<number>;
  /** Each target a later one goes over only part of, and those later targets */
  shortenedBy: ReadonlyMap<number, number[]>;
}

/** What the plan decides before the first write. */
export interface Plan<Planned = undefined> {
  /** The targets' indexes in the order to write them; call order when absent */
  order?: number[];
  /** What each target's write needs to know, by the target's index */
  each?: Planned[];
}

/** What a write tool returns: the lone entry, or one entry per target. */
export type PipelineResult<E> = E | Array<AnyEntry<E>>;

/**
 * How one write tool fills in the pipeline. `Parsed` is the call as the tool
 * reads it once, so a param that warns when read is read once.
 */
export interface WriteSpec<
  Args,
  Parsed,
  P,
  Checked,
  E extends object,
  Planned = undefined,
> {
  tool: string;
  words: {
    /** What to re-run for after the deadline, e.g. "target" */
    rerun: string;
  };
  /** Stage 1: read and refuse a malformed call. A throw refuses the call. */
  parse: (args: Args, call: Call) => Parsed;
  /** Lists to compare for length, checked before anything is written */
  lists?: (parsed: Parsed) => ListArg[];
  /** Stage 2: name the targets. Reads only; a throw refuses the call. */
  targets: (parsed: Parsed, call: Call) => Array<Target<P>>;
  /** Stage 3: look things up, never write. A throw refuses the call. */
  check: (
    parsed: Parsed,
    targets: Array<Target<P>>,
    call: Call,
  ) => MaybePromise<Checked>;
  /**
   * Stage 3b: write what the call as a whole changes (tempo, the transport),
   * once, before the first target. Runs after every refusal the earlier stages
   * can make, so a refused call has written nothing. A throw ends the call; it
   * names what `call.landed` had recorded. Everything it writes must be noted
   * with `call.landed`: a change not noted counts as no change.
   */
  before?: (checked: Checked, call: Call) => MaybePromise<void>;
  /**
   * Whether a lone target that is skipped makes the call throw. It does unless
   * this says otherwise: a call that changed something else keeps the skip
   * as its answer, so the error doesn't hide what landed.
   */
  loneSkipThrows?: (checked: Checked) => boolean;
  /**
   * Stage 4a: decide the order the targets are written in, and what each needs
   * to know. Pure: it reads what the earlier stages found and writes nothing.
   * A target a later one goes over only part of has to be written before that
   * later one, or its write lands on top of it.
   */
  plan?: (
    targets: Array<Target<P>>,
    checked: Checked,
    call: Call,
    superseded: Superseded,
  ) => Plan<Planned>;
  /**
   * Stage 4b: write one target. A throw becomes that target's entry. It may
   * answer with extra entries too (a split clip's pieces): see `withPieces`.
   */
  write: (
    target: AppliedTarget<P>,
    step: Step<Checked, Planned>,
  ) => MaybePromise<E | WithPieces<E>>;
  /**
   * Whether a written target or `call.landed` counts as changing the Set, which
   * decides if Node closes an undo step. Yes unless this says no: for a tool
   * whose writes can leave the Set alone (firing a clip), which then calls
   * `markSetChanged()` where it does change it.
   */
  landingsChangeSet?: (checked: Checked) => boolean;
  /**
   * Stage 5: once every target has had its turn: paths, focus, warnings. It may
   * await a write that needs every entry first (a transform over all the
   * copies). A throw after any target was written keeps every entry and adds a
   * warning (with what `call.landed` recorded); with nothing written, it ends
   * the call, naming what `call.landed` recorded.
   */
  settle?: (done: Done<P, Checked, E>, call: Call) => MaybePromise<void>;
  /**
   * For a tool whose targets can move each other's paths (an earlier target
   * deletes, inserts or moves what a later path named). After `settle`, a
   * skipped target whose path no longer names what it did at the start says
   * where that object is now. Costs nothing when nothing moved.
   */
  locate?: Locate<Checked>;
  /**
   * Whether a written target changed something Live renders into a frozen
   * track's audio (notes, a device). After `settle`, the entry of each one that
   * is on a frozen track says it isn't heard. Go by what landed, not by what
   * the call asked for: `landed` holds the phrases the write gave
   * `step.landed`, and `entry` is the target's own.
   */
  unheardWhenFrozen?: (
    target: AppliedTarget<P>,
    checked: Checked,
    entry: object,
    landed: readonly string[],
  ) => boolean;
}
