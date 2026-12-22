// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

// The ppal-manage fragment, gated on that one tool. Standard depth only: small-
// model mode never offers the tool, so there is no basic variant.

/**
 * Undo and redo through ppal-manage: what a step is, who else's edits it holds,
 * and what the remote script has to do with it.
 */
export const history = `## Undo & Redo

\`ppal-manage\` \`undo\`/\`redo\` step Live's own history: one step is one of your write calls that changed something, or one edit the user made in Live. A call that converted devices (a track to a Drum Rack, a pad to \`t+\`, \`sliceToDrumRack\`) and changed anything else is two per converted target, and a call that set a hosted plug-in param that has automation or a slot is two. \`steps\` takes several: count them for "undo all that". Say what you're undoing, and ask first if they may have edited since. They need the remote script: if it isn't installed, \`install-producer-pal\` installs it (and the device), then the user restarts Live.`;
