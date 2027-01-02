# Tool Schemas

How to shape an MCP tool's input schema, and how to give a param different text
per mode.

## Choosing a param's shape

Rich JSON Schema shapes (arrays, nested objects) are safe — every model the
`evals/schema-compat/` probe tried accepted and filled them. Pick by the data:

- **Flat list of scalars** (ids, note names, paths) → comma-separated string.
  This is the default: natural for models and cheap in tokens.
- **List of structured records** → `z.array(z.object())`. Always better than
  inventing a string mini-DSL (`a=1|b=2,...`) that has to be taught and parsed.
- **Values that can contain the delimiter** (function-call args with commas, for
  example) → `z.array(z.string())`. See `actions` in `update-device.def.ts`.
- **"One or many"** → always an array; a single-element array is fine.

**Never use `string | array`** (`z.union` → `anyOf`). Every model accepts it and
then fills it wrong: Claude collapses to the scalar and drops data, and some
small models JSON-stringify the array into the string slot.

The one grandfathered exception is `ppal-live-api`'s `value`
(`z.union([string, number, boolean, array<number>])`), because Live property
values really are heterogeneous and typed per property at the call site — the
model picks a branch based on which property it's setting, so there's no
scalar/array ambiguity. Don't copy this for new tools.

Anything richer than a primitive needs a small-model plan: either hide the param
in small-model mode (`param(schema, { default, smallModel: null })`) or keep the
schema tolerant. There's no built-in "degrade to a comma-separated string"
switch — tolerance lives in the schema, e.g. `device-params-schema.ts`'s
`params` array adds a `preprocess` that also accepts a JSON-stringified array.

## Comma-separated params pair one way

