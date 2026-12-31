# Translating the Docs Site

The docs site is in English, with some pages in other languages. So far, in
German, Spanish, French, Italian and Japanese: the homepage, Getting Started,
Usage Examples and the install guide.

A coding-agent CLI writes the translations on a developer's machine, using their
existing subscription. The translated files are committed, so the deploy never
calls a model and people can correct the files by hand.

## How it fits together

- English pages stay at the site root. German pages live in `docs/de/`, with the
  same paths, and are served from `/de/`.
- **A page is translated when its file exists.** There is no other list. The
  language picker, links, nav, hreflang tags and sitemap all look for the file.
- A link on a German page goes to the German version of the target if there is
  one, and to the English page otherwise. This is decided when the site is
  built. The translated files keep the English link targets, so they don't go
  stale when another page is translated.
- Nav and sidebar entries that lead to an English page have an "EN" badge. Links
  in a page's text have `hreflang="en"` instead. Nav and sidebar entries and
  homepage buttons don't, since VitePress has no setting for it.
- The language picker lists the languages the page exists in, with the current
  one checked, and is hidden when there is only one. The built-in picker links
  to pages that don't exist and doesn't mark the current language, so we replace
  three small VitePress components with our own in `docs/.vitepress/theme/nav/`.

  **Check on VitePress upgrades:** `config.ts` swaps `VPNavBarTranslations`,
  `VPNavBarExtra` (the "..." menu) and `VPNavScreenTranslations` (phones) by
  file name, and ours use its internal `VPFlyout` and `VPSwitchAppearance`. It
  swaps `VPHomeContent` too, for the note below.

- Every translated page ends with a note that it is machine-translated, linking
  to `/support/translations` in the same language. That page tells readers how
  to correct a translation. The homepage has no theme slot there, so
  `theme/VPHomeContent.vue` adds the note.
- Below the note, an "Edit this page" link opens the translated file in GitHub's
  editor, on `dev`, since pull requests go there. English pages and the homepage
  don't have it. The help page names the link, so its text is both in
  `strings.ts` and in the glossary. A test fails when the translated help page
  and `strings.ts` differ.

- The English homepage, and no other page, suggests the translated one in a
  short line at the top, when the visitor's browser prefers a language the site
  has. An English entry earlier in the browser's list means no suggestion. It
  never redirects, and it is added in the browser, so the built HTML has none of
  it.

  **Privacy rule:** store nothing except one fixed flag, in localStorage, and
  only when the visitor clicks close: no language, time or ID. Send nothing to
  any other site. This is what lets the feature do without a cookie banner. The
  browser may fetch the linked page's own file from our site early, as VitePress
  does for any visible link.

- Search covers one language at a time. On the German site it finds only
  translated pages. Japanese has no spaces between words, so
  `split-search-words.ts` splits it into words for the search index and for what
  the reader types.

The site's code is in `docs/.vitepress/localization/`, and the script is in
`scripts/build-and-release/helpers/docs-localization/`. Each language has a
folder in `docs/.vitepress/localization/` with three files:

| File          | What it holds                                                                                                                     |
| ------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| `strings.ts`  | Nav labels, footer, search labels, site title, "chat in German" and "machine-translated" notes, homepage suggestion and animation |
| `glossary.md` | How to translate music and Ableton Live terms, and style rules                                                                    |
| `keywords.md` | Search keywords for titles, descriptions and headings                                                                             |

`glossary.md` one level up lists what stays in English in every language.

The prompts in the homepage animation (`theme/PromptToMusic.vue`) are in
`strings.ts` too, split by hand into the lines they are shown on. The Live Set
drawn below them stays in English. When the English prompts change, update the
translations by hand.

`strings.ts` is written by hand. A nav label that isn't in it shows in English,
so add new labels when you add a page to the nav.

## Translate a page

1. Add `translate: true` to the English page's frontmatter.
2. Run `npm run docs:translate`.
3. Read the diff, then commit it.

Run the script again before each release; the release checklist has the step. It
skips pages that are up to date and translates four at a time; `--concurrency`
changes that. If `docs:dev` is running, restart it to see a new page in the nav.

```bash
npm run docs:translate                                    # everything that's due
npm run docs:translate -- guide/chat-ui --lang de         # one page, one language
npm run docs:translate -- index --force                   # even if up to date
npm run docs:translate -- --model codex-code/sol          # another CLI or model
npm run docs:translate -- --concurrency 1                 # one at a time
```

The default is `claude-code/opus`. `--model` takes the agent CLIs the evals
support. Providers that bill per call are refused.

A page is due when its English text, a glossary, the keywords or the script's
instructions change. The script stores a hash of these in the translated page as
`sourceHash`.

Changing a row in a glossary's term tables makes only the pages that use the
English term due. Any other glossary change, such as a style rule, makes every
page in that language due, or in all of them for the shared glossary.

