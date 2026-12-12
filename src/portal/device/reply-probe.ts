// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { type ReplyCheck } from "./check-reply.ts";

/**
 * Asks the device whether its replies arrive damaged. A silent device (accepts
 * the connection, never answers) costs the full probe timeout, so that result
 * is kept until the device connects. Limit: a device that turns from silent to
 * damaged mid-outage keeps getting the plain can't-connect guidance until it
 * connects once. Quick results aren't kept.
 */
export class ReplyProbe {
  private pending: Promise<ReplyCheck> | null = null;
  private silent = false;
  private readonly check: (mcpUrl: string) => Promise<ReplyCheck>;
  private readonly mcpUrl: string;

  constructor(check: (mcpUrl: string) => Promise<ReplyCheck>, mcpUrl: string) {
    this.check = check;
    this.mcpUrl = mcpUrl;
  }

  /** @returns Whether the device's replies arrive damaged */
  async altered(): Promise<boolean> {
    // Calls that arrive while it runs share it.
    const probe = (this.pending ??= this.check(this.mcpUrl));
    let result: ReplyCheck | undefined;

    try {
      result = await probe;
    } finally {
      // Only a silent device costs enough to keep the answer.
      if (result !== "silent" && this.pending === probe) {
        this.pending = null;
      }
    }

    // A probe that finished after a reset belongs to the last outage.
    if (result === "silent" && this.pending === probe) {
      this.silent = true;
    }

    return result === "altered";
  }

  /** @returns Whether a probe found the device silent and that is still held */
  heldSilent(): boolean {
    return this.silent;
  }

  /** The device answered: the next offline spell probes afresh. */
  reset(): void {
    this.pending = null;
    this.silent = false;
  }
}
