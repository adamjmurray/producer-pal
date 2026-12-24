// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

/**
 * @vitest-environment happy-dom
 */
import { fireEvent, render, screen } from "@testing-library/preact";
import { describe, expect, it, vi } from "vitest";
import { CompactButton } from "#webui/components/chat/controls/CompactButton";

describe("CompactButton", () => {
  it("calls onClick when clicked", () => {
    const onClick = vi.fn();

    render(<CompactButton onClick={onClick} />);
    fireEvent.click(
      screen.getByRole("button", {
        name: /compact the conversation up to here/i,
      }),
    );

    expect(onClick).toHaveBeenCalledOnce();
  });
});
