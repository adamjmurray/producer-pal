---
translate: true
description:
  Set up Unsloth, Ollama, or Bionic / LM Studio to run local AI in Producer
  Pal's built-in Chat UI. Free, private, and offline with Ableton Live.
outline: [2, 3]
---

# Local AI

Run the AI on your own computer and chat in Producer Pal's built-in chat window:
free, private and offline, but less smart than online AI. Three apps can run it:
[Unsloth](#unsloth) (recommended), [Ollama](#ollama) or
[Bionic / LM Studio](#bionic-lm-studio).
[Other local servers](#other-local-servers) work too.

<!--@include: ../_partials/local-ai-warning.md-->

## What You Need

<!--@include: ../_partials/live-requirement.md-->

## 1. Install the Max for Live Device

<!--@include: ../_partials/device-steps.md-->

## 2. Set Up a Local AI App

Pick one.

### Unsloth (Recommended) {#unsloth}

Haven't installed the device yet? Do
[step 1](#_1-install-the-max-for-live-device) first.

Prefer Unsloth's own chat window? See [Unsloth as a desktop app](./unsloth).

1. Download and install [Unsloth Desktop](https://unsloth.ai/docs/desktop)
   (free).
2. Download a model under **Model hub** that supports tools. If your computer
   can handle it, Qwen 3.8 Flash Next, Qwen 4 and Inkling 2 Mini work best.
   Smaller versions of Qwen, Gemma or Mistral also work. Pick the size Unsloth
   suggests for your computer.
3. Load the model: pick it in the model picker in Unsloth's chat box. (Or turn
   on **Model auto-switch** under Settings &rarr; **API & Deploy**, so the model
   you pick in Producer Pal loads by itself.)

<!--@include: ../_partials/unsloth-context.md-->

4. Create an API key, since Unsloth refuses requests without one. Click your
   avatar at the bottom left, then **Settings** &rarr; **API & Deploy**. Enter a
   **Token name** like `Producer Pal` and click **Create token**:

   <img src="/img/unsloth-api-tokens.png" alt="Creating an access token in Unsloth" width="650"/>

   Pick **Inference only**: Producer Pal only chats and lists models. Copy the
   key right away. Unsloth shows it only once:

   <img src="/img/unsloth-api-token.png" alt="A new Inference only access token in Unsloth, shown once" width="650"/>

5. Settings to use in step 4:
   - Provider: **Unsloth (local)**
   - Unsloth API Key: the key you copied
   - URL: leave it as `http://localhost:8888`
   - Model: pick the model you loaded (it's marked "loaded")

<img src="/img/producer-pal-chat-settings-connection-unsloth.png" alt="Unsloth settings" width="500"/>

### Ollama

Haven't installed the device yet? Do
[step 1](#_1-install-the-max-for-live-device) first.

1. Download and install [Ollama](https://ollama.com/download).
2. Download a model that can control other apps (Ollama calls this "tools"),
   such as `qwen3.8`, `inkling-2-mini`, `gemma4`, `muse-glimmer` or
   `mistral-small3.2`. Open Terminal (Mac) or Command Prompt (Windows), type
   this and press Enter:

   ```
   ollama pull qwen3.8
   ```

   Swap in another name to get a different model. If your computer can handle
   it, a bigger version of a model is smarter. Browse more
   [models that support tools](https://ollama.com/search?c=tools).

3. Open the Ollama app's settings and set **Context length** to **16k or
   higher**. Producer Pal's instructions don't fit in the default, and the AI
   can't use Producer Pal without them. (Running Ollama without the app? Set
   `OLLAMA_CONTEXT_LENGTH=16384` instead.)
4. Settings to use in step 4:
   - Provider: **Ollama (local)**
   - URL: leave it as `http://localhost:11434` (to run Ollama on another
     computer, see
     [the user guide](/guide/chat-ui#local-ai-settings-ollama-bionic))
   - Model: pick the one you downloaded, like `qwen3.8`

<img src="/img/producer-pal-chat-settings-connection-ollama.png" alt="Ollama settings" width="500"/>

### Bionic / LM Studio

Haven't installed the device yet? Do
[step 1](#_1-install-the-max-for-live-device) first.

This is for Bionic. The older LM Studio app also works: its menus differ, but
the settings are the same. Prefer Bionic's own chat window? See
[Bionic / LM Studio as a desktop app](./bionic).

1. Install [Bionic](https://lmstudio.ai/bionic) (free, no account needed).
2. Download a model under Settings &rarr; Explore, such as a recent version of
   Qwen, Inkling, Gemma, Mistral, or Nemotron. It has to support tools: under
   Settings &rarr; Library, a hammer icon marks the ones that do:

   <img src="/img/bionic-tool-icon.png" alt="The hammer icon marks a model that supports tools" width="400"/>

3. Go to Settings &rarr; Local Model API and turn on **Local API server** (it
   should then read "Running") and **CORS** (lets your browser talk to Bionic).
   Copy the **Base URL** while you're here (`http://localhost:1234/v1` by
   default):

   ![Bionic's Local Model API settings](/img/bionic-server-settings.png)

4. Turn on **Just-in-time model loading**, or load a model by having a quick
   chat with it in Bionic first. Set its **context length to 16k (16000) or
   higher**. Loaded models are listed under Settings &rarr; Loaded Instances:

   ![A loaded model instance in Bionic](/img/bionic-loaded-instances.png)

5. Settings to use in step 4:
   - Provider: **Bionic / LM Studio (local)**
   - URL: the Base URL you copied
   - Model: pick a model that supports tools, such as `qwen/qwen3.8-27b`,
     `thinkingmachines/inkling-2-mini`, `google/gemma-4-e4b`,
     `mistralai/devstral-small-2-2512`, or `zai-org/glm-4.7-flash`

### Other Local Servers

Any other app that runs models with an OpenAI-compatible API works too: use the
**Custom (OpenAI-compatible)** provider with the app's URL and model name. See
[Other Services](./api-keys#custom-providers).

## 3. Turn On Small Model Mode (Recommended)

<!--@include: ../_partials/small-model-mode.md-->

## 4. Connect

<!--@include: ../_partials/chat-ui-connect.md-->

<!--@include: ../_partials/check-it-works.md-->

## Tips

<!--@include: ../_partials/local-model-tips.md-->

## Troubleshooting

- **Garbled text like `<|tool_call_start|>...`, or it says it can't connect to
  Ableton:** the model can't use tools. Pick another one: in Ollama, from its
  [tools list](https://ollama.com/search?c=tools); in Bionic, one with the
  hammer icon.
- **The chat says the model isn't loaded (Bionic):** load it in Bionic first, or
  turn on **Just-in-time model loading** under Settings &rarr; Local Model API.
- **The chat says the model isn't loaded (Unsloth):** load the model in Unsloth
  first, or turn on **Model auto-switch** under Settings &rarr; **API &
  Deploy**.
- **Test Connection says "Invalid API key" for Unsloth:** create a new key under
  **Settings** &rarr; **API & Deploy** in Unsloth and paste it in again. A key
  you revoked stops working.
- **Ollama says the model isn't installed, but you downloaded it:** enter the
  full name, including the part after the colon (like `muse-glimmer:30b-mlx`).
  Type `ollama list` in Terminal to see the exact names.
- **Bionic's server isn't behaving:** turn on **Verbose logs** under Settings
  &rarr; Local Model API, then read **Server logs** on the same page.
- **The first reply is slow:** that's normal. Later replies in the same chat are
  usually much faster.

For anything else, see the [Troubleshooting Guide](/support/troubleshooting).
