---
translate: true
description:
  Fix Producer Pal when the AI won't use its tools, the connection fails, or
  every tool call times out. Also covers npx and remote script problems.
---

# Troubleshooting

## AI Won't Use Producer Pal

### Verify Your Setup

- Producer Pal Max for Live device is running in Ableton Live and displays
  "Producer Pal Running"
- Producer Pal tools are enabled in your AI app (most apps let you view
  available MCP tools/extensions)
- If either was missing, start a new conversation. If that doesn't work, restart
  your AI app completely.

### If AI Claims It Can't Interact with Ableton Live

1. Ask "what tools do you have?"
2. Verify it lists Producer Pal tools like `ppal-connect`
3. Say "call your ppal-connect tool"

Once ppal-connect is called, Producer Pal should work. If "connect to ableton"
doesn't trigger it, try:

- "connect to ableton with your tools"
- "connect to ableton with your ppal-connect tool"

If tools are visible but the AI won't call them, check you're using a model that
supports tool calling. Many local models (including some in Bionic) don't
support tools.

## Connection Issues

- Ensure Producer Pal device is loaded and running in Ableton Live
- Check that port 3350 is not blocked by firewall
- Antivirus web protection (for example Norton Safe Web) can break the
  connection even on the same computer. Add an exception for `127.0.0.1` in the
  antivirus. If your AI app connects with a `localhost` URL, change it to
  `http://127.0.0.1:3350` so the exception applies. Claude Desktop and
  `npx producer-pal` use `127.0.0.1` by default since v2.6.1.
- Connecting from another computer or phone, a VM, WSL2, or Docker? Turn on
  **Remote Control** in the device's [Setup tab](/guide/device#setup-tab). It's
  off by default.
