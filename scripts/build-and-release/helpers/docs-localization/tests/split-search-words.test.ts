// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { runInNewContext } from "node:vm";
import MiniSearch from "minisearch";
import { describe, expect, it } from "vitest";
import { splitSearchWords } from "../../../../../docs/.vitepress/localization/split-search-words.ts";

describe("splitSearchWords", () => {
  it.each([
    "Drag the device onto a MIDI track, then pick Producer Pal.",
    "Wähle die Bedienoberfläche in Einstellungen → Link, Tempo & MIDI.",
    "npx producer-pal ppal-create-clip create_clip Node.js",
  ])("splits text with no Japanese as the search library does: %s", (text) => {
    expect(splitSearchWords(text)).toStrictEqual(
      text.split(/[\n\r\p{Z}\p{P}]+/u),
    );
  });

  it("splits a Japanese sentence into words", () => {
    expect(
      splitSearchWords("デバイスをMIDIトラックにドラッグします。"),
    ).toStrictEqual(
      expect.arrayContaining(["デバイス", "MIDI", "トラック", "ドラッグ"]),
    );
  });

  it("lets the search find a word from the middle of a Japanese sentence", () => {
    const search = new MiniSearch({
      fields: ["text"],
      tokenize: splitSearchWords,
    });

    search.add({
      id: 1,
      text: "環境設定でコントロールサーフェスを選び、Ableton Liveを再起動します。",
    });

    for (const query of ["コントロールサーフェス", "Ableton", "再起動"]) {
      expect(search.search(query, { prefix: true })).toHaveLength(1);
    }
  });

  it("uses nothing outside its own body, since its source is what ships", () => {
    // A fresh context has none of this module's scope, like the page.
    const shipped = runInNewContext(
      `(${splitSearchWords.toString()})`,
    ) as typeof splitSearchWords;

    expect(Array.from(shipped("MIDIトラック"))).toStrictEqual([
      "MIDI",
      "トラック",
    ]);
  });
});
