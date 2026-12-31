// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { type MarkdownRenderer } from "vitepress";

type Token = ReturnType<MarkdownRenderer["parse"]>[number];

export interface PageHeading {
  level: string;
  /** The anchor VitePress gives it. */
  id: string;
  /** Index of its line in the body. */
  line: number;
}

/** The parts of a page's body that translation must not change. */
export interface PageStructure {
  /** Every block in order: paragraphs, list items, table cells, containers. */
  blocks: string[];
  headings: PageHeading[];
  codeBlocks: string[];
  inlineCode: string[];
  /**
   * Markdown link and image targets, marked when they have no text. Links in
   * HTML are part of their tag.
   */
  linkTargets: string[];
  /** HTML and Vue tags, with text a reader sees blanked out. */
  tags: string[];
  /** HTML comments, which include `<!--@include-->`. */
  comments: string[];
  /** `{{ ... }}` expressions. */
  expressions: string[];
  /**
   * Links, inline code, tags and comments again, in page order, with where HTML
   * has text. Those inside one paragraph are sorted, since word order differs
   * between languages.
   */
  order: string[];
  /**
   * Text around each `**` that shows as text instead of making bold. It happens
   * where a language has no spaces: a closing `**` after punctuation and before
   * a letter doesn't close.
   */
  strayBold: string[];
}

/** HTML tags that sit inside a sentence, so they can move with its words. */
const INLINE_TAG =
  /^<\/?(?:a|abbr|b|br|code|em|i|img|kbd|mark|small|span|strong|sub|sup)\b/i;

const TRANSLATED_ATTRIBUTE = /\s(title|alt|aria-label)="([^"]*)"/g;

const TAG_OR_COMMENT = /<!--[\S\s]*?-->|<\/?[a-z][^>]*>/gi;

/**
 * Stands in for the page's own path, which snippets (`<<< ../a.py`) resolve
 * against. Deep, so that every `../` counts. Nothing reads the files.
 */
const PLACEHOLDER_PATH = "/1/2/3/4/5/6/7/8/9/page.md";

const NO_TEXT = " (no text)";

/**
 * Read the structure of a page's body with VitePress's own Markdown parser.
 * @param md - VitePress Markdown renderer
 * @param body - The page's body
 * @returns Its structure
 * @throws Error when the Markdown doesn't parse, such as on a repeated anchor
 */
export function readPageStructure(
  md: MarkdownRenderer,
  body: string,
): PageStructure {
  const structure: PageStructure = {
    blocks: [],
    headings: [],
    codeBlocks: [],
    inlineCode: [],
    linkTargets: [],
    tags: [],
    comments: [],
    expressions: body.match(/{{[\S\s]*?}}/g) ?? [],
    order: [],
    strayBold: [],
  };

  for (const token of md.parse(body, { path: PLACEHOLDER_PATH })) {
    structure.blocks.push(blockName(token));

    if (token.type === "heading_open") {
      structure.headings.push(readHeading(token));
    } else if (token.type === "fence" || token.type === "code_block") {
      const { src = [] } = token as Token & { src?: string[] };

      structure.codeBlocks.push([token.info, ...src, token.content].join("\n"));
    } else if (token.type === "html_block" || token.type === "html_inline") {
      // A component alone on its line is an html_inline with no paragraph.
      structure.order.push(...readHtml(token.content, structure));
    } else if (token.type === "inline") {
      structure.strayBold.push(
        ...(token.children ?? [])
          .filter(({ type }) => type === "text")
          .flatMap(({ content }) => content.match(/.{0,12}\*\*.{0,12}/g) ?? []),
      );
      structure.order.push(
        ...(token.children ?? [])
          .flatMap((child, i, children) =>
            readInline(child, children.slice(i + 1), structure),
          )
          .toSorted(),
      );
    }
  }

  // The parser closes a container left open, so its tokens don't show it.
  structure.blocks.push(`${body.match(/^\s*:{3,}/gm)?.length ?? 0} ::: lines`);

  return structure;
}

/**
 * @param token - A block token
 * @returns A name that differs whenever the kind of block does
 */
function blockName(token: Token): string {
  if (token.type === "inline") {
    return token.content.trim() === "" ? "no text" : "text";
  }

  // The kind of an alert (`> [!NOTE]`) is in its metadata.
  const { type: kind = "" } = (token.meta ?? {}) as { type?: string };

  return [token.type, token.tag, kind].filter(Boolean).join(" ");
}