A page uses a term when its English contains it, in any case, with hyphens or
spaces. So word the English side as the pages do: "Tempo & MIDI", not "Link,
Tempo & MIDI". Prefer the singular, which also matches the plural. A test fails
when no page uses a term, apart from a short list in
`glossary-terms-in-use.test.ts`. Other forms of a word aren't matched: a page
that says "quantize" isn't due when "quantization" changes. Use `--force` on
that page.

Before writing a page, the script checks that only text changed:

- the same paragraphs, list items, table cells, containers and headings, in the
  same order, none of them empty
- the same code, links, HTML tags, includes and snippets, in the same order
- no `**` that shows as text, which happens in Japanese when a closing `**`
  follows punctuation and a letter comes right after
- the same frontmatter, apart from text a reader sees (title, description,
  button labels, some `head` meta tags)

If not, it asks the model once more, with the problems. If that reply fails too,
it lists the problems, leaves the old file alone and exits with an error.
Running it again often fixes it.

It can't catch everything, so read the diff. It misses:

- wrong or missing words, a paragraph cut short, or a missing `:::` title
- links or code swapped within one paragraph, or HTML links swapped between two
  block tags, since word order differs between languages
- changed text in `<script setup>` or in HTML `<code>`

It can also reject a good translation: when a bare URL runs into a word
(`https://x.org-Seite`), when `<br>` becomes `<br />`, when a translated
attribute has single quotes, or when `prev`, `next` or `outline.label` in the
frontmatter is translated.

It also gives each heading its English anchor (`## Über uns {#about-us}`), so
links to a section work in every language. Leave those in place.

A page that uses `<!--@include: ./_partials/...-->` needs a translated copy of
the partial at the same path under `docs/de/`. The script translates those
first, along with any partial they include, and keeps them current the same way
as pages. A translated partial has frontmatter holding only its `sourceHash`;
VitePress drops it on include. A partial needs no `translate` tag: it is
translated when a tagged page includes it.

Files in `_generated/` are built on every docs build and are not translated, so
a page that includes one is refused.

A relative snippet (`<<< ../../examples/a.py`) needs nothing: the translated
page shows the same file as the English one.

If you delete or rename an English page, do the same with its translations. If
an English page becomes a redirect stub, delete its translations and its
`translate` tag: a translated stub would send the reader to the English page.

## The GitHub README

The same command translates `README.md` into `readme/README.<code>.md`, for
every language. Name it to translate it alone:
`npm run docs:translate -- README`.

It differs from a docs page in three ways:

- The hash is in a comment on the last line, since GitHub shows frontmatter as a
  table.
- The script rewrites the links: files in the repository are reached from one
  folder down, and a `producer-pal.org` page that exists in the language gets
  that language's URL.
- The list of languages near the top is made by the script, between the
  `<!-- languages -->` comments. In `README.md` it is written by hand, and a
  test fails when it doesn't match, so update it when adding a language.

## Correcting a translation

Edit the file under `docs/de/` and commit it. The script leaves it alone until
the page is due again. Then it gives the model the corrected file and tells it
to keep the wording wherever the English still says the same. That is an
instruction, not a guarantee, so check the diff for lost corrections.

If a correction applies to every page, such as the word for a Live feature, put
it in the glossary too. That makes the pages that use the term due.

### A translation fix from a contributor

`docs/support/translations.md` tells a native speaker how to send one, as a pull
request or a message. For a message, make the edit yourself and start at step 3.
When a pull request arrives:

1. If the format check fails, run `npm run fix` on their branch and push it.
   Their commits come from GitHub's web editor, so the pre-push hook can't
   verify the signatures: push with `--no-verify`.
2. Squash merge it.
3. Move what applies to more than one page into the glossary: a term goes in a
   table row, a rule goes under "Style". Fix the same thing in the other
   languages where it applies, such as word order for "REST API".
4. Run `npm run docs:translate` and read the diff of the files they edited. A
   sentence of theirs that was put back usually says something the English
   doesn't. Change the English, or tell them why it went.
5. Add them to the contributors in `README.md`.

## Add a language

1. Copy `docs/.vitepress/localization/de/` to a folder named for the language
   code, and translate `strings.ts`, `glossary.md` and `keywords.md`.
2. Add it to `TRANSLATED_LOCALES` in `locales.ts`, and its `docs/` folder to the
   `ignore` list in `config/.jscpd-docs.json`: markup that must be the same in
   every language counts as duplicate text.
3. Add the language to the list near the top of `README.md`, and to its
   "Contributing" section, `CONTRIBUTING.md` and `docs/support/translations.md`.
4. Run `npm run docs:translate -- --lang <code>`.

The homepage must be among the translated pages, since the site title links to
it. Have a native speaker review all of it, including the three files.
