// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

/**
 * @vitest-environment happy-dom
 */
import { cleanup, fireEvent, render, screen } from "@testing-library/preact";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  type ContextPlan,
  planContextSize,
} from "#webui/chat/sdk/provider/local-model/context-size/plan-context-size";
import { ContextSizeControl } from "#webui/components/settings/helpers/ContextSizeControl";
import { useContextSizeInfo } from "#webui/hooks/settings/helpers/use-context-size-info";

vi.mock(
  import("#webui/chat/sdk/provider/local-model/context-size/plan-context-size"),
  () => ({ planContextSize: vi.fn() }),
);
vi.mock(import("#webui/hooks/settings/helpers/use-context-size-info"), () => ({
  useContextSizeInfo: vi.fn(),
}));
vi.mock(import("#webui/hooks/settings/helpers/use-local-models"), () => ({
  notifyLocalModelsChanged: vi.fn(),
  useLocalModels: vi.fn(),
}));

const setContextLength = vi.fn();

function renderControl(
  props: Partial<Parameters<typeof ContextSizeControl>[0]> = {},
) {
  return render(
    <ContextSizeControl
      provider="lmstudio"
      model="qwen3"
      baseUrl="http://localhost:1234/v1"
      contextLengths={undefined}
      setContextLength={setContextLength}
      {...props}
    />,
  );
}

const input = (): HTMLInputElement =>
  screen.getByLabelText("Context size (tokens)");

/** Let the plan and run promises settle. */
const settle = (): Promise<void> => new Promise((r) => setTimeout(r, 0));

