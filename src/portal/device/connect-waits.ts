// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

/** How long a tool call waits for the device to connect, and how long a connect may run */
export interface ConnectWaits {
  /** A call's wait for a device on this computer */
  localMs: number;
  /** A call's wait for a device on another computer */
  remoteMs: number;
  /** A call's wait once a probe found the device silent this outage */
  silentMs: number;
  /** The most a connect may run once its caller has stopped waiting */
  backgroundMs: number;
}

/**
 * The device's own Node process answers `initialize` without asking Max or
 * Live, so a healthy device answers in milliseconds. The waits are far above
 * that on purpose, so a slow computer (or a slow link, for a remote device) is
 * not mistaken for a dead one, and still below the ~60 s where MCP clients give
 * up. A device slower still loses one call, not the connection: the connect
 * goes on for `backgroundMs` and the next call finds it done.
 */
export const CONNECT_WAITS: ConnectWaits = {
  localMs: 10_000,
  remoteMs: 20_000,
  silentMs: 2000,
  backgroundMs: 45_000,
};
