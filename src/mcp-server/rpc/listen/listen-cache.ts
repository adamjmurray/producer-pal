// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { randomUUID } from "node:crypto";
import {
  type CaptureInfo,
  type CaptureSession,
  type Take,
} from "./listen-types.ts";

export const ROUTE_IDLE_MS = 300_000;
const TAKE_TTL_MS = 86_400_000;

interface CachedTake {
  session: CaptureSession;
  take: Take;
  expires: number;
}

// A stateless MCP POST carries the session key. Never infer it from a previous call.
export class ListenCache {
  private readonly sessions = new Map<string, CaptureSession>();
  private readonly takes = new Map<string, CachedTake>();

  private readonly limit: number;

  constructor(limit = 512 * 1024 * 1024) {
    this.limit = limit;
  }

  session(key?: string): CaptureSession {
    this.prune();

    if (key != null) {
      const session = this.sessions.get(key);

      if (!session) {
        throw new Error(
          "Unknown or expired listening session. Select the track and range again.",
        );
      }

      return session;
    }

    const session = {
      sessionId: randomUUID(),
      owner: randomUUID(),
      expires: Date.now() + ROUTE_IDLE_MS,
    };

    this.sessions.set(session.sessionId, session);

    return session;
  }

  list(session: CaptureSession): CaptureInfo[] {
    return [...this.takes.values()]
      .filter((entry) => entry.session === session)
      .map((entry) => entry.take.info);
  }

  get(session: CaptureSession, id: string): Take {
    const entry = this.takes.get(id);

    if (entry?.session !== session) {
      throw new Error("Unknown or expired capture. List this session's takes.");
    }

    return entry.take;
  }

  delete(session: CaptureSession, id: string): void {
    this.get(session, id);
    this.takes.delete(id);
  }

  prune(now = Date.now()): void {
    const held = new Set<CaptureSession>();

    for (const [id, entry] of this.takes) {
      if (entry.expires <= now && !entry.take.info.pinned) {
        this.takes.delete(id);
      } else {
        held.add(entry.session);
      }
    }

    for (const [key, session] of this.sessions) {
      if (session.expires > now) {
        continue;
      }

      delete session.selection;

      if (!held.has(session)) {
        this.sessions.delete(key);
      }
    }
  }

  save(session: CaptureSession, batch: Take[], keep = new Set<string>()): void {
    let bytes = batch.reduce((sum, take) => sum + take.wav.byteLength, 0);
    const candidates: Take[] = [];

    for (const { take } of this.takes.values()) {
      bytes += take.wav.byteLength;

      if (!take.info.pinned && !keep.has(take.info.captureId)) {
        candidates.push(take);
      }
    }

    const remove: string[] = [];

    for (const take of candidates) {
      if (bytes <= this.limit) {
        break;
      }

      remove.push(take.info.captureId);
      bytes -= take.wav.byteLength;
    }

    if (bytes > this.limit) {
      throw new Error(
        "Not enough capture space. Delete or unpin takes, or shorten the passage.",
      );
    }

    for (const id of remove) {
      this.takes.delete(id);
    }

    for (const take of batch) {
      this.takes.set(take.info.captureId, {
        session,
        take,
        expires: Date.now() + TAKE_TTL_MS,
      });
    }
  }
}
