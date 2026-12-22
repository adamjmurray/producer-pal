// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { useCallback, useEffect, useRef, useState } from "preact/hooks";
import { errorMessage } from "#src/shared/error-message";
import {
  type ContextPlan,
  planContextSize,
} from "#webui/chat/sdk/provider/local-model/context-size/plan-context-size";
import { type LocalProvider } from "#webui/chat/sdk/provider/local-model/local-model-catalog";
import { notifyLocalModelsChanged } from "#webui/hooks/settings/helpers/use-local-models";

/** Where applying a context size is. */
export type ContextSizePhase =
  | { step: "idle" }
  /** Reading the server to see what it takes */
  | { step: "checking" }
  /** Waiting for the user to agree to a reload */
  | {
      step: "confirm";
      text: string;
      tokens: number;
      action: Extract<ContextPlan, { kind: "action" }>;
    }
  | { step: "working"; text: string }
  | { step: "done"; text: string }
  | { step: "error"; text: string };

export interface ContextSizeApply {
  phase: ContextSizePhase;
  /** Apply what was typed; empty clears the size. */
  apply: (typed: string) => void;
  /** Agree to the reload being asked about. */
  confirm: () => void;
  /** Decline the reload being asked about. */
  cancel: () => void;
}

/**
 * Apply a context size to a local model: read what the server needs, ask
 * before reloading a model that's loaded at another size, then run it with
 * progress. Records the size once it landed. Starts over when the provider,
 * URL or model changes.
 *
 * @param provider - Local provider
 * @param baseUrl - The provider's URL setting
 * @param model - The model setting
 * @param record - Stores or clears (undefined) the applied size for the model
 * @returns The phase and its controls
 */
export function useContextSize(
  provider: LocalProvider,
  baseUrl: string | undefined,
  model: string,
  record: (model: string, tokens: number | undefined) => void,
): ContextSizeApply {
  const [phase, setPhase] = useState<ContextSizePhase>({ step: "idle" });
  // Which attempt is current: a result from before a change is dropped.
  const attemptRef = useRef(0);

  useEffect(() => {
    attemptRef.current += 1;
    setPhase({ step: "idle" });
  }, [provider, baseUrl, model]);

  const run = useCallback(
    async (
      tokens: number,
      action: Extract<ContextPlan, { kind: "action" }>,
      mine: number,
    ) => {
      setPhase({ step: "working", text: action.start });

      try {
        const text = await action.run((step) => {
          if (attemptRef.current === mine) {
            setPhase({ step: "working", text: step });
          }
        });

        notifyLocalModelsChanged();

        if (attemptRef.current === mine) {
          record(model, tokens);
          setPhase({ step: "done", text });
        }
      } catch (error) {
        // The server may have changed even though this failed.
        notifyLocalModelsChanged();

        if (attemptRef.current === mine) {
          setPhase({ step: "error", text: errorMessage(error) });
        }
      }
    },
    [model, record],
  );

  const apply = useCallback(
    (typed: string) => {
      const mine = ++attemptRef.current;
      const text = typed.trim();

      if (text === "") {
        record(model, undefined);
        setPhase({ step: "done", text: "Using the server's own size." });

        return;
      }

      if (!/^\d+$/.test(text) || !Number.isSafeInteger(Number(text))) {
        setPhase({
          step: "error",
          text: "Enter a whole number of tokens, e.g. 65536.",
        });

        return;
      }

      const tokens = Number(text);

      if (tokens < 1) {
        setPhase({ step: "error", text: "The size must be at least 1." });

        return;
      }

      setPhase({ step: "checking" });
      void planContextSize(provider, baseUrl, model, tokens).then(
        (plan) => {
          if (attemptRef.current !== mine) {
            return;
          }

          if (plan.kind === "nothing") {
            record(model, tokens);
            setPhase({ step: "done", text: plan.message });
          } else if (plan.confirm != null) {
            setPhase({
              step: "confirm",
              text: plan.confirm,
              tokens,
              action: plan,
            });
          } else {
            void run(tokens, plan, mine);
          }
        },
        (error: unknown) => {
          if (attemptRef.current === mine) {
            setPhase({ step: "error", text: errorMessage(error) });
          }
        },
      );
    },
    [provider, baseUrl, model, record, run],
  );

  const confirm = useCallback(() => {
    if (phase.step === "confirm") {
      void run(phase.tokens, phase.action, attemptRef.current);
    }
  }, [phase, run]);

  const cancel = useCallback(() => {
    attemptRef.current += 1;
    setPhase({ step: "idle" });
  }, []);

  return { phase, apply, confirm, cancel };
}
