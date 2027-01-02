---
translate: true
description:
  Guide to Producer Pal's built-in Chat UI, a browser-based AI chat for Ableton
  Live. Conversation history, voice mode, subagents, presets, and settings.
outline: [2, 3]
---

# Chat UI

The built-in Chat UI is a browser-based chat that ships with Producer Pal, with
no other app to install.

![Chat UI](/img/producer-pal-chat.png)

## Getting Started

1. Click "Open Chat UI" in the [Device Interface](/guide/device) Main tab
2. Configure your AI provider in [Settings](#settings) (opens automatically on
   first use). Until you do, the chat shows a "Set up chat" button that opens it
   again, and you can't send messages
3. Click "Quick Connect" to connect to Ableton Live

## Header Bar

### Left

<img src="/img/producer-pal-chat-header-left.png" alt="Header left" width="400"/>

- **History panel** - Toggle the conversation history sidebar
- **New conversation** - Start a fresh conversation
- **Bookmark star** - Pin the active conversation
- **Logo, title & version** - Shows an "update" link when a newer version is
  available, and "script update" or "restart Live" when the
  [remote script](/guide/remote-script#updating) needs updating or Live needs a
  restart to load the installed version
- **Connection status** - Shows "Ready" when connected to Ableton

### Right

<img src="/img/producer-pal-chat-header-right.png" alt="Header right" width="450"/>

- **Provider & Model** - Click to open connection settings
- **Tools count** - Click to open tools settings
- **Model size** - Shows "large model" or "small model" mode
- **Help (?)** - Link to documentation. Hide it (here and in settings) with
  **Show help links** in [Preferences](#preferences)
- **Context** - Open the [context editor](/guide/context) in a larger view,
  where you teach AI about your project (**Project**), your preferences
  (**Global**), customize its system prompt (**Instructions**) and skills
  (**Skills**), and review what it remembers about you (**Memory**). Press the
  close (✕) button to return to the chat
- **Settings gear** - Open settings dialog

## Conversation History

<img src="/img/producer-pal-chat-history-panel.png" alt="Conversation history" width="400"/>

Toggle the history panel using the panel icon in the header. On mobile it takes
the full width; on larger screens it appears as a sidebar.

### Search

The search box filters the list by title, message text, and voice transcripts.
Clear it with the ✕ to bring the full list back.

### Bookmarks

Star a conversation to pin it to the **Bookmarks** section at the top of the
list. Bookmarked conversations are never auto-deleted when the storage limit is
reached. You can toggle the bookmark from the header star icon or from the
conversation row.

### Managing Conversations

Each conversation in the list has action buttons that appear on hover:

- **Rename** - Click the pencil icon to edit the title inline (Enter to save,
  Escape to cancel)
- **Export** - Download a single conversation as a JSON file
- **Delete** - Remove the conversation from history. An "Undo" banner appears
  and stays until dismissed, so a delete you didn't mean can be put back (the
  last ten are kept, newest first).

Switching conversations or starting a new one while a response is still
streaming stops that response, so Producer Pal asks first. The partial answer is
kept on the conversation it belongs to either way.

Conversations are stored in your browser's built-in database (IndexedDB), and
settings are stored in local storage, with API keys [encrypted](#settings). This
means all your data lives in that specific browser and user profile, so it won't
be available if you switch browsers or profiles. Use
[Export & Import](#export-import) to move conversations between browsers.

Up to 200 conversations are kept; when the limit is reached, the oldest
non-bookmarked conversations are automatically removed.

### Export & Import

The toolbar at the top of the history panel has buttons to:

- **Export all** - Download all conversations as a single JSON file
- **Import** - Load conversations from a previously exported JSON file. New
  conversations are added and existing ones are updated if the imported version
  is newer

A notification banner confirms the result of each operation.

An imported conversation keeps the system prompt it was exported with. If that
prompt differs from yours, the conversation shows a warning with the full
prompt, since the model will follow it. Only import files you trust.

## Conversations

![Conversation](/img/producer-pal-chat-conversation.png)

During conversations, you'll see:

- **Your messages** - What you typed
- **AI responses** - Results and suggestions from the AI
- **Tool usage** - Collapsed indicators when AI uses Producer Pal tools
- **AI thinking** - Expandable sections showing AI's reasoning process (only
  appears for some AI models)

### Expandable Thoughts

Some AI models output "thoughts". When they do, you'll see a section marked 💭
with the first line of the thought. Click it to see the AI's reasoning process:

![Expandable thoughts](/img/producer-pal-chat-expandable-thoughts.png)

### Editing, Retrying & Branches

You can revise a conversation without losing where it was:

- **Edit** a message you sent: hover over it and click the pencil icon, change
  the text, and send. Click ✕ on an attached image to send without it, for
  example, when a model that can't read images keeps failing.
- **Retry** an AI response: click the ↻ icon to generate a different response.

Either action **branches** the conversation: Producer Pal keeps the original and
starts a new version from that point forward, so the path you came from is never
lost. When a turn has more than one version, **‹ n/m › arrows** appear beneath
it (for example, "2 / 2"): under the edited message for an edit, or under the
response for a retry. Click them to move between versions, and the conversation
switches to that branch and scrolls to the point where it diverged.

All branches of one conversation share a **single entry** in the
[history panel](#conversation-history) (showing the most recently used version),
so branching often won't clutter your history.

## Message Input

### Thinking Level {#thinking-toggle}

The 🧠 button next to the text area sets how much the AI thinks before it
answers. Click it to pick a level:

- **Default** - Let the AI decide
- **Off** - The least thinking the model allows
- **Minimal**, **Low**, **Medium**, **High**, **Extra high**, **Max** - More
  thinking, which is slower and uses more tokens

The menu lists only the levels the current model takes. Bars after the brain
show the level; none means Default, and a grey brain means Off. If a saved level
isn't one the model takes, the nearest one it does take is used. The button is
hidden for models with no thinking setting. The Custom (OpenAI-compatible)
provider offers only Default, Low, Medium and High; any other saved level counts
as Default.

The default thinking level for new conversations is set in
[Connection settings](#connection). The menu in the message input area overrides
it for individual messages.

### Text Area & Send

- **Text area** - Type your message (Shift+Enter for new line)
- **Send / Stop** - Send your message, or stop a response in progress
- **📎 Attach images** - Attach PNG, JPEG, GIF or WebP images (up to 10 per
  message, 5 MB each). Large images are scaled down to 1568 px on the longest
  side before sending. You can also paste an image or drop one on the text area.
  Thumbnails appear above the input, each with an ✕ to remove it, and an image
  can be sent with no text at all.

The text area is a markdown editor, so **Tab** and **Shift+Tab** indent and
outdent rather than moving focus. To leave it with the keyboard, press
**Escape** and then **Tab**. Escape hands Tab back to the page for a couple of
seconds. **Ctrl+M** makes that permanent: press it once and Tab always moves
focus, press it again to get indenting back. The same keys work in the context,
memory, and skill editors.

### Message Queue

You don't have to wait for the AI to finish. Keep typing and pressing **Send**
while it's working and your messages line up in a queue, shown as faded bubbles
at the end of the conversation. Each one has an **✕** to remove it before it's
sent.

When the current response finishes, the queued messages are sent together as
your next turn, in the order you added them. Queuing a message can also
interrupt a long, tool-heavy response so the AI gets to what you said next
sooner.

Pressing **Stop** clears the queue along with the response in progress. If a
response fails, your queued messages are kept (not lost) and go out with your
next send.

## Subagents

The AI can hand a self-contained subtask to a nested assistant working in the
same Live Set. Turn it on with the experimental **Subagent** checkbox under
**Advanced** on the [Tools tab](#tools), and pick what the workers run under
with **Subagent preset** on the [Presets tab](#presets).

Each subagent is numbered and appears as its own card in the transcript. Expand
it for the result it reported back, and expand the card inside that for its full
work log. When the AI delegates several independent subtasks at once, the
subagents run in parallel.

![Parallel subagents](/img/producer-pal-chat-subagents.png)

A subagent can be given more work later instead of being replaced by a fresh
one. The AI does this on its own when it makes sense. That run's card is marked
**resumed** and carries the same subagent number, because it is the same
subagent picking up with everything it already did and knows. Asking for a
change to a subagent's work ("subagent 2's bassline is too busy, thin it out")
is usually enough for the AI to continue that subagent rather than start over.

::: tip Resuming is the cheap option

A fresh subagent has to be briefed from scratch and re-reads the Live Set before
it can start. Resuming skips all of that, so follow-up work on the same material
costs much less.

:::

Pressing **Stop** while a subagent is working keeps its work. The card reads
**stopped** and keeps the work log it got through, and the AI can resume that
subagent to finish the job. You may have to say which one, since a run stopped
before it reported back doesn't hand the AI its number.

If a provider rate-limits a subagent, its card shows a **rate limited**
countdown and the subagent retries on its own instead of failing. Subagents
running in parallel share that backoff: when one hits a limit the others show
**waiting** and pause with it, rather than piling more requests onto the
provider.

## Voice Mode

Producer Pal includes an experimental hands-free voice mode for talking with the
AI out loud. It's available on two providers, each requiring that provider's API
key:

- **OpenAI**: the **GPT Realtime 2.1 (Voice)** model, or the faster, cheaper
  **GPT Realtime 2.1 Mini (Voice)**
- **Google**: the **Gemini 4 Live (Voice)** model

To enter voice mode, open [Settings](#settings), set the **Provider**, and
select that provider's voice model. The chat composer is replaced by the voice
controls described below. See [Voice settings](#voice) for the voice, volume,
turn-detection, and (OpenAI only) speed options.

> Voice works in Chrome and other Chromium browsers like Edge (Edge is untested
> but likely fine). Firefox can't drive OpenAI's voice transport, but the Google
> (Gemini) voice model works in Firefox.

<img src="/img/producer-pal-chat-voice-mode.png" alt="Voice mode" width="500"/>

### Talking with the AI

The control bar at the bottom of the voice screen works like the chat composer,
but for speech:

- **Talk / Stop** - The first click connects to Ableton and opens your
  microphone; **Stop** ends the session. Edits to [voice settings](#voice) apply
  on the next Stop → Talk.
- **Status indicator** - A colored dot and label show the current state:
  - **Listening, go ahead** (green) - The session is live and your mic is open;
    start speaking.
  - **Thinking, wait** (yellow) - The model is preparing a response.
  - **Assistant speaking, wait** (amber) - The assistant is talking.
  - Plus **Connecting…**, **Muted**, **Idle**, and **Error** for the other
    states.
- **Mute / Unmute** - Appears while connected and listening. Mutes your
  microphone without ending the session.
- **Interrupt** - Appears while the assistant is thinking or speaking. Cuts off
  the current response so you can take over (the transcript so far is kept). To
  interrupt by simply speaking instead, enable [barge-in](#voice-settings).
- **Voice label** - Shows the active voice. It turns amber when you change the
  voice in settings mid-session, as a reminder that the change applies on the
  next Stop → Talk.
- **Thinking level** - The same per-session thinking menu as in chat. OpenAI
  only: Gemini's voice model has no thinking setting, so the menu is hidden.

### Transcript

A running transcript appears above the controls, styled like a chat
conversation. It is read-only: past spoken turns can't be edited or retried,
since the audio isn't kept. Voice conversations are saved to
[history](#conversation-history) alongside chat conversations, so you can
revisit them later.

### Rate limits

If OpenAI rate-limits your account mid-session, an error banner shows a
countdown and retries on its own when it ends. After five retries in a row it
stops, and you can click **Retry now** to try again.

::: tip Hitting rate limits?

Voice sessions re-send the full conversation context, including Producer Pal's
skills and tool definitions, to the model on every turn, so a context-heavy
session can reach rate limits sooner. If you run into limits, try enabling
[**Small model mode**](#connection): it loads a compact skill set and trims tool
descriptions, substantially shrinking what's sent each turn. The tradeoff is
that it's a global setting (it also applies to text chat) and reduces some tool
detail, so leave it off unless you need it.

:::

## Settings

Settings open as a modal overlay. Click **Close** (or **Cancel**), press Escape
or click outside to close (if there are unsaved changes, the dialog will shake
as a reminder to save or cancel). You can close Settings before setting up chat,
for example after only using the **Installation** tab. Chat is set up once you
save with an API key (or a local provider, or a custom endpoint with a URL).

Settings are stored in your browser so you don't have to redo the setup every
time. API keys are encrypted at rest, so they never sit in local storage as
plain text, but that's not a substitute for OS-level protection, since anything
running code in your browser can still decrypt them. If that concerns you, use a
private browser or clear your settings after use.

When an active conversation was started with a different model or provider than
the current defaults, a notice appears indicating that changes apply to new
conversations only.

For more information about how to configure specific AI providers, see the
[installation guide for AI with the chat UI](/installation/chat-ui).

### Connection

The Connection tab is where you choose and configure your AI provider and model:

<img src="/img/producer-pal-chat-settings-connection.png" alt="Connection settings" width="500"/>

- **Provider** - Choose from Google, Mistral, OpenAI, Anthropic, Unsloth
  (local), Ollama (local), Bionic / LM Studio (local), OpenRouter, Vercel AI
  Gateway, or Custom (OpenAI-compatible)
- **API Key** - Your API key (for cloud providers)
- **Test Connection** - Verify your provider settings work before saving
- **Model** - Select a model or enter a custom model name
- **Thinking** - Default thinking level for new conversations. Lists the levels
  the selected model takes. Can also be overridden per-message using the
  thinking menu in the message input area
- **Small model mode** - Reduces tool descriptions to save context for local
  models. Recommended when using Unsloth, Ollama or Bionic. On a phone or
  another computer, it applies to that browser only
  ([remote access](/installation/remote-access))

#### Local AI settings (Unsloth, Ollama, Bionic) {#local-ai-settings-ollama-bionic}

<img src="/img/producer-pal-chat-settings-connection-ollama.png" alt="Ollama settings" width="500"/>

Use **Test Connection** to confirm your local model server is running and
reachable at the configured URL.

Local models have a configurable URL. Only Unsloth needs an API key: create one
in Unsloth under **Settings** &rarr; **API & Deploy**.

- **URL** - Server address (default: `http://localhost:8888` for Unsloth,
  `http://localhost:11434` for Ollama, `http://localhost:1234` for Bionic)
- **Model** - Pick from the models the server has downloaded (loaded ones are
  marked), or choose **Other...** to type a name. If the server can't be
  reached, Ollama shows a list of suggested models (with **Other...**) and
  Bionic shows a box to type the name. Bionic lists each model once, with its
  quantization, such as Q4_K_M, and how many variants you've downloaded. Only
  the variant selected in Bionic loads; switch variants there. Unsloth's list
  needs the API key first
- **Context size (tokens)** (Ollama and Bionic) - How much conversation the
  model holds. Type a size and click **Apply**; leave it empty to use the
  server's own size. The model's maximum, and the size it's loaded at, are shown
  under the box. A size above the maximum is refused. Applying works like this:
  - **Bionic / LM Studio**: loads the model at that size, after asking you. If
    the model is loaded at a different size, it reloads, and anything else using
    it is affected. If it's listed as not loaded, check the app before you
    agree: the list can be wrong, and loading the model again may start a second
    copy that uses more memory. Progress shows while it loads, and if it fails
    (not enough memory, say) LM Studio's error is shown.
  - **Ollama**: makes a copy of the model at that size (named like
    `qwen3-ctx32768:30b`, sharing the model's files; nothing is downloaded).
    Once you **Save**, new conversations chat with the copy. Ollama ignores a
    size sent with the chat, so a copy is the only way.

  The size is saved per model with your other settings (**Save**). An open
  conversation keeps the Ollama copy it started with; a new size applies to new
  conversations. LM Studio's size is on the server, so a reload affects open
  conversations too.

The default is almost always right. Change it if:

- You've modified the port in your local AI app
- You're running the local AI app on a different computer on your local network
  (or anywhere on the Internet). This allows another computer to handle the
  resource-intensive language model processing while your main computer focuses
  on running Ableton Live. Replace `localhost` with the other computer's network
  address (e.g., `http://192.168.1.100:11434`). This doesn't work with Unsloth,
  which refuses calls from the chat UI unless Unsloth runs on the same computer
  as Live.

Keep the default to chat from a phone or another computer with the local AI on
Live's computer: Producer Pal passes the chat through (see
[Remote Access](/installation/remote-access#chat-from-a-phone-or-another-computer)).
It passes only what the chat needs: chatting, listing models, and setting a
context size (for Ollama, only a copy of a model you've already downloaded).
Downloading and deleting models are never passed through. While Remote Control
or a web tunnel is on, anyone who can reach Producer Pal can also load and
unload Bionic / LM Studio models (never download or delete).

#### Voice

There's no separate Voice tab. Select a voice model on this **Connection** tab
(**GPT Realtime 2.1 (Voice)** or **GPT Realtime 2.1 Mini (Voice)** for OpenAI,
**Gemini 4 Live (Voice)** for Google) and a **Voice** dropdown, a **Language**
dropdown and a collapsible **Voice Settings** section appear below it. See
[Voice Mode](#voice-mode) for what it does.

<img src="/img/producer-pal-chat-settings-voice.png" alt="Voice settings" width="500"/>

- **Voice** - The spoken voice the assistant uses; the choices depend on the
  provider. OpenAI offers Marin, Cedar, Alloy, and more (Marin and Cedar are
  recommended for the best audio quality); Google offers Puck, Charon, Kore, and
  more. The voice locks once a session starts talking, so changing it applies on
  the next session (Stop, then Talk).
- **Language** - The language the assistant is told to speak (default: English).
  A change applies on the next session.

##### Voice Settings

The **Voice Settings** disclosure groups playback and turn-detection options.
Each slider has a **Reset** link to restore its default. Changes apply on the
next session (Stop, then Talk), except **Volume**, which takes effect
immediately.

Both providers offer volume, turn detection, and barge-in. The turn-detection
controls differ because each provider exposes its own voice-activity-detection
(VAD) knobs. **Speed** is OpenAI only (the Gemini Live API has no playback-speed
setting).

- **Volume** - Output loudness of the assistant's voice (0-125%, default 100%).
  It boosts above 100% so you can lift the assistant over loud playback.
  Adjustable live during a session, so you can balance the assistant against the
  music coming from Ableton without touching Live's mixer.
- **Speed** _(OpenAI only)_ - Playback speed of the assistant's voice
  (0.5×-1.5×, default 1.0×).
- **Turn detection** - How the model decides you've finished speaking, via voice
  activity detection, or "VAD". The controls differ by provider:
  - **OpenAI** picks a VAD mode:
    - **Server VAD (volume-based)** - Detects the end of your turn from audio
      volume. Adds **Threshold** (activation volume, 0-1; higher ignores quieter
      input) and **Pause** (how long to wait after you stop speaking).
    - **Semantic VAD (model-based)** - The model decides when you've finished a
      thought. Adds **Eagerness** (Auto, Low, Medium, or High).
  - **Google (Gemini)** exposes sensitivity and timing directly:
    - **Start-of-speech / End-of-speech sensitivity** - High (detects more
      readily) or Low.
    - **Silence** - How long (ms) to wait after you stop speaking before ending
      your turn.
    - **Prefix padding** - How much audio (ms) to keep before detected speech
      onset.
- **Enable barge-in** - When on, speaking interrupts the assistant while it's
  still talking. **Off by default for OpenAI, on by default for Gemini.** Use
  headphones; without them, the assistant's own voice can trigger interruptions.
  With it off, your mic is muted until the assistant has actually finished
  speaking, not just finished generating. The two are seconds apart, and that
  tail is exactly when people talk over it.

### Presets

A preset is a named, one-click bundle of a full chat setup: **provider**,
**model**, **thinking** level, **small model mode**, the **enabled toolset**,
and the **notation**. Because a preset spans both the Connection and Tools tabs,
it gets its own home here.

<img src="/img/producer-pal-chat-settings-presets.png" alt="Presets" width="500"/>

The preset buttons save the moment you click them. Unlike everything else in
this dialog, they don't wait for the footer **Save**.

- **Preset** dropdown - Select a saved preset to load its whole bundle into the
  form. It doesn't take effect until you **Save** the settings, so you can
  review or tweak it first.
- **New…** - Capture the current settings as a new named preset. Fill in the
  name and click **Create preset**. You can add an optional **Description** to
  note what it's for (e.g. "cheap bulk-edit worker"). While this form is open
  the dialog won't close out from under it: the footer **Save** is disabled, and
  clicking outside or pressing <kbd>Esc</kbd> shakes the dialog instead of
  dismissing it. Click **Cancel** to drop the draft.
- **Update** / **Delete** - Overwrite or remove the selected preset. A note
  appears when the form has drifted from the selected preset. Editing a selected
  preset's **Description** saves as you type, with no **Update** needed, so a
  wording fix won't re-capture your settings.
- **Subagent preset** - Choose what a spawned subagent runs under when the
  experimental **Subagent** tool is enabled (on the Tools tab). Leave it on
  **Inherit current settings** and each subagent clones your current chat
  config. Pick a preset instead and every subagent runs on that preset's
  **model**, **thinking**, **small model mode**, **toolset**, and **notation**,
  so you can pair a strong planner with uniform, cheaper workers, or send a
  Stark-speaking subagent to do drum work while your own chat stays on bar|beat.
  (A preset that never saved a toolset or notation keeps the current
  conversation's.) Subagents can never spawn their own subagents, whatever a
  preset's toolset enables.

Configure the model and inference on the **Connection** tab and the toolset and
notation on the **Tools** tab, then come here to save them together. API keys
(kept per-provider) and appearance preferences are never part of a preset. A
preset only _names_ which provider to use and resolves its key from your stored
settings.

::: warning Loading a preset can change the device notation

Unlike the rest of a preset, notation also lives on the device. Loading a preset
that carries one and Saving changes the default notation for MCP clients and the
device Setup pane too, the same as setting it directly on the Tools tab (except
on a phone or another computer, where it applies to that browser only).
Conversations already open are unaffected, each keeping the notation it started
with, and a preset used as the **Subagent preset** applies its notation only to
its own worker, never to the device.

:::

### Tools

The Tools tab controls which tools the chat UI's AI can call. With a cloud model
you can leave everything on. With a local model (Unsloth, Ollama or Bionic),
enable only the tools you need, because the context savings matter.

Disabling a tool also drops the part of the
[Producer Pal Skills](/guide/customizing-skills) that teaches it. Turn off
library search and the AI stops being told how to search a library it can't
reach. The saving is therefore bigger than the tool's own schema, and you don't
have to trim skills by hand to match your toolset.

The header's count is out of all 24 tools, so it reads **22/24** out of the box:
the two experimental ones (**Live API** and **Subagent**, both under
**Advanced**) are off until you switch them on. The denominator stays put as
they move, so the fraction always means how much of the full set you're running.

Like the notation below, each conversation is pinned to the toolset it ran with,
so a change here takes effect in a **new conversation**. Switching a tool off
doesn't withdraw it from a chat that has already been calling it, and reopening
an old conversation brings back the tools it ran with rather than today's
selection. A transcript full of successful calls to a tool is itself an
instruction to keep calling it.

When your current selection has moved on from the open conversation's, the
header's tools count turns amber (hover it for the conversation's locked count
and what the default is now), and the settings dialog says which
conversation-specific settings are in play. Conversations saved before 2.1.0
have no pinned toolset and reconnect on the current selection.

Consult [the Features page](/features) for more info on what each tool does.

<img src="/img/producer-pal-chat-settings-tools.png" alt="Tools settings" width="500"/>

The **Context** checkbox under **Core** controls the Context tool, which AI uses
to _edit_ your [context and memory](/guide/context) and to load a memory entry
it wants to read in full. Turn it off to keep AI from changing them. Your
project context, global context, and the memory index are attached when AI
connects either way, so to stop it reading a layer, empty that layer. **Edit
Context** below the checkbox opens the context editor.

The experimental **Subagent** checkbox under **Advanced** lets the AI delegate
work to nested assistants. See [Subagents](#subagents).

The **Live API** checkbox under **Advanced** behaves differently from the other
toggles. The rest only filter which tools the Chat UI's AI can see, but this one
mirrors the device's Setup-tab **Direct Live API** toggle, so enabling it here
also turns the tool on at the device level (MCP clients and the
[REST API](/guide/rest-api) will see it too). It is off by default; see
[Direct Live API](/features/tools#ppal-live-api) for why. It is still pinned to
the conversation like the rest of the toolset, so flipping the device flag
doesn't add or remove the tool mid-chat. On a phone or another computer it is
read-only: change it on Live's computer.

**Send sample audio to MCP clients**, below the tool groups, lets other AI apps
ask for an audio clip's source file. It is off by default and saved on Live's
computer, and it is the same setting as **Sample Audio** on the device's Setup
tab. On a phone or another computer it is read-only: change it on Live's
computer. It does nothing for the Chat UI's own AI, which can't listen to audio.
Few apps and models are known to understand it yet: see
[Sample audio](/features/tools#sample-audio).

The **Notation** dropdown, at the bottom of the **Clip** group, chooses how the
AI reads and writes clip notes: **[bar|beat](/features/midi-notation#bar-beat)**
(the default), **[MIDI JSON](/features/midi-notation#midi-json)**, or
**[Stark](/features/midi-notation#stark)** (a literal, round-trippable notation
with chord symbols, friendly to small/local models). See
[MIDI Notation](/features/midi-notation) for the tradeoffs. Like the Live API
toggle, this mirrors the device's Setup pane, so changing it here also changes
the default for MCP clients and the [REST API](/guide/rest-api). On a phone or
another computer, it starts from the device's notation, but a change applies to
that browser only.

Each chat conversation locks the notation it started with, so the switch takes
effect in a **new conversation**. An open chat keeps reading and writing the
notation it has been using all along, and reopening an old conversation resumes
in whatever notation its notes were written in. The AI is never taught one
notation and then handed notes in another.

### Installation

The Installation tab puts Producer Pal's files in your Live User Library. Both
cards use the one User Library path at the top of the tab.

- **Max for Live device:** copies the Producer Pal device you loaded into your
  User Library, so every Live Set can find it. The device shows a **Finish
  installation…** button until it's there (and the remote script and companion
  devices are current); the button opens this tab. A development (unfrozen)
  device can't be copied, but it can install the companion devices. A Live Set
  remembers the file a device was loaded from, so a device loaded from Downloads
  stays tied to that file. Once the remote script is running and your User
  Library has a copy that is the same version or newer, **Swap** replaces the
  device in your Set with it. The AI connection drops for a moment while the new
  device starts. Save your Live Set afterwards so it keeps using the User
  Library copy. The card also says whether the companion devices (the two
  [plug-in wrapper devices](/guide/plugins), the MPE adapter and the
  [PPal Analyzer](/features/tools#ppal-read-track)) are in your User Library,
  and installs them along with the device.
- **Control Surface remote script:** installs the Producer Pal
  [remote script](/guide/remote-script), which adds clip automation, undo and
  redo, and loading plug-ins, Max for Live devices and presets. It shows whether
  the script is installed and whether Live is running it, and offers an update
  when your Producer Pal build has a newer one. The header also flags this, so
  you can spot it without opening Settings.

Installing and **Swap** work only when the chat UI is open at `localhost` or
this computer's IP address (for example from another computer on your network,
with **Remote Control** on). Through a web tunnel's domain name, the tab shows
status but refuses to install, so another website can't install files on your
computer.

<img src="/img/producer-pal-chat-settings-remote-script-running.png" alt="Installation tab" width="500"/>

See the [remote script guide](/guide/remote-script) to install and enable it.

Two checkboxes under **Options**, at the bottom of the tab, control the notices
on the device:

- **Warn when installation is incomplete** - On by default. The device shows
  **Finish installation…** while its User Library copy, the remote script or a
  companion device is missing or out of date. It gives way to the **Update
  available** notice, which sits in the same spot. Turn this off and the device
  never shows it.
- **Automatically check for new versions** - On by default. Producer Pal asks
  GitHub once per device load whether a newer release exists, and shows an
  `(update)` link next to the version number when there is one. Turn this off
  and it never contacts GitHub.

Both checkboxes apply immediately (no Save) and are machine-wide: they are
stored in `~/.producer-pal/settings.json` and also govern the device's own
notices. The `×` beside the `(update)` link dismisses that version's notice in
both places; a later release brings it back. The same file holds the
[tool timeouts](/guide/timeouts), which you edit by hand.

Under **Remote Control**, **Allow other computers to connect** is the same
setting as the **Remote Control** toggle on the device (see the
[device guide](/guide/device#setup-tab)). It applies immediately and shows what
the server reports, and it picks up a change made on the device when you come
back to the window. It is off by default, and with it on, anyone on your network
can control Live, and there's no password. To turn it on, open the Chat UI at
`localhost` on Live's computer: it refuses to turn it on from other phones and
computers on your network, from web tunnels, and from other websites. Turning it
off from another phone or computer cuts it off.

### Preferences

The Preferences tab controls visual preferences and conversation management:

<img src="/img/producer-pal-chat-settings-preferences.png" alt="Preferences settings" width="500"/>

- **Theme** - Light, Dark, or System (follow your OS preference)
- **Show message timestamps** - Display the date and time next to each message
- **Show help links** - Show or hide the documentation help buttons (?) in the
  header and settings
- **Show message token usage** - Display token counts after each AI response
  (see [Token Usage](#token-usage) below)
- **Tool steps per turn** - How much tool work one turn may do before it stops
  and hands control back (5-100, default 25). Raise it if long arrangement tasks
  keep stopping partway; lower it to keep a looping model on a shorter leash.
  Subagents get the same budget for their own work. A change applies to new
  conversations; the open one keeps the budget it started with.
- **Cleanup Conversations** - Bulk-delete conversations:
  - **Delete unstarred** - Remove all non-bookmarked conversations
  - **Delete all** - Remove every conversation

Both delete actions ask for confirmation and cannot be undone.

## Token Usage

[Tokens](https://en.wikipedia.org/wiki/Large_language_model#Tokenization) are
the units AI models use to process text, roughly ¾ of a word on average. They
determine API costs and context limits.

When "Show message token usage" is enabled in [Preferences](#preferences), each
AI response shows a token summary:

```
tokens: INPUT (NEW new) (CACHED cached) → OUTPUT (REASONING reasoning) · SPEED tok/s · TIME to first token
```

- **Input** - Total input tokens for this step. Input tokens accumulate across
  messages because each request includes the full conversation history
- **New** - How many input tokens are new content compared to the previous step
  (omitted on the first message)
- **Cached** - How many input tokens were read from the provider's cache (only
  shown when non-zero)
- **Output** - Tokens generated by the AI
- **Reasoning** - Tokens spent on thinking/reasoning, which are a subset of the
  output token count (only shown when non-zero)
- **Speed** and **time to first token** - Output tokens per second, and how long
  the first output took to arrive. Each is left out when it can't be measured
- **Context** (Unsloth, Ollama and Bionic only) - How full the model's context
  window is after this step (its input plus output). It turns amber at 70% and
  red at 90%. A local server may quietly drop older messages when the window
  fills, which can make the model lose track. When that seems to have happened,
  or the window is almost full, a warning suggests compacting the conversation
  (🗜). To get an error instead of dropped messages in Bionic / LM Studio, set
  **Context Overflow** to **Stop at Limit** (see
  [local model tips](/installation/local-ai#tips))

On wider screens, the conversation history sidebar also shows per-conversation
token totals in the format `tokens: INPUT (CACHED cached) → OUTPUT`,
representing cumulative usage across the entire conversation. The cached part is
left out when it's zero.
