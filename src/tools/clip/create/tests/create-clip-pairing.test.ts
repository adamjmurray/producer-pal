// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { describe, expect, it } from "vitest";
import { capturedWarnings } from "#src/shared/max/v8-warning-capture.ts";
import { createClip } from "../create-clip.ts";
import {
  setupArrangementClipMocks,
  setupMultiSessionAudioClipMocks,
  setupSessionAudioClipMocks,
} from "./create-clip-test-helpers.ts";
import { twoSessionSlots } from "./notes/session-slot-test-helpers.ts";

describe("createClip - per-position timing params", () => {
  it("gives each position its own length", async () => {
    const [first, second] = twoSessionSlots();

    await createClip({ path: "t0/s0,t0/s1", length: "1bar,2bar" });

    expect(first.clipSlot.call).toHaveBeenCalledWith("create_clip", 4);
    expect(second.clipSlot.call).toHaveBeenCalledWith("create_clip", 8);
  });

  it("applies a single length to every position", async () => {
    const [first, second] = twoSessionSlots();

    await createClip({ path: "t0/s0,t0/s1", length: "2bar" });

    expect(first.clipSlot.call).toHaveBeenCalledWith("create_clip", 8);
    expect(second.clipSlot.call).toHaveBeenCalledWith("create_clip", 8);
  });

  it("gives each position its own time signature", async () => {
    const [first, second] = twoSessionSlots();

    await createClip({ path: "t0/s0,t0/s1", timeSignature: "4/4,3/4" });

    expect(first.clip.set).toHaveBeenCalledWith("signature_numerator", 4);
    expect(second.clip.set).toHaveBeenCalledWith("signature_numerator", 3);
  });

  it("says once that a beat in notes is past the bar, naming the meter it broke", async () => {
    twoSessionSlots();

    // Beat 7 fits 6/8 (the next bar's downbeat) but not 4/4 or 3/4.
    await createClip({
      path: "t0/s0,t0/s1",
      notes: "C3 1|1,7 D3 1|7",
      timeSignature: "6/8,4/4",
    });

    expect(capturedWarnings()).toStrictEqual([
      "Beat 7 exceeds the bar (beatsPerBar=4); it will land in a later bar — did you mean a higher bar number?",
    ]);
  });

  it("gives each position its own region start", async () => {
    const [first, second] = twoSessionSlots();

    await createClip({
      path: "t0/s0,t0/s1",
      start: "1|1,2|1",
      length: "2bar",
    });

    expect(first.clip.set).toHaveBeenCalledWith("loop_start", 0);
    expect(second.clip.set).toHaveBeenCalledWith("loop_start", 4);
  });

  it("gives each position its own firstStart", async () => {
    const [first, second] = twoSessionSlots();

    await createClip({
      path: "t0/s0,t0/s1",
      looping: true,
      length: "4bar",
      firstStart: "1|1,3|1",
    });

    expect(first.clip.set).toHaveBeenCalledWith("start_marker", 0);
    expect(second.clip.set).toHaveBeenCalledWith("start_marker", 8);
  });

  it("refuses a list that names a different number of positions", async () => {
    twoSessionSlots();

    await expect(
      createClip({ path: "t0/s0,t0/s1", length: "1bar,2bar,3bar" }),
    ).rejects.toThrow("path names 2 entries but length names 3 entries");
  });

  // A trailing comma isn't an entry, so this is a short list, not one value.
  it("refuses a short list before creating anything", async () => {
    const [first] = twoSessionSlots();

    await expect(
      createClip({ path: "t0/s0,t0/s1", timeSignature: "3/4," }),
    ).rejects.toThrow("path names 2 entries but timeSignature names 1 entry");

    expect(first.clipSlot.call).not.toHaveBeenCalledWith(
      "create_clip",
      expect.anything(),
    );
  });

  it("refuses an empty entry rather than guessing", async () => {
    twoSessionSlots();

    await expect(
      createClip({ path: "t0/s0,t0/s1", length: "1bar,," }),
    ).rejects.toThrow('invalid length "1bar,," - it has an empty entry');
  });

  // With one position there is no list to pair, so the value stays whole.
  it("takes a whole timeSignature literally when the call names one position", async () => {
    const [first] = twoSessionSlots();

    await expect(
      createClip({ path: "t0/s0", timeSignature: "4/4,3/4" }),
    ).rejects.toThrow("Time signature must be in format");

    expect(first.clipSlot.call).not.toHaveBeenCalledWith(
      "create_clip",
      expect.anything(),
    );
  });
});

