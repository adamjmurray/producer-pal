// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

import { request } from "node:http";
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
  type MockInstance,
} from "vitest";
import { createExpressApp } from "../../../create-express-app.ts";
import { readResponse } from "../../express-app-test-helpers.ts";
import {
  useFakeModelServer,
  useListeningApp,
  useRelayApp,
} from "./model-server-forwarding-test-helpers.ts";

const FIVE_MINUTES_MS = 5 * 60 * 1000;

// A big model can take longer than any fixed wait to send its first byte, so
// chat never gives up on a server that is still working.
describe("chat first byte", () => {
  const fake = useFakeModelServer();
  let timers: MockInstance<typeof setTimeout>;

  beforeEach(() => {
    timers = vi.spyOn(globalThis, "setTimeout");
  });

  afterEach(() => {
    timers.mockRestore();
  });

  const answerTimers = (): unknown[] =>
    timers.mock.calls.filter((call) => call[1] === FIVE_MINUTES_MS);

  const get = (port: number, path: string, headers: object): Promise<number> =>
    new Promise((resolve, reject) => {
      request(
        {
          host: "127.0.0.1",
          port,
          path,
          agent: false,
          headers: { host: `localhost:${port}`, ...headers },
        },
        (res) => readResponse(res, (code) => resolve(code)),
      )
        .on("error", reject)
        .end();
    });

  describe("/local-model-proxy", () => {
    const appPort = useListeningApp(createExpressApp);

    it("arms no answer timer", async () => {
      const status = await get(appPort(), "/local-model-proxy", {
        "x-local-model-url": `http://127.0.0.1:${fake.port()}/v1/models`,
      });

      expect(status).toBe(200);
      expect(answerTimers()).toHaveLength(0);
    });
  });

  describe("/local-ai relay", () => {
    const appPort = useRelayApp(fake);

    it("arms no answer timer for a relayed chat call", async () => {
      const status = await get(
        appPort(),
        "/local-ai/ollama/v1/chat/completions",
        {},
      );

      expect(status).toBe(200);
      expect(fake.hits()[0]?.url).toBe("/v1/chat/completions");
      expect(answerTimers()).toHaveLength(0);
    });
  });
});
