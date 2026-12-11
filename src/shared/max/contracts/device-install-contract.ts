// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

/**
 * The V8 → Node route the device uses to say where its own .amxd file is.
 * Node can't see that, and the Live Set references the device by this path.
 */
export const DEVICE_REPORT_ROUTE = "device.report";

/** Args of {@link DEVICE_REPORT_ROUTE}. */
export interface DeviceReportArgs {
  /** The patcher's `filepath`, in Max's own form (`Macintosh HD:/Users/…`) */
  filepath: string;
}

/**
 * The V8 → Node route the device answers the `reportHostDevice` config key on,
 * with where it sits in the Live Set. Args are a {@link HostDevice}, or `{}`
 * when the device can't read itself.
 */
export const HOST_DEVICE_ROUTE = "device.host";

/** How long V8 waits for Node to acknowledge its answer. */
export const HOST_DEVICE_ACK_TIMEOUT_MS = 5000;

/** The running Producer Pal device, as Live sees it right now. */
export interface HostDevice {
  /** Its Live path, e.g. `live_set tracks 2 devices 0` */
  path: string;
  /** Its name in the Set, which the user may have changed */
  name: string;
}