When a param varies per item, use
`src/tools/shared/validation/lists/list-pairing.ts`: one value covers every
item, or exactly N pair 1:1 in order, and no entry may be empty. Anything else
is refused before any work runs. Nothing cycles. The rules are in
[Tool Behavior](../specs/tool-behavior/README.md#lists-and-pairing).

`pairValues` / `valueForIndex` for values, `pairExact` for a destination that
holds one item — broadcasting a lone clip slot to three clips would destroy two
of them.

In a value list, `\,` is a comma inside an entry (`/kick\, hard.wav`), with one
target or many. No other backslash is touched, so Windows paths pass unchanged;
a value can't end in a backslash right before a separating comma.

## An empty entry is a hole in either kind of list

One trailing comma is not an entry in either kind, the way most languages read a
list literal. Any other empty entry is a hole and is refused, in either kind of
list:

- **Target lists** name objects or places (`id`, `path`, `toPath`,
  `arrangementStart`, `locator`). Split them with `targetEntries` from
  `src/tools/shared/helpers/target-entries.ts`, which refuses a hole and refuses
  a list that names nothing at all (`","`). Dropping a hole shifts every later
  pairing and keeping it names nothing, so neither is guessed at. Nothing has
  run when the check fires, so refusing costs the caller only a retry. `\,` is a
  comma inside an entry, so a locator name can hold one. A param whose value is
  its own list (split points) reads the same way.
- **Value lists** are properties applied to targets (`name`, `color`). Split
  them with `splitList`, which refuses a hole for the same reason. `name: ""`
  alone is how you clear a value, for every target in the call.

## Two lists in one call must agree

`validateListLengths` in `src/tools/shared/validation/lists/list-lengths.ts`,
called once per tool before any param is split: two comma-separated params that
both name more than one entry must name the same number, or the call is refused.
One value still covers every item, and nothing cycles. When the call names one
target, the check is skipped: every value is read whole, commas and all.

An item count the call works out for itself (`count: 3` on a create tool) is one
of the lists, so `count: 3` with `name: "A,B"` is refused too.

Three tools can't check their raw args and do it where their targets are
resolved; see
[up-front refusals, tool by tool](../specs/tool-behavior/up-front-refusals-by-tool.md).
A destination that holds one object is checked with
`requireDestinationPerSource`.

## Params that don't apply to every action

A modal tool publishes one schema for every action, so a caller can always send
a param the chosen action has no use for. **Refuse it up front — never apply it,
never drop it quietly.** The call is ambiguous (the action or the param is the
mistake), and applying it is the worse guess: `ppal-playback` used to write the
arrangement start position on `play-scene`, so "play scene 3 from bar 5" changed
the Live Set in a way nobody asked for.

Build the refusal with `refuseParamsOutsideAction` so every tool words it the
same way: it names the params, the actions that read them, and what the call
has. A defaulted action counts like an explicit one; a null or blank counts as
not sent. Rule:
[Tool Behavior](../specs/tool-behavior/refusals.md#a-param-only-another-action-reads).

## Length caps

`z.string().max(n)` emits `maxLength: n`. llama.cpp-based clients (Jan, LM
Studio, Ollama, llama-server) compile all the tool schemas into one GBNF grammar
and turn that into a `char{0,n}` repetition, which their parser rejects at 2000
or above — killing every tool call, not just the one tool.

So for a cap of 2000 or more, use `boundedString(max)` from
`src/tools/shared/tool-framework/bounded-string.ts` and put the limit in the
param description. It validates the same and emits no keyword. Smaller caps can
stay as `z.string().max()`. `src/test/meta/tool-schemas/grammar-safety.test.ts`
checks every tool. Background: ADR-0021.

## Coercion

Use `z.coerce.string()` for ID params (`id`, `ids`, `path`, `paths`) and
`z.coerce.number()` for numeric ones (`count`, `tempo`, `gainDb`). Models pass
values as strings or numbers interchangeably, and the MCP SDK validates before
our handler runs, so the coercion has to be at the schema level.

## Params sent as null, or blank

Write an optional param the plain way — nothing to remember. Clients fill the
params they have no value for with `null`, and `unsetEmptyParams()` drops those
args before validation on every call path, so a null reads as a param never
sent. Without it `Number(null)` is 0, `z.coerce.string()` gives `"null"`, and a
boolean or enum rejects the whole call. Rule:
[Tool Behavior](../specs/tool-behavior/README.md#empty-and-blank-params).

A blank string is not the same thing. It survives on a text param, where
clearing a name or a clip's notes is a real request; on a param with no empty
value of its own — a number, boolean, enum or array — it is **refused**, naming
the param. Dropping it is what let `bpm: ""` become a call that set no tempo and
said nothing.

Both halves are held for the whole tool surface by
`src/test/meta/tool-schemas/empty-params.test.ts`.

Over MCP the SDK parses and coerces the args before our handler runs, so
`defineTool` hands it the params wrapped in `optionalParams()`, which applies
the same rule and publishes the same JSON Schema.
`src/mcp-server/tests/server/mcp-sdk-empty-params.test.ts` holds that path
through a real client.

A param nested below the args isn't reached — wrap that shape in
`optionalParams()`, as `library-query-schema.ts` does.

Two other ways to do this were tried and dropped. Making each param nullable
(`z.preprocess(blank → null, inner.nullable())`) published
`anyOf: [{integer}, {null}]` to the model and pushed `number | null` through
every handler. Wrapping every param's schema in `resolveToolSchema` hid the
inner `.description` and enum `.options` from the outer instance, so the docs
generator and the modal-config machinery stopped seeing them. Scrubbing the args
leaves every schema as authored; `optionalParams()` wraps only the SDK-facing
copy, whose JSON Schema is byte-identical. `isCoercedNullish()` still earns its
keep for a model that writes the _word_ `"null"`.

## Modal config: per-mode descriptions

Per-mode overrides are co-located with the param via the `param()` helper in
`src/tools/shared/tool-framework/modal-config.ts`. A param is either a plain
`z.….describe("text")` — identical in every mode — or:

```typescript
param(z.…, { default, smallModel?, "midi-json"?, stark?, "smallModel:stark"? })
```

A mode's value is one of:

- a **string** — override the description
- **`null`** — hide the param entirely
- an **object** `{ description?, excludeEnumValues? }` — trim the enum

`excludeEnumValues` means two different things depending on which mode it sits
on. On `default` it only hides the value: the JSON Schema stops offering it, but
the param still accepts it, so a caller sending a retired spelling gets the
behavior and a warning. On any other mode it also refuses the value, as defense
in depth against a small model hallucinating one it was not shown.

The tool's own `description` field takes the same shapes:
`{ default, smallModel?, <notation>?, "smallModel:<notation>"?, sampleAudioOff? }`.

There are two axes — model size (large or `smallModel`) and notation — giving
six cells. `default` is large × bar|beat, `smallModel` is small × bar|beat, a
bare notation key (`stark`) is large × that notation, and the compound
(`"smallModel:stark"`) is small × that notation.

Resolution walks most-specific-first: `smallModel:<notation>` → `<notation>` →
`smallModel` → `sampleAudioOff` → `default`. The first key present wins, and
`null` there hides the param. bar|beat is the default notation and has no key of
its own. Only add a compound cell when small × notation genuinely needs
different text.

`sampleAudioOff` sits just above `default`: it is in effect unless
`ppal-read-clip` offers `sample-audio`. Put text that mentions `sample-audio` on
`default` and the text without it on `sampleAudioOff`. The other keys beat it,
so never mention `sample-audio` in a notation or `smallModel` text.

Use notation keys only for params whose text describes how note content is
encoded — chiefly `notes` on create-clip and update-clip. Timing and position
params (`start`, `split`, `firstStart`, `arrangementStart`, `length`) are
bar|beat in every notation.

`config.notation` reaches the tool at registration time because
`createMcpServer` runs fresh for each `POST /mcp`. Because overrides are
co-located, there are no dangling refs to guard — just keep each param's modes
correct.

## Remote-script-only features

Tool descriptions don't teach anything that needs the Producer Pal remote
script. Loading plug-ins, Max for Live devices and presets by `path` is taught
only in the `plugins-and-max-devices` Skill, which ships only when the remote
script answers and never in small-model mode. The exception is a param that only
works with the remote script (`preset` on create-device and update-device): it
says so in its own description and is hidden in small-model mode.

## Enum values

Every enum value we define is kebab-case (`list-tags`, `use-count`). Strings
Live owns keep Live's spelling: scale and view names, quantize grids like
`1/8T`, device labels like `M/S`, routing names like `No Input`, Simpler's
`one-shot`.

Renaming a value leaves the old spelling as a hidden alias: `aliasedEnum()`
publishes only the new values, and a call using an old one validates and reaches
the handler as the new one. No refusal, no warning. Don't rename a value without
one: memory, custom Skills and user scripts can hold the old spelling for good,
and none of them can be migrated for the user. The alias rewrites the value, so
it works at the top level, inside arrays and objects, and over MCP and REST. A
small model's enum trim removes a value's aliases along with it, and results
echo the new value.

When two operations would collapse into one kebab name, rename one. In
`ppal-live-api`, `getProperty` (a normalized Live read) and `get_property` (a
JavaScript field on the LiveAPI object) are different operations, so the second
is `get-field`.

```typescript
sort: aliasedEnum(["use-count", "mod-date"], {
  use_count: "use-count",
  mod_date: "mod-date",
});
```

## Retiring a param

Deleting a param from `inputSchema` is not enough. `define-tool` derives the
keys it accepts from that schema, so an old caller's value gets stripped before
the handler runs and the caller is told it was ignored — a silently dropped
argument. Wrap it instead:

```typescript
toSlot: deprecatedParam(z.coerce.string().optional(), { replacedBy: "toPath" }),
```

The param stays in the schema that validates and leaves the schema that gets
published, so old callers keep working while the model never learns the name.
Sending it appends `Warning: <tool> param "toSlot" is deprecated…` to the
result.

Both MCP registration and `GET /api/tools` build their schemas through
`resolveToolSchema()` — go through it rather than filtering a schema yourself,
or the two catalogs drift. REST and the portal's offline list convert to JSON
Schema with `listedInputSchema(registeredInputSchema(published))`, which mirrors
what the SDK publishes for MCP.

`deprecatedParam()` and `param()` compose in either order, and their tags follow
the schema through the Zod builders — `.optional()`, `.nullable()`,
`.default()`, `.transform()`, `.refine()`, `.meta()` — so wrapping order does
not matter. Only a schema rebuilt from scratch loses them; see `schema-tags.ts`.

Removing the param for real is a breaking change: bump the minor version, and
check the shape it enabled is still rejected rather than silently falling
through to a different destination.
