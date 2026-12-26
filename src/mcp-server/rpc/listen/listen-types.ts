// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import {
  type McpResponse,
  type RequestOverrides,
} from "../../max-api-adapter.ts";

export interface Source {
  path?: string;
  id?: string;
  tap?: "post-fx" | "post-mixer" | "pre-fx" | "main";
}

export interface Passage {
  start: string;
  length: string;
  preroll?: string;
  tail?: string;
}

export interface Delivery {
  quality?: "standard" | "high" | "original";
  output?: "audio" | "metadata";
}

export interface Selection extends Source, Passage, Delivery {
  calibration?: { setId: string; sampleRate: number; offsetFrames: number };
  expectedIds?: string[];
}

export interface Side extends Source {
  captureId?: string;
}

export interface ListenArgs extends Partial<Selection>, Side {
  action?:
    | "listen"
    | "compare"
    | "list"
    | "pin"
    | "delete"
    | "retrieve"
    | "status"
    | "end-session";
  ids?: string;
  paths?: string;
  sessionId?: string;
  label?: string;
  pin?: boolean;
  restore?: boolean;
  a?: Side;
  b?: Side;
}

export interface CaptureSession {
  sessionId: string;
  owner: string;
  setId?: string;
  selection?: Selection;
  expires: number;
}

export interface CaptureInfo extends Passage {
  captureId: string;
  setId: string;
  path: string;
  id: string;
  trackName: string;
  tap: string;
  routingChanged: boolean;
  frames: number;
  sampleRate: number;
  tempo: number;
  startBeat: number;
  clockStartFrame: number;
  startFrame: number;
  offsetFrames: number;
  timingVerified: false;
  label?: string;
  pinned: boolean;
}

export interface Take {
  info: CaptureInfo;
  wav: Buffer;
}

export type CallDevice = (
  tool: string,
  args: object,
  overrides?: RequestOverrides,
) => Promise<McpResponse>;
