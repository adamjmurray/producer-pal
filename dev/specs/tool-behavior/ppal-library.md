# ppal-library

How `ppal-library` answers a search, and when Live's library data may be out of
date. The refusal rules are in
[up-front-refusals-by-tool.md](up-front-refusals-by-tool.md).

## `search`

- **A search needs a query or a filter.** `query`, `tags`, `type`, `deviceKind`,
  `source`, `inFolder` or a `kind` other than `audio` count; blank strings,
  `sort`, `verifyPaths`, `limit`, `offset` and `label` do not. The schema fills
  in `kind: "audio"`, and every audio file in the library is no narrower a set,
  so the default counts for nothing. Without one the call would list the
  library's first files, which can fill a small model's context. A bare search,
  or any bare `searches` entry, refuses the whole call before any search runs,
  naming the entries by label (or position) and what to add. `find-similar` and
  `find-duplicates` are not searches in this sense: the seed or the whole
  library is what they ask for.
- **`deviceKind` with `kind` left at `audio` searches every kind.** No audio
  file has a device type, so the default would match nothing. The items report
  their own `kind`. A `kind` other than `audio` is kept and both filters apply.
  The same holds for each `searches` entry. `find-similar` and `find-duplicates`
  keep `kind` as sent.
- **`limit` is capped at 200 for `search`** (default 50). A larger value is
  clamped to 200 without a note. The other actions keep the 1000 cap
  (`list-tags` defaults to 200): they have no paging, so a long plug-in list
  must still fit. Whether the default should drop to 20–25 is open: a 50-item
  search costs about 3k tokens, but GPT-6 Luna set its own `limit` on nearly
  every call, so the default only matters to models that leave it out. Decide it
  with a small local model at both values (pass rate, input tokens, whether it
  pages when cut off), not a large-model eval.
- **A list that hit its limit says so, but can't be paged.** `list-plugins`,
  `list-tags`, the `list-categories` drill-down and `find-duplicates` (its
  groups) carry `more` (how many were left out) when the limit cut the list off,
  and no `nextOffset`. The answer to `more` is a higher `limit` (up to 1000) or
  a filter. `more` is left off when nothing was cut. It is exact: `list-plugins`
  and `find-duplicates` count in memory; the two tag lists read one row past the
  limit and run a `COUNT(*)` only if it exists. The `list-categories` overview
  is not limited.
- **`searches` runs 20 per call.** The first 20 run. Each one past that gets an
  entry of its own, in order, with no items and the `detail`
  `not run: a call takes 20 searches; send this one in another call`. The call
  is not refused: the caller sends the rest again either way, and a refusal
  would add a round trip.
- **A tag name is listed once.** Live keeps a tag per category that has it
  (`Percussion` under Drums and under Grooves), and a search filters by the name
  alone. So `list-tags` and the `list-categories` drill-down list the name once,
  counting each file that carries any of them once.
- **A search that hit its limit says so, and the next page is one call away.**
  `offset` (default 0) skips that many matches. When more matched than the page
  holds, the result carries `more` (how many matches lie beyond this page) and
  `nextOffset` (where the next page starts). Both are left off when nothing lies
  beyond: a search that fits, and a last page, look as they did before paging.
  `searches` entries take their own `offset` and answer with their own `more`
  and `nextOffset`, also when a lone entry is unwrapped into a plain answer.
  - A count, not a flag: `more: 3` and `more: 3000` call for different next
    steps (page on, or narrow the search), and the number costs the same tokens
    as `true`.
  - The search reads one row past its page, and only finding one runs a
    `COUNT(*)` over the same filters (milliseconds). A search that fits its page
    never counts.
  - Pages are windows on the database's one list, in its sort order. Every order
    ends on the file's id, so a file can't land on two pages or none.
  - An `offset` past the last match returns no items, no `more`, and a `detail`
    saying so, so it isn't read as a search with no matches. A negative,
    fractional or non-numeric `offset` is treated as a whole number from 0,
    without a note, as `limit` is.
  - `offset` is for `search` only: other actions refuse it (see
    [up-front-refusals-by-tool.md](up-front-refusals-by-tool.md)), and it can't
    sit beside `searches`.
  - The rack note for an empty `preset` search counts the offset, so a page past
    the last preset doesn't claim there were none.
