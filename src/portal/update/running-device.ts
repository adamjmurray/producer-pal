// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { type HostDevice } from "#src/shared/max/contracts/device-install-contract.ts";

/** The Producer Pal device the bridge is connected to, as the update sees it. */
export interface RunningDevice {
  /**
   * Connect to the device's server; throws until it answers, or when it
   * hasn't within `timeoutMs`
   */
  connect: (timeoutMs?: number) => Promise<void>;
  /** The version the connected server reported, if it did */
  version: () => string | undefined;
  /** Drop the connection, so the next connect asks whatever answers now */
  reset: () => void;
  /**
   * Whether a plain ppal-connect (no versionCheck) has worked on this portal.
   * Without one, no chat on it can have loaded the Skills.
   */
  fullConnectSeen: () => boolean;
  /**
   * Whether small-model mode is on for the portal's calls, set on the portal or
   * on the device. False when the device can't say. Never throws.
   */
  smallModelMode: () => Promise<boolean>;
  /**
   * Where the device says it sits in the Live Set right now. Null when it
   * can't say within `limitMs`, including every device older than this
   * question. Never throws.
   */
  hostDevice: (limitMs: number) => Promise<HostDevice | null>;
  /** Tell the client to re-list tools, which may differ between versions */
  toolsChanged: () => void;
}
