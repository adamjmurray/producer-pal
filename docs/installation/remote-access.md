---
translate: true
description:
  Control Ableton Live from a phone or another computer. Turn on Producer Pal's
  Remote Control for your network, or use a web tunnel for chat websites.
---

# Remote Access

Reach Producer Pal from somewhere other than Live's computer: another computer
on your network, or a chat website (claude.ai, ChatGPT, Mistral Vibe) through a
web tunnel.

## Local Networks

For studios, classrooms, or performances on a local network, you don't need a
tunnel. By default only Live's computer can connect. To let phones and other
computers in, turn on **Remote Control** in the device's
[Setup tab](/guide/device#setup-tab). It's saved for this computer, not in your
Live Sets. It takes effect right away, and open connections drop for a moment.
You can also turn it on in the Chat UI under Settings → Installation → Remote
Control. That works from the Chat UI open at `localhost` on Live's computer.
Other phones and computers on your network, web tunnels, and other websites
can't turn it on.

::: warning No Password

With the setting on, anyone on the same network can control Ableton Live.
Producer Pal has no password, so only turn it on for a network you trust, and
turn it off when you're done. Changing the port (default: 3350) makes accidental
discovery less likely, but it is not real access control.

A connected client can also turn on [sample audio](/features/tools#sample-audio)
and receive audio files from your computer: the ones used in your Live Set, and
any other it loads into a clip by its path.

:::

**Upgrading to 2.6:** other phones and computers could connect without this
setting before. They can't now until you turn it on.

Update the `:3350` in your AI connection settings if you change the port in the
Producer Pal Max for Live device.

### Chat From a Phone or Another Computer

1. Turn on **Remote Control** in the device's Setup tab.
2. Connect the phone or other computer to the same Wi-Fi network as Live's
   computer.
3. Find the IP address of Live's computer. On a Mac: System Settings → Wi-Fi →
   Details → TCP/IP. On Windows: Settings → Network & internet → Wi-Fi → your
   network.
4. In the phone's browser, open `http://<that address>:3350`, for example
   `http://192.168.1.20:3350`.
5. Set up the AI in the chat's settings. Each browser keeps its own settings, so
   paste your API key again.

Some things only work on Live's computer: voice mode, and changing the device's
own settings. In the chat UI's settings on another device, **small model mode**
and **notation** apply to that browser only, and **Live API** and **Send sample
audio to MCP clients** show their settings but can only be changed on Live's
computer.

[Local AI](./local-ai) running on Live's computer works from a phone too: leave
the Unsloth, Ollama or Bionic URL at its default (`http://localhost:8888`,
`http://localhost:11434` or `http://localhost:1234`), and Producer Pal passes
the chat through to Live's computer. A custom URL is called straight from the
phone. While Remote Control or a web tunnel is on, anyone who can reach Producer
Pal can also use your local AI this way, and load and unload Bionic / LM Studio
models (never download or delete).

### API Keys Over Plain HTTP

The chat UI keeps your API key in the browser, encrypted. An online provider's
key goes straight from your browser to the provider, not through a Producer Pal
server. (Voice mode, which only works on Live's computer, sends the key to
Producer Pal on that computer to get a short-lived token from the provider.)

A key for local AI on Live's computer, such as Unsloth's, is different: from a
phone or another computer it goes through Producer Pal to reach the model
server, over the same unencrypted connection described below.

The encryption keeps your key out of plain-text browser storage, so a stray
program that scans your files for API keys won't find it. That's a step up from
keeping keys in a plain text file, as many tools do. It doesn't stop something
that targets the chat UI on purpose: the decryption key lives in the same
browser, and any script running in the page can use it.

On a phone or another computer, the address starts with `http://`, so the
connection to the chat UI isn't encrypted. Your key is still stored encrypted,
but anyone on that network could alter the page. For a trusted home or studio
network that's usually fine. A [web tunnel](#web-tunnels) gives an encrypted
connection and is the better way to use the chat UI from another computer.

## Web Chat

Use Producer Pal from a provider's chat website. Websites can't reach Live on
your computer, so each one needs a [web tunnel](#web-tunnels) first.

<!--@include: ../_partials/web-chat-warning.md-->

| Web App                            | Provider  | Cost                                      |
| ---------------------------------- | --------- | ----------------------------------------- |
| [Claude](./claude-web)             | Anthropic | Claude account (subscription recommended) |
| [ChatGPT](./chatgpt-web)           | OpenAI    | Subscription (for advanced settings)      |
| [Mistral Vibe](./mistral-vibe-web) | Mistral   | Mistral account                           |

The AI is the same as in the desktop apps. The tradeoff is the tunnel: more
setup, and Live is reachable by anyone with the link.

## Web Tunnels

A tunnel gives your Producer Pal a public web address. A tunnel running on
Live's computer and pointed at `localhost` works with **Remote Control** off.
One running in WSL2, Docker, or a VM, or pointed at the computer's network
address, needs the setting on.

The chat UI works through the tunnels below. On your own domain (a named
Cloudflare tunnel, a custom ngrok domain), connecting claude.ai, ChatGPT, or
Mistral Vibe works, but the chat UI and REST API don't yet.

::: danger Security Warning

Producer Pal has no authentication. Anyone with your tunnel URL can control
Ableton Live. Keep the URL secret and only share with trusted collaborators. If
someone discovers it, restart your tunnel to get a new URL.

A connected client can also turn on [sample audio](/features/tools#sample-audio)
and receive audio files from your computer: the ones used in your Live Set, and
any other it loads into a clip by its path.

:::

### Cloudflare Quick Tunnels (Recommended)

- No account needed to get started
- Randomized domains so you can restart if one leaks
- Install: `brew install cloudflared` (macOS) or
  [check the website for install instructions](https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/do-more-with-tunnels/trycloudflare/)
- Run: `cloudflared tunnel --url http://localhost:3350`

### Pinggy

- No installation required on macOS
- Run: `ssh -R 80:localhost:3350 a.pinggy.io`
- Free tier limited to 60 minutes,
  [check the website for more info](https://pinggy.io/)

### ngrok

::: warning Persistent Domain

ngrok gives a single persistent domain to all free accounts on sign-up, which,
if leaked, can't be changed. For this reason, it's only recommended for paying
ngrok customers.

:::

- Install: `brew install ngrok` (macOS) or
  [check the website for install instructions](https://ngrok.com)
- Run: `ngrok http http://localhost:3350`