- **A `query` that nothing matches as typed is matched again ignoring spaces.**
  `Valhalla Supermassive` finds `ValhallaSupermassive`, and `EQEight` finds
  `EQ Eight`. The other filters still apply, and `*` keeps its meaning. It is
  decided on the whole search, so a page past the last match as typed stays
  empty. A query of only spaces and `*` is not matched this way. `search` only:
  `find-similar` and `find-duplicates` take the query as typed.
- **A multi-word `query` that finds nothing says why.** `query` matches as one
  substring (`*` is the only wildcard), but models write keyword lists. When a
  query with whitespace between words finds no item in the whole search, the
  result carries a one-sentence `note`: put `*` between words (the example is
  built from the query's first two words, left out when they aren't plain and
  short), or use `tags`/`type` for the rest. V8 adds it once per search, so it
  is the same for a plain search and each `searches` entry, whatever the query
  already holds (a `*` included), and joins the database's own notes with `; `.
  It is left off when the result has a `detail` (database not found, `inFolder`
  not found), which already says why nothing came back, and on a page after the
  first: an empty page past the end says nothing about the query.
- **An item leaves out what the request or its own `path` already says.** The
  items are sorted on their full fields first, then trimmed:
  - `name` goes when it is the last segment of `path`. A name with a `/` in it
    (a `:` in the file on disk) reads `:` in the path, so it differs and stays.
  - `folder` goes when it is the second-to-last segment of `path`. It stays when
    it differs the same way. A file directly under the root has no `folder`.
  - `useCount` goes when 0.
  - `kind` goes when it equals the search's `kind`, `source` when it equals the
    search's `source`. They stay when the search sent none, and when the item
    differs: a `kind: "midi"` search also returns MIDI Live clips, which stay
    `kind: "live-clip"`.
  - Everything else stays: `path`, `tags`, `subtype`, `type`, `pathTruncated`,
    `pathExists`.
- Only `search` trims. `find-similar` and `find-duplicates` return full items.

Samples and tags come from Live's browser database, opened read-only with the
write-ahead log ignored. New installs and samples sit in that log until Live
quits, so a read can miss them.

## Staleness note

- A log newer than the database means the read may be missing recent additions.
  Every database-backed action then carries a plain-language `stalenessNote` in
  its result: recent plug-ins and samples may be missing until Live restarts,
  and a plug-in can still be loaded by name. A `searches` call carries it once,
  not on each entry. It is not a warning: the result can carry it.
- No raw timestamps or sizes are reported.

## `list-plugins`

- With the remote script running, the list comes from Live's browser, which is
  current, merged with the plug-in database. The result has no `stalenessNote`.
  - The browser decides what is listed. Database rows it doesn't list are
    dropped (a format Live has turned off). Plug-ins only the browser lists
    (AUv3, never in the database) are kept with a name, format and vendor only.
    They carry no category or subcategories, so the `deviceKind` and
    `subcategory` filters never match them. When one of those filters left out
    such plug-ins (and nothing else ruled them out), the result has a short
    `note`: see "Unknown-category note" below.
  - `query` is a substring of the name, ignoring case. When no plug-in that
    passes the `vendor` and `format` filters has it in its name as typed, it is
    matched again with spaces ignored on both sides (`Valhalla Supermassive`
    finds `ValhallaSupermassive`). A query of only spaces is not.
  - A plug-in is matched by format and name (ignoring case). The vendor is the
    browser's folder name; version, category and subcategories come from the
    database. When several database rows share the name, the one whose vendor
    reads like the browser's wins; none matching means the plug-in is treated as
    browser-only. A plug-in directly in a format folder has no browser vendor
    and takes the matched row's.
  - The remote script lists plug-ins without their presets (`plugins_only`).
- With the remote script running but the plug-in database missing or unreadable,
  the result is `dbAvailable: false` with its `detail`, and `plugins` still
  holds the browser's plug-ins (no version, category or subcategories).
- Without the remote script, or when it doesn't answer in time or is too old to
  know `plugins_only`, the list is the database alone, with `stalenessNote`
  under the rule above. A plug-in installed in two folders has two database rows
  and is listed once.
- **Unknown-category note.** A plug-in with no category and no subcategories
  (not in the database) can't match a `deviceKind` or `subcategory` filter, so a
  filtered call leaves it out. When it does, the result carries a short `note`
  saying how many were left out and that dropping `deviceKind`/`subcategory`
  lists them. Only plug-ins that pass the other filters (`query`, `vendor`,
  `format`) count, once each, and the count is taken before `limit`. No `note`
  when none were left out that way. It applies with or without the remote
  script, and sits beside `stalenessNote` when both apply.