describe("ContextSizeControl", () => {
  beforeEach(() => {
    vi.mocked(planContextSize).mockReset();
    vi.mocked(useContextSizeInfo).mockReturnValue({});
    setContextLength.mockClear();
  });

  afterEach(cleanup);

  it("shows the model's maximum and loaded size", () => {
    vi.mocked(useContextSizeInfo).mockReturnValue({
      max: 131072,
      loadedAt: 65536,
    });
    renderControl();

    expect(screen.getByText("Max 131,072. Loaded at 65,536.")).toBeDefined();
  });

  it("says empty means the server's own size when nothing is known", () => {
    renderControl();

    expect(screen.getByText("Empty uses the server's own size.")).toBeDefined();
  });

  it("starts with the size applied to the model", () => {
    renderControl({ contextLengths: { qwen3: 32768 } });

    expect(input().value).toBe("32768");
  });

  it("applies a size with the button and shows the result", async () => {
    vi.mocked(planContextSize).mockResolvedValue({
      kind: "action",
      start: "Loading...",
      run: async () => "qwen3 is loaded at 65536 tokens.",
    });
    renderControl();

    fireEvent.input(input(), { target: { value: "65536" } });
    fireEvent.click(screen.getByTestId("context-size-apply"));
    await settle();

    expect(planContextSize).toHaveBeenCalledWith(
      "lmstudio",
      "http://localhost:1234/v1",
      "qwen3",
      65536,
    );
    expect(screen.getByTestId("context-size-done").textContent).toBe(
      "qwen3 is loaded at 65536 tokens.",
    );
    expect(setContextLength).toHaveBeenCalledWith("qwen3", 65536);
  });

  it("applies when the form is submitted, as Enter in the box does", async () => {
    vi.mocked(planContextSize).mockResolvedValue({
      kind: "nothing",
      message: "Already.",
    });
    renderControl();

    fireEvent.input(input(), { target: { value: "4096" } });
    expect(planContextSize).not.toHaveBeenCalled();

    fireEvent.submit(input().form as HTMLFormElement);
    await settle();

    expect(planContextSize).toHaveBeenCalledTimes(1);
  });

  it("asks before reloading, and reloads only on Reload", async () => {
    const run = vi.fn(async () => "Reloaded.");

    vi.mocked(planContextSize).mockResolvedValue({
      kind: "action",
      confirm:
        "This reloads qwen3 at 65536 tokens. Anything else using it is affected.",
      start: "Reloading...",
      run,
    } satisfies ContextPlan);
    renderControl();

    fireEvent.input(input(), { target: { value: "65536" } });
    fireEvent.click(screen.getByTestId("context-size-apply"));
    await settle();

    expect(screen.getByTestId("context-size-confirm").textContent).toContain(
      "This reloads qwen3 at 65536 tokens. Anything else using it is affected.",
    );
    expect(run).not.toHaveBeenCalled();
    expect(input().disabled).toBe(true);

    fireEvent.click(screen.getByTestId("context-size-confirm-yes"));
    await settle();

    expect(run).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId("context-size-done").textContent).toBe(
      "Reloaded.",
    );
    expect(input().disabled).toBe(false);
  });

  it("leaves the model alone when the reload is declined", async () => {
    const run = vi.fn(async () => "x");

    vi.mocked(planContextSize).mockResolvedValue({
      kind: "action",
      confirm: "Reload?",
      start: "...",
      run,
    });
    renderControl();

    fireEvent.input(input(), { target: { value: "65536" } });
    fireEvent.click(screen.getByTestId("context-size-apply"));
    await settle();
    fireEvent.click(screen.getByTestId("context-size-confirm-no"));

    expect(run).not.toHaveBeenCalled();
    expect(screen.queryByTestId("context-size-confirm")).toBeNull();
  });

  it("shows progress while it works, with the form disabled", async () => {
    vi.mocked(planContextSize).mockResolvedValue({
      kind: "action",
      start: "Loading qwen3 at 65536 tokens...",
      run: () => new Promise(() => {}),
    });
    renderControl();

    fireEvent.input(input(), { target: { value: "65536" } });
    fireEvent.click(screen.getByTestId("context-size-apply"));
    await settle();

    expect(screen.getByTestId("context-size-working").textContent).toBe(
      "Loading qwen3 at 65536 tokens...",
    );
    expect(input().disabled).toBe(true);
    expect(
      (screen.getByTestId("context-size-apply") as HTMLButtonElement).disabled,
    ).toBe(true);
  });

  it("shows checking while it reads the server", () => {
    vi.mocked(planContextSize).mockReturnValue(new Promise(() => {}));
    renderControl();

    fireEvent.input(input(), { target: { value: "65536" } });
    fireEvent.click(screen.getByTestId("context-size-apply"));

    expect(screen.getByTestId("context-size-checking").textContent).toBe(
      "Checking the server...",
    );
  });

  it("shows a refusal as an alert", async () => {
    vi.mocked(planContextSize).mockRejectedValue(
      new Error(`999999 tokens is more than "qwen3" supports (131072).`),
    );
    renderControl();

    fireEvent.input(input(), { target: { value: "999999" } });
    fireEvent.click(screen.getByTestId("context-size-apply"));
    await settle();

    const alert = screen.getByRole("alert");

    expect(alert.textContent).toBe(
      `999999 tokens is more than "qwen3" supports (131072).`,
    );
    expect(setContextLength).not.toHaveBeenCalled();
  });

  it("passes no URL when the setting is empty", async () => {
    vi.mocked(planContextSize).mockResolvedValue({
      kind: "nothing",
      message: "Done.",
    });
    renderControl({ baseUrl: null });

    fireEvent.input(input(), { target: { value: "4096" } });
    fireEvent.click(screen.getByTestId("context-size-apply"));
    await settle();

    expect(planContextSize).toHaveBeenCalledWith(
      "lmstudio",
      undefined,
      "qwen3",
      4096,
    );
  });

  it("applies for Ollama too", async () => {
    vi.mocked(planContextSize).mockResolvedValue({
      kind: "nothing",
      message: "Done.",
    });
    renderControl({ provider: "ollama", model: "qwen3:30b" });

    fireEvent.input(input(), { target: { value: "8192" } });
    fireEvent.click(screen.getByTestId("context-size-apply"));
    await settle();

    expect(planContextSize).toHaveBeenCalledWith(
      "ollama",
      "http://localhost:1234/v1",
      "qwen3:30b",
      8192,
    );
  });

  it("starts over for another model, with its own size", () => {
    const { rerender } = renderControl({
      contextLengths: { a: 8192 },
      model: "a",
    });

    expect(input().value).toBe("8192");

    rerender(
      <ContextSizeControl
        provider="lmstudio"
        model="b"
        baseUrl="http://localhost:1234/v1"
        contextLengths={{ a: 8192 }}
        setContextLength={setContextLength}
      />,
    );

    expect(input().value).toBe("");
  });

  it.each([
    ["a cloud provider", { provider: "gemini" as const }],
    ["no setter", { setContextLength: undefined }],
    ["no model", { model: "" }],
  ])("shows nothing for %s", (_label, props) => {
    renderControl(props);

    expect(screen.queryByTestId("context-size")).toBeNull();
  });
});
