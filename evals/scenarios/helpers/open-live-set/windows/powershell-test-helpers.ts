// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

/**
 * Fakes for code that runs PowerShell through `execFile` with an
 * `-EncodedCommand` script. The test file must mock `node:child_process` with
 * `execFile: vi.fn()`.
 */

import { execFile } from "node:child_process";
import { vi } from "vitest";

/**
 * Makes the next PowerShell call print `stdout`, or fail with `stderr`.
 * @param stdout - What the script prints
 * @param stderr - Error text; a non-empty value fails the call
 */
export function powerShellReturns(stdout: string, stderr = ""): void {
  vi.mocked(execFile).mockImplementationOnce(((
    _file: string,
    _args: string[],
    _options: unknown,
    callback: (error: Error | null, stdout: string, stderr: string) => void,
  ) => {
    callback(stderr === "" ? null : new Error("exit 1"), stdout, stderr);
  }) as unknown as typeof execFile);
}

/** @returns The decoded script of the last PowerShell call */
export function lastPowerShellScript(): string {
  const args = vi.mocked(execFile).mock.lastCall?.[1] as string[];

  return Buffer.from(args.at(-1) ?? "", "base64").toString("utf16le");
}