describe("createClip - per-position sampleFile", () => {
  it("gives each position its own sample", async () => {
    const { clipSlots } = setupMultiSessionAudioClipMocks([0, 1]);

    await createClip({
      path: "t0/s0,t0/s1",
      sampleFile: "/samples/kick.wav,/samples/snare.wav",
    });

    expect(clipSlots[0]?.call).toHaveBeenCalledWith(
      "create_audio_clip",
      "/samples/kick.wav",
    );
    expect(clipSlots[1]?.call).toHaveBeenCalledWith(
      "create_audio_clip",
      "/samples/snare.wav",
    );
  });

  it("applies a single sample to every position", async () => {
    const { clipSlots } = setupMultiSessionAudioClipMocks([0, 1]);

    await createClip({ path: "t0/s0,t0/s1", sampleFile: "/samples/kick.wav" });

    for (const clipSlot of clipSlots) {
      expect(clipSlot.call).toHaveBeenCalledWith(
        "create_audio_clip",
        "/samples/kick.wav",
      );
    }
  });

  // The only way to name a file whose own path has a comma in it.
  it("takes the whole value literally when the call names one position", async () => {
    const { clipSlot } = setupSessionAudioClipMocks();

    await createClip({ path: "t0/s0", sampleFile: "/samples/kick, snare.wav" });

    expect(clipSlot.call).toHaveBeenCalledWith(
      "create_audio_clip",
      "/samples/kick, snare.wav",
    );
  });

  it("reads each value whole beside another with a different comma count", async () => {
    const { clipSlot } = setupSessionAudioClipMocks();

    await createClip({
      path: "t0/s0",
      name: "Kick, Snare",
      sampleFile: "/samples/kick, snare, hat.wav",
    });

    expect(clipSlot.call).toHaveBeenCalledWith(
      "create_audio_clip",
      "/samples/kick, snare, hat.wav",
    );
  });

  it("reads \\, as a comma in the path, across several positions", async () => {
    const { clipSlots } = setupMultiSessionAudioClipMocks([0, 1]);

    await createClip({
      path: "t0/s0,t0/s1",
      sampleFile: "/samples/kick\\, hard.wav",
    });

    for (const clipSlot of clipSlots) {
      expect(clipSlot.call).toHaveBeenCalledWith(
        "create_audio_clip",
        "/samples/kick, hard.wav",
      );
    }
  });

  // Pinned: `\\,` is a comma everywhere, so a backslash right before a comma in
  // a Windows path is read as an escape and dropped.
  it("drops the backslash before an escaped comma, even with one position", async () => {
    const { clipSlot } = setupSessionAudioClipMocks();

    await createClip({ path: "t0/s0", sampleFile: "C:\\dir\\,x.wav" });

    expect(clipSlot.call).toHaveBeenCalledWith(
      "create_audio_clip",
      "C:\\dir,x.wav",
    );
  });

  it("pairs a list whose entries hold escaped commas and backslashes", async () => {
    const { clipSlots } = setupMultiSessionAudioClipMocks([0, 1]);

    await createClip({
      path: "t0/s0,t0/s1",
      sampleFile: "/samples/kick\\, hard.wav,C:\\samples\\snare.wav",
    });

    expect(clipSlots[0]?.call).toHaveBeenCalledWith(
      "create_audio_clip",
      "/samples/kick, hard.wav",
    );
    expect(clipSlots[1]?.call).toHaveBeenCalledWith(
      "create_audio_clip",
      "C:\\samples\\snare.wav",
    );
  });

  it("refuses a sample list that names a different number of positions", async () => {
    setupMultiSessionAudioClipMocks([0, 1]);

    await expect(
      createClip({ path: "t0/s0,t0/s1", sampleFile: "/a.wav,/b.wav,/c.wav" }),
    ).rejects.toThrow("path names 2 entries but sampleFile names 3 entries");
  });
});

describe("createClip - positions asking for the same timing", () => {
  // Their notes are read once, so what the reading says is said once.
  it("reads the notes once between them", async () => {
    twoSessionSlots();

    await createClip({ path: "t0/s0,t0/s1", notes: "C3" });

    expect(capturedWarnings()).toHaveLength(1);
  });

  it("reads them again for a position with its own timing", async () => {
    twoSessionSlots();

    await createClip({ path: "t0/s0,t0/s1", notes: "C3", length: "1bar,2bar" });

    expect(capturedWarnings()).toHaveLength(2);
  });
});

describe("createClip - commas in text values beside several positions", () => {
  // Pinned: with several positions an unescaped comma splits the value, so a
  // name with a comma lands as two names.
  it("splits a name with a comma into one per position", async () => {
    const [first, second] = twoSessionSlots();

    await createClip({ path: "t0/s0,t0/s1", name: "Verse, take 2" });

    expect(first.clip.set).toHaveBeenCalledWith("name", "Verse");
    expect(second.clip.set).toHaveBeenCalledWith("name", "take 2");
  });

  it("keeps the comma when it is escaped", async () => {
    const [first, second] = twoSessionSlots();

    await createClip({ path: "t0/s0,t0/s1", name: "Verse\\, take 2" });

    expect(first.clip.set).toHaveBeenCalledWith("name", "Verse, take 2");
    expect(second.clip.set).toHaveBeenCalledWith("name", "Verse, take 2");
  });

  // Pinned: a comma-bearing text value that names a different number of
  // entries than there are positions is refused, whichever param it is.
  it("refuses text values whose comma counts differ from the positions", async () => {
    setupArrangementClipMocks();

    await expect(
      createClip({
        path: "t0[1|1],t0[5|1]",
        name: "Verse, part 2",
        sampleFile: "/a/b, c, d.wav",
      }),
    ).rejects.toThrow("path names 2 entries but sampleFile names 3 entries.");
  });
});
