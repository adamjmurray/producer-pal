// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { expect } from "vitest";

/** A generated uuid: a fresh value every run, so only its shape is assertable. */
export const UUID = expect.stringMatching(
  /^[\da-f]{8}(-[\da-f]{4}){3}-[\da-f]{12}$/,
) as unknown as string;
