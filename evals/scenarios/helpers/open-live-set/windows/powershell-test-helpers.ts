// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

/**
 * Fakes for code that runs PowerShell through `execFile` with an
 * `-EncodedCommand` script. The test file must mock `node:child_process` with
 * `execFile: vi.fn()`.
 */

import { execFile } from "node:child_process";
import { vi } from "vitest";

/** What a script must start with for its output to be UTF-8 on Windows. */
export const UTF8_OUTPUT =
  "[Console]::OutputEncoding = New-Object System.Text.UTF8Encoding $false;";

/**
 * Makes the next PowerShell call print `stdout`, or fail with `stderr`. Like
 * the real one, it prints a legacy code page unless the script asks for UTF-8,
 * and Node decodes that as UTF-8.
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
    const encoding = lastPowerShellScript().startsWith(UTF8_OUTPUT)
      ? "utf8"
      : "latin1";
    const decoded = Buffer.from(stdout, encoding).toString("utf8");

    callback(stderr === "" ? null : new Error("exit 1"), decoded, stderr);
  }) as unknown as typeof execFile);
}

/** @returns The decoded script of the last PowerShell call */
export function lastPowerShellScript(): string {
  const args = vi.mocked(execFile).mock.lastCall?.[1] as string[];

  return Buffer.from(args.at(-1) ?? "", "base64").toString("utf16le");
}
