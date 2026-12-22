// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { manageOffered } from "#src/tools/shared/remote-script/remote-script-setup.ts";
import { validateIdType } from "#src/tools/shared/validation/id-validation.ts";
import { isReturnSlotPosition } from "#src/tools/shared/validation/position-parsing.ts";
import { duplicateEnvelopeClip } from "../clip/slot-copy/duplicate-envelope-clip.ts";
import { requireSceneIndex } from "#src/tools/shared/validation/object-path-for-api.ts";
import {
  type AppliedTarget,
  type MaybePromise,
} from "#src/tools/shared/write-pipeline/write-pipeline-types.ts";
import {
  duplicateArrangementClipToSlot,
  duplicateClipSlot,
} from "../clip/slot-copy/duplicate-clip-slot.ts";
import { duplicateChain } from "../device/duplicate-chain.ts";
import { duplicateDevice } from "../device/duplicate-device.ts";
import {
  duplicateDrumPad,
  resolveSourcePad,
} from "../device/pad/duplicate-drum-pad.ts";
import {
  PAD_TO_NEW_TRACK,
  duplicateDrumPadToTrack,
} from "../device/pad/drum-pad-to-track.ts";
import { runLaneCopy } from "../sources/copy-clip-to-lane.ts";
import {
  duplicateScene,
  duplicateSceneToArrangement,
} from "../sources/duplicate-scene.ts";
import {
  duplicateTrackCopy,
  regularTrackIndex,
} from "../sources/duplicate-track.ts";
import {
  type CopyBody,
  type CopyLabel,
  type CopyPayload,
  type DuplicateCall,
  type DuplicateStep,
  type DuplicateRun,
} from "./duplicate-call-types.ts";
import {
  envelopeLossFor,
  liveObject,
  meterOf,
  scenePass,
  slotSourceFor,
} from "./duplicate-run.ts";
import { writeArrangementCopy } from "./write-arrangement-copy.ts";

/**
 * Make one copy.
 * @param run - The call's shared state
 * @param target - The copy
 * @param step - The copy's turn in the call
 * @returns The copy's entry, as a promise only when the copy awaits
 * @throws Error when nothing of the copy landed
 */
export function writeDuplicateCopy(
  run: DuplicateRun,
  target: AppliedTarget<CopyPayload>,
  step: DuplicateStep,
): MaybePromise<object> {
  const { body, label } = target.data;
  const call = step.checked;

  switch (body.kind) {
    case "track":
      return writeTrack(body.sourceId, label, call, step);
    case "scene":
      return writeScene(body.sourceId, label, call, run);
    case "scene-arrangement":
      return writeSceneArrangement(body, label, call, step, run);
    case "slot":
      return writeSlotCopy(body, label, run, step);
    case "arrangement":
      return writeArrangementCopy(body, label, target.named, step, run);
    case "lane":
      return writeLane(body, step, run);
    default:
      return writeChainCopy(body, label, run);
  }
}

// --- Helpers below main export ---

/**
 * A skip an entry says it is becomes the throw that makes it one, so the
 * pipeline knows nothing landed; anything else landed whatever it covers.
 * @param entry - What a copy worker answered
 * @param step - The copy's turn in the call
 * @returns The entry
 * @throws Error carrying the skip's detail
 */
function landed(entry: object, step: DuplicateStep): object {
  const skip = entry as { ok?: false; detail?: string };

  if (skip.ok === false) {
    throw new Error(skip.detail);
  }

  step.coverLanded();

  return entry;
}

/**
 * Copy a clip into a clip slot.
 * @param body - The copy
 * @param label - Its name and color
 * @param run - The call's shared state
 * @param step - The copy's turn in the call
 * @returns The copy's entry
 * @throws Error carrying the skip's detail when no copy landed
 */
async function writeSlotCopy(
  body: Extract<CopyBody, { kind: "slot" }>,
  label: CopyLabel,
  run: DuplicateRun,
  step: DuplicateStep,
): Promise<object> {
  const clip = liveObject(run, body.sourceId);
  const slot = body.slot;

  // The draft only plans an envelope clip into a return track's slot.
  if (isReturnSlotPosition(slot)) {
    const loss = await envelopeLossFor(run, clip, {
      kind: "return",
      index: slot.returnIndex,
    });

    return landed(
      duplicateEnvelopeClip(clip, slot, label.name, label.color, loss),
      step,
    );
  }

  // An arrangement clip is re-created, which says what that drops itself.
  const loss =
    clip.trackIndex == null || clip.sceneIndex == null
      ? null
      : await envelopeLossFor(run, clip, {
          kind: "regular",
          index: slot.trackIndex,
        });
  // Read after the await: the clip's place is only good as of now.
  const { trackIndex, sceneIndex } = clip;

  // An arrangement clip has no slot to read from, so it is re-created.
  if (trackIndex == null || sceneIndex == null) {
    return landed(
      duplicateArrangementClipToSlot(clip, slot, label.name, label.color),
      step,
    );
  }

  return landed(
    duplicateClipSlot(
      trackIndex,
      sceneIndex,
      slot.trackIndex,
      slot.sceneIndex,
      loss,
      label.name,
      label.color,
      slotSourceFor(run, clip, slot.trackIndex),
    ),
    step,
  );
}

