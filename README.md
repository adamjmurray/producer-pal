<h1 align="center"><a href="https://producer-pal.org"><sub><img src="./assets/image/producer-pal-logo-animated.svg" height="40"/></sub> Producer Pal™</a></h1>

<!-- languages -->
<p align="center"><b>English</b> · <a href="./readme/README.de.md">Deutsch</a> · <a href="./readme/README.es.md">Español</a> · <a href="./readme/README.fr.md">Français</a> · <a href="./readme/README.it.md">Italiano</a> · <a href="./readme/README.ja.md">日本語</a></p>
<!-- /languages -->

**Control Ableton Live with words**

Producer Pal is an **Ableton MCP** server that brings **AI to Ableton Live** —
works with Claude, Gemini, ChatGPT, Ollama, and more. It's also an open **REST
API for Ableton Live**: the AI is optional, so scripts, coding agents, and your
own tools can read and edit a Live Set with plain HTTP.

<p align="center"><b>📖 <a href="https://producer-pal.org">producer-pal.org</a></b></p>

<a href="https://producer-pal.org"><img src="./assets/image/screenshot.png" alt="Producer Pal Screenshot" width="1000"></a>

## Install in One Step

Add Producer Pal to your AI app, open Ableton Live, and say **"connect to
ableton"**. The AI sets up the rest.

### Claude Desktop

Download
[Producer_Pal.mcpb](https://github.com/adamjmurray/producer-pal/releases/latest/download/Producer_Pal.mcpb)

### ChatGPT desktop app

Download
[producer-pal-codex.zip](https://producer-pal.org/downloads/producer-pal-codex.zip)
and [upload it in Codex mode](https://producer-pal.org/installation/chatgpt-app)

### Claude Code

```bash
claude mcp add producer-pal -- npx -y producer-pal@latest
```

### Codex CLI

```bash
codex mcp add producer-pal -- npx -y producer-pal@latest
```

### Any other MCP app

Use this as the MCP server command:

```bash
npx -y producer-pal@latest
```

### No AI app?

Download
[Producer_Pal.amxd](https://github.com/adamjmurray/producer-pal/releases/latest/download/Producer_Pal.amxd)
and drop it on a MIDI track. It has a built-in chat that works with API keys and
local models.

### No AI at all?

Download
[Producer_Pal.amxd](https://github.com/adamjmurray/producer-pal/releases/latest/download/Producer_Pal.amxd)
and drop it on a MIDI track. Then anything that can make an HTTP request can
read and edit your Live Set with the
[REST API](https://producer-pal.org/guide/rest-api):

```bash
curl -X POST http://localhost:3350/api/tools/ppal-read-live-set \
  -H 'Content-Type: application/json' -d '{}'
```

### Requirements

Needs [Ableton Live 12.3+](https://www.ableton.com/live/) with
[Max for Live](https://www.ableton.com/live/max-for-live/). Live 12.4 or later
is recommended: a few features don't work on 12.3. The commands need
[Node.js 20+](https://nodejs.org/en/download); ChatGPT and Codex need 22+.

Producer Pal is free. The AI is not, unless you run a local model: your AI
provider charges for usage, including mistakes and results you don't keep.
Results vary by model and task and aren't guaranteed. See
[AI Costs and Results](https://producer-pal.org/support#ai-costs-and-results).

**→ [Installation guide](https://producer-pal.org/installation)** for
Antigravity, Mistral Vibe and every other option

## Demos

- [Ableton Live Project Management with Producer Pal](https://www.youtube.com/watch?v=_pB3qESiIhw)
- [Producer Pal Walk-through with Claude Desktop](https://www.youtube.com/watch?v=IB19LqTZQDU&list=PLFqWfbwGKmqenUb1DUFZ5ECYU6klUWNtX&t=202s)

## Vision

Producer Pal exists to help people make music instead of using AI to make music
for them. It works with any AI provider, cloud or local, or with no AI at all,
and it's open source.

**→ [Read the full Vision](https://producer-pal.org/vision)**

## Resources

- [Documentation](https://producer-pal.org)
- [REST API](https://producer-pal.org/guide/rest-api) &
  [Extending Producer Pal](https://producer-pal.org/extending)
- [Video Tutorials](https://www.youtube.com/playlist?list=PLFqWfbwGKmqenUb1DUFZ5ECYU6klUWNtX)
- [Latest Releases](https://github.com/adamjmurray/producer-pal/releases)
- [Discord Community](https://discord.gg/rmU3DSzgwH)
- [Feedback & Support](https://forms.gle/YTrnUJQTBrrdwNiu5)
- [Discussions](https://github.com/adamjmurray/producer-pal/discussions)
- [Issues](https://github.com/adamjmurray/producer-pal/issues)

## Contributing

Star ⭐️ the repo to help others discover Producer Pal!

Want to contribute? See [CONTRIBUTING.md](./CONTRIBUTING.md). Building from
source and other technical details are in [DEVELOPERS.md](./DEVELOPERS.md).

The German, Spanish, French, Italian and Japanese pages are machine-translated.
If one reads wrong, see
[Improve a Translation](https://producer-pal.org/support/translations).

### Contributors

Created by Adam Murray ([@adamjmurray](https://github.com/adamjmurray)).

Thanks to everyone who has contributed to Producer Pal:

- Jeferson Araujo ([@jepharaujo](https://github.com/jepharaujo))
- Diego ([@DailyDisco](https://github.com/DailyDisco))
- [@egemenkaraokhiroba](https://github.com/egemenkaraokhiroba)
- Ilan Gitter ([@gitteri](https://github.com/gitteri))
- Eike Haß ([@eike-hass](https://github.com/eike-hass))
- Taylor Haun ([@taylorhaun](https://github.com/taylorhaun))
- Guido Macchi (outside contributor)
- Roman ([@romanr](https://github.com/romanr))
- Bart Saunders ([@Trabz2020](https://github.com/Trabz2020))
- Serhii ([@joyshmitz](https://github.com/joyshmitz))
- [@sytham](https://github.com/sytham)
- Thomas Winckell ([@thomaswinckell](https://github.com/thomaswinckell))
- Dominik Zeman
  ([@dominikzeman56-cloud](https://github.com/dominikzeman56-cloud))

## Open Source

Producer Pal is open source software licensed under the
[MIT License](./LICENSE). This means:

- Free to use (no subscriptions, paywalls, or "premium" features)
- Source code is public and development happens on GitHub
- You can fork, modify, and redistribute it, including in commercial projects,
  as long as you keep the license notice
- The Producer Pal name is a trademark, so a fork needs its own name (see
  [TRADEMARK.md](./TRADEMARK.md))
