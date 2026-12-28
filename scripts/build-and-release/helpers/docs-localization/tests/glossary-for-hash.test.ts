// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { describe, expect, it } from "vitest";
import { glossaryForHash } from "../glossary-for-hash.ts";

const GLOSSARY = `# French terms

| English  | French   |
| -------- | -------- |
| REST API | API REST |
| track    | piste    |

Style:

- Write "application", not "app".
`;

const PAGE = "Mute the track.";

describe("glossaryForHash", () => {
  it("keeps the text around the tables and the rows the page uses", () => {
    expect(glossaryForHash(GLOSSARY, PAGE)).toBe(`# French terms

| track | piste |

Style:

- Write "application", not "app".
`);
  });

  it.each([
    ["another case", "Use the rest api."],
    ["part of a longer word", "Two REST APIs."],
    ["a line break", "Use the REST\n  API."],
    ["a line break in a quote", "> use the REST\n> API"],
    ["words joined by a hyphen", "A REST-API client."],
    ["words with extra spaces", "A REST  API client."],
  ])("finds a term in %s", (_name, page) => {
    expect(glossaryForHash(GLOSSARY, page)).toContain(
      "| REST API | API REST |",
    );
  });

  it("finds a term with a hyphen in a page that has a space", () => {
    const row = "| plug-in | plugiciel |";

    expect(glossaryForHash(row, "A plug in.")).toBe(row);
    expect(glossaryForHash(row, "Plug it in.")).toBe("");
  });

  it("ignores a change to a row the page doesn't use", () => {
    const changed = GLOSSARY.replace("API REST", "interface REST");

    expect(glossaryForHash(changed, PAGE)).toBe(
      glossaryForHash(GLOSSARY, PAGE),
    );
  });

  it("ignores the header, the separator and padding", () => {
    // What the formatter does to every row when a longer term is added
    const padded = GLOSSARY.replace("| English  |", "| English term   |")
      .replace("| -------- |", "| :------------- |")
      .replace("| track    |", "| track          |")
      .replace("| REST API |", "| time signature | métrique |\n| REST API |");

    expect(glossaryForHash(padded, "Mute the English track. ---")).toBe(
      glossaryForHash(GLOSSARY, PAGE),
    );
  });

  it.each([
    ["a used row", "piste ", "voie "],
    ["a line outside the tables", "not", "never"],
  ])("notices a change to %s", (_name, before, after) => {
    const changed = GLOSSARY.replace(before, after);

    expect(changed).not.toBe(GLOSSARY);
    expect(glossaryForHash(changed, PAGE)).not.toBe(
      glossaryForHash(GLOSSARY, PAGE),
    );
  });

  it("keeps rows it can't read as a term, whatever the page says", () => {
    const rows = String.raw`| a \| b | c |` + "\n| x | y | z |";

    expect(glossaryForHash(rows, PAGE)).toBe(rows);
  });
});