/**
 * Copy a track from the source itself.
 * @param sourceId - The source track's id
 * @param label - The copy's name and color
 * @param call - The call, as read
 * @param step - The copy's turn in the call
 * @returns The copy's entry
 */
function writeTrack(
  sourceId: string,
  label: CopyLabel,
  call: DuplicateCall,
  step: DuplicateStep,
): object {
  // Read fresh: a copy made for an earlier source moves this one along.
  const trackIndex = regularTrackIndex(validateIdType(sourceId, "track"));

  return duplicateTrackCopy(
    trackIndex,
    { name: label.name, color: label.color },
    {
      withoutClips: call.withoutClips,
      withoutDevices: call.withoutDevices,
      routeToSource: call.args.routeToSource,
    },
    step.landed,
  );
}

/**
 * Copy a scene in the session. Each copy is made from the last one that
 * landed, which puts the copies in the order named.
 * @param sourceId - The source scene's id
 * @param label - The copy's name and color
 * @param call - The call, as read
 * @param run - The call's shared state
 * @returns The copy's entry
 */
function writeScene(
  sourceId: string,
  label: CopyLabel,
  call: DuplicateCall,
  run: DuplicateRun,
): object {
  const from = validateIdType(run.lastScene.get(sourceId) ?? sourceId, "scene");
  const sceneIndex = requireSceneIndex(from);

  const copy = duplicateScene(
    sceneIndex,
    label.name,
    label.color,
    call.withoutClips,
  );

  run.lastScene.set(sourceId, copy.id);

  return copy;
}

/**
 * Copy a scene's clips onto the arrangement.
 * @param body - The copy
 * @param label - Its name, color and length
 * @param call - The call, as read
 * @param step - The copy's turn in the call
 * @param run - The call's shared state
 * @returns The copy's entry
 */
async function writeSceneArrangement(
  body: Extract<CopyBody, { kind: "scene-arrangement" }>,
  label: CopyLabel,
  call: DuplicateCall,
  step: DuplicateStep,
  run: DuplicateRun,
): Promise<object> {
  const { numerator, denominator } = meterOf(run);

  return landed(
    await duplicateSceneToArrangement(
      body.sourceId,
      body.startBeats,
      label.name,
      label.color,
      call.withoutClips,
      label.length,
      numerator,
      denominator,
      run.context,
      run.ledger,
      // A scene copied without clips has nothing to read.
      call.withoutClips === true ? undefined : scenePass(run, body.sourceId),
    ),
    step,
  );
}

/**
 * Copy a lane's clips onto a lane, or a main lane.
 * @param body - The copy
 * @param step - The copy's turn in the call
 * @param run - The call's shared state
 * @returns The destination's entry
 */
function writeLane(
  body: Extract<CopyBody, { kind: "lane" }>,
  step: DuplicateStep,
  run: DuplicateRun,
): object {
  const { numerator, denominator } = meterOf(run);

  return landed(
    runLaneCopy(
      body.entry,
      body.target,
      run.takeLaneName,
      { songTimeSigNumerator: numerator, songTimeSigDenominator: denominator },
      run.ledger,
      run.context,
    ),
    step,
  );
}

/**
 * Copy a device, a rack chain or a drum pad.
 * @param body - The copy
 * @param label - Its name
 * @param run - The call's shared state
 * @returns The copy's entry, as a promise when it awaits the remote script
 */
function writeChainCopy(
  body: Extract<CopyBody, { kind: "device" | "chain" | "pad" }>,
  label: CopyLabel,
  run: DuplicateRun,
): MaybePromise<object> {
  // Read fresh: an earlier copy inserted at or before the source's own index
  // shifts it up, so reusing an object would copy whatever moved into its place.
  if (body.kind === "pad") {
    const source = resolveSourcePad(validateIdType(body.sourceId, "drum-pad"));
    // Never undefined: a pad with no destination was refused up front.
    const toPath = body.toPath as string;

    if (toPath.trim() === PAD_TO_NEW_TRACK) {
      return duplicateDrumPadToTrack(source, label.name, {
        deadline: run.context.deadline,
        manage: manageOffered(run.context),
      });
    }

    const { entry, layeredIds } = duplicateDrumPad(source, toPath, label.name);

    if (layeredIds != null) {
      run.layeredPads.set(entry, layeredIds);
    }

    return entry;
  }

  return body.kind === "chain"
    ? duplicateChain(
        validateIdType(body.sourceId, "chain"),
        body.toPath,
        label.name,
      )
    : duplicateDevice(
        validateIdType(body.sourceId, "device"),
        body.toPath,
        label.name,
        run.context.deadline,
      );
}