/**
 * @param token - A `heading_open` token
 * @returns The heading
 */
function readHeading(token: Token): PageHeading {
  const [start = 0, end = 1] = token.map ?? [];

  return {
    level: token.tag,
    id: String(token.attrGet("id")),
    // An underlined heading ends in a line of = or -
    line: token.markup.startsWith("#") ? start : end - 2,
  };
}

/**
 * @param token - A token inside a paragraph, heading or table cell
 * @param following - The tokens after it there
 * @param structure - Structure to add what it holds to
 * @returns What it holds, for `order`
 */
function readInline(
  token: Token,
  following: Token[],
  structure: PageStructure,
): string[] {
  if (token.type === "code_inline") {
    structure.inlineCode.push(token.content);

    return [`code ${token.content}`];
  }

  if (token.type === "html_inline") {
    return readHtml(
      token.content,
      structure,
      following.map(({ content }) => content).join(""),
    );
  }

  const target = token.attrGet("href") ?? token.attrGet("src");

  // VitePress's own "#" link beside a heading follows the heading's text.
  if (target == null || token.attrGet("class") === "header-anchor") {
    return [];
  }

  // An image's text is its own content, a link's is in the tokens it wraps.
  const end = following.findIndex(({ type }) => type === "link_close");
  const textTokens = token.type === "image" ? [token] : following.slice(0, end);
  const text = textTokens.map(({ content }) => content).join("");
  const link = target + (hasText(text) ? "" : NO_TEXT);

  structure.linkTargets.push(link);

  return [`link ${link}`];
}

/**
 * @param html - Raw HTML from the page
 * @param structure - Structure to add its tags and comments to
 * @param following - The rest of the sentence, when the HTML is one tag in it
 * @returns Its tags and comments for `order`, and "text" wherever there is some
 *   between two block tags. Inline tags there are sorted.
 */
function readHtml(
  html: string,
  structure: PageStructure,
  following = "",
): string[] {
  const order: string[] = [];
  let inline: string[] = [];
  let gapStart = 0;

  const closeGap = (end: number): void => {
    order.push(...inline.toSorted());

    if (hasText(html.slice(gapStart, end))) {
      order.push("text");
    }

    inline = [];
  };

  for (const match of html.matchAll(TAG_OR_COMMENT)) {
    const [item] = match;
    const end = match.index + item.length;

    if (!item.startsWith("<!--") && INLINE_TAG.test(item)) {
      const tag = normalizeTag(item);
      const isEmpty = !hasElementText(item, html.slice(end) + following);

      structure.tags.push(tag);
      inline.push(tag + (isEmpty ? NO_TEXT : ""));
      continue;
    }

    closeGap(match.index);
    gapStart = end;

    if (item.startsWith("<!--")) {
      structure.comments.push(item);
      order.push(item);
    } else {
      structure.tags.push(normalizeTag(item));
      order.push(normalizeTag(item));
    }
  }

  closeGap(html.length);

  return order;
}

/**
 * @param tag - An HTML tag
 * @returns The tag on one line, with the text of its translated attributes
 *   replaced by whether there is any
 */
function normalizeTag(tag: string): string {
  return tag
    .replaceAll(/\s+/g, " ")
    .replaceAll(
      TRANSLATED_ATTRIBUTE,
      (_match, name: string, text: string) =>
        ` ${name}="${text.trim() === "" ? "" : "..."}"`,
    );
}

/**
 * @param tag - An inline tag
 * @param rest - The HTML after it
 * @returns Whether there is text before the tag closes. False for a closing tag
 *   and for one that never closes.
 */
function hasElementText(tag: string, rest: string): boolean {
  const name = /^<([a-z]+)/i.exec(tag)?.[1];
  const end = name == null ? -1 : rest.search(new RegExp(`</${name}\\b`, "i"));

  return end !== -1 && hasText(rest.slice(0, end));
}

/**
 * @param html - Text that may hold tags and comments
 * @returns Whether a reader would see anything but those
 */
function hasText(html: string): boolean {
  return html.replaceAll(TAG_OR_COMMENT, "").trim() !== "";
}