- For remote connections, verify your
  [tunnel](/installation/remote-access#web-tunnels) is active

## Every Tool Call Times Out

The AI app connects and lists the tools, but every call fails with "Tool call
timed out" (or, since v2.7.0, "Producer Pal's device isn't answering its
server"), even in an empty Live Set.

Producer Pal needs Live's audio to be on. In Live's Settings → Audio, set
**Driver Type** to anything other than "No Audio" (on macOS, "CoreAudio"). It
starts working again right away, with no need to reload the device.

Since v2.7.0 you can check from a terminal:

```bash
curl -s http://127.0.0.1:3350/status
```

`"deviceAnswered": false` means the server is running but can't reach the
device.

If only big operations run out of time, see [Tool Timeouts](/guide/timeouts).

## MCP Server Not Found

- If using npx: Ensure Node.js 20+ is installed and accessible from your
  terminal
- Try running `npx -y producer-pal@latest` manually to test if it works (it
  won't output anything, but it shouldn't error or exit until you ctrl+c)

## `npx` Is Running an Old Version

If you connect with `npx producer-pal` (used by Codex, Claude Code, and most
other CLI/MCP setups), your coding agent may fail with a **misleading error**,
often something like "cannot connect to MCP server", even though Ableton Live
and the Producer Pal device are running fine. When the device has been upgraded
but the bridge is still an older version, the two may be incompatible, and the
agent reports a generic connection failure that doesn't point at the real
problem.

The cause is usually **an old copy of `producer-pal` already on your machine**.
Before `npx` fetches anything, it looks for a `producer-pal` command that is
already installed, and runs that instead, with no version check. It finds one
if:

- you ever ran `npm install -g producer-pal`, or
- you launch your agent from a project folder with its own `producer-pal` in
  `node_modules`.

**Fix: pin `@latest` in your MCP config.**

```json
{
  "command": "npx",
  "args": ["-y", "producer-pal@latest"]
}
```

A version tag makes `npx` skip the already-installed copy and resolve against
npm every time. Then restart your AI app.

If you do have a stale global install, you can also remove it so nothing shadows
`npx` again:

```bash
npm uninstall -g producer-pal
```

::: tip Don't fix this with `npm install -g producer-pal@latest`

It works today and breaks at the next release. You're back to an old global copy
shadowing `npx`, which is the problem in the first place. Pin `@latest` in the
config instead.

:::

## The AI Misses Parts of the Skills

Connecting loads Producer Pal's Skills, about 70,000 characters. Some apps cut a
tool result that long, or save it to a file and show the AI only part of it. The
AI then says the connect result was truncated, or ignores how-to guidance it
should know, such as the mixing workflow.

- **Unsloth:** raise **Settings** &rarr; **Chat** &rarr; **Tool output length**
  to 128,000.
- **Codex and the ChatGPT app:** Producer Pal hands them the Skills in several
  smaller results. See [below](#codex-misses-parts-of-the-skills) if it still
  happens.
- **Mistral Vibe CLI:** it has no setting for this, so Producer Pal hands it the
  Skills in several smaller results. Connecting takes a few calls.
- **Google Antigravity:** it has no setting for this. Producer Pal asks the AI
  to read the whole result. If it doesn't, tell it: "Read the whole connect
  result."

## Codex Misses Parts of the Skills

In Codex (the CLI, the ChatGPT app's Codex mode, or the IDE extension), the AI
says the connect result was truncated, or ignores how-to guidance it should
know, such as the mixing workflow.

Codex cuts long tool results to about 10,000 tokens. Producer Pal 2.7.0 and
later hand Codex the Skills in several smaller results instead, so connecting
takes a few calls and needs no Codex settings. If you still see this:

- Update the Producer Pal device in Live to 2.7.0 or later.
- If your Codex config runs Producer Pal with `npx`, make sure it says
  `producer-pal@latest`, then restart Codex and start a new chat.

## Tools Not Appearing

- Toggle the Producer Pal device off and on in Live
- Restart your AI interface
- Check the Max console for error messages (click the three-dot menu in the
  upper right of the device and choose "Open Max Window")

## Some Features Require Live 12.4+

Producer Pal runs on Live 12.3, but some features need **Live 12.4 or later**.
They rely on capabilities in the version of Max that ships with Live 12.4 and
up.

<!--@include: ../_partials/live-version.md-->

Symptoms on older Live versions:

- The AI reports it can't read your Live library, or can't do one of the things
  listed above, and says you need Live 12.4 or later.
- On older Producer Pal versions the device may fail to start, with an error
  mentioning `node:sqlite` in the Max console.

What to do:

- **Update Ableton Live to 12.4 or later** (recommended).
- **If you use a standalone Max** (for example, for Max development) instead of
  the Max bundled with Live, make sure it is updated to the latest version. You
  can also turn off the "Use Max Application" option in Live's preferences so
  Live uses its own bundled Max.

Connecting to Ableton and the other tools keep working on 12.3.

## Remote Script Features Not Working

If the AI says automation, undo, or loading plug-ins needs the remote script, or
says to update it, open **Settings → Installation** in the Chat UI (or click
**Finish installation…** on the device) and check the remote script:

- **Not installed:** click **Install**, restart Live, and choose Producer Pal as
  a Control Surface.
- **Installed but not running:** restart Live, and check the Control Surface
  slot is set to Producer Pal.
- **Update offered:** an out-of-date script is ignored until you update it.
  Click **Update**, then restart Live.

See [Remote Script](/guide/remote-script#check-it-s-working) for details.

## After Upgrading

If Producer Pal stops working after installing a new version:

- **Claude Desktop users:** Make sure you uninstalled the old extension before
  installing the new one
- **All users:** Verify you replaced the `.amxd` device (and the `.mcpb`
  extension if applicable for your installation)
- **Remote script users:** Update it in **Settings → Installation**, then
  restart Live (see [Remote Script](/guide/remote-script#updating))
- Try deleting and re-adding the Producer Pal device in Ableton Live
- Restart your AI app completely
- Start a fresh conversation

## Still Need Help?

If these steps didn't resolve your issue, check the
[list of open issues](https://github.com/adamjmurray/producer-pal/issues) or
[file a new issue](https://github.com/adamjmurray/producer-pal/issues/new/choose).
You can also ask in
[GitHub Discussions](https://github.com/adamjmurray/producer-pal/discussions).
