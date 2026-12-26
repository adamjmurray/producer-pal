// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { request } from "node:http";
import Max from "max-api";
import { describe, expect, it } from "vitest";
import { LIVE_API_HEADER, SAMPLE_AUDIO_HEADER } from "#src/shared/config.ts";
import { setupExpressAppServer } from "../../express-app-test-helpers.ts";
import {
  connectSkillsBlock,
  connectWithHeaders,
} from "./mcp-header-test-helpers.ts";

const appState = setupExpressAppServer();

/**
 * @param headers - Request headers to send
 * @returns ppal-read-clip's listed schema, as JSON
 */
async function readClipSchema(
  headers: Record<string, string> = {},
): Promise<string> {
  const { client, transport } = await connectWithHeaders(
    appState.serverUrl,
    headers,
  );

  try {
    const { tools } = await client.listTools();
    const tool = tools.find(({ name }) => name === "ppal-read-clip");

    return JSON.stringify(tool!.inputSchema);
  } finally {
    await transport.close();
  }
}

/**
 * @param sampleAudioEnabled - The value to POST
 * @returns The response to POST /config
 */
async function postSetting(sampleAudioEnabled: unknown): Promise<Response> {
  return await fetch(appState.serverUrl.replace(/\/mcp$/, "/config"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ sampleAudioEnabled }),
  });
}

/**
 * POST with headers fetch won't send, such as Host.
 * @param url - Where to POST
 * @param body - JSON body
 * @param headers - Extra request headers
 * @returns The response body
 */
function postWith(
  url: string,
  body: object,
  headers: Record<string, string>,
): Promise<string> {
  return new Promise((resolve, reject) => {
    const req = request(
      url,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json, text/event-stream",
          ...headers,
        },
      },
      (res) => {
        let text = "";

        res.on("data", (chunk) => (text += String(chunk)));
        res.on("end", () => resolve(text));
      },
    );

    req.on("error", reject);
    req.end(JSON.stringify(body));
  });
}

// Remote clients may turn on both, on purpose: reaching the server takes Remote
// Control or a tunnel. If one gets a gate, so should the other.
describe("sample audio and the Direct Live API from another device", () => {
  const LIST_TOOLS = { jsonrpc: "2.0", id: 1, method: "tools/list" };

  describe.each([
    [
      "a tunnel",
      { Host: "x.trycloudflare.com", "X-Forwarded-For": "203.0.113.7" },
    ],
    ["the LAN", { Host: "192.168.1.20:3350" }],
  ])("through %s", (_from, remote) => {
    it.each([
      ["sampleAudioEnabled", SAMPLE_AUDIO_HEADER, '"sample-audio"'],
      ["liveApiEnabled", LIVE_API_HEADER, '"ppal-live-api"'],
    ])("%s can be turned on", async (setting, header, offered) => {
      const list = (headers = {}): Promise<string> =>
        postWith(appState.serverUrl, LIST_TOOLS, { ...remote, ...headers });
      const save = (value: boolean): Promise<string> =>
        postWith(appState.configUrl, { [setting]: value }, remote);

      expect(await list()).not.toContain(offered);
      expect(await list({ [header]: "true" })).toContain(offered);

      expect(await save(true)).toContain(`"${setting}":true`);
      expect(await list()).toContain(offered);
      expect(await save(false)).toContain(`"${setting}":false`);
    });
  });
});

describe("sample audio setting on POST /mcp", () => {
  it("is off by default, and on for the one request that asks", async () => {
    expect(await readClipSchema()).not.toContain("sample-audio");
    expect(await readClipSchema({ [SAMPLE_AUDIO_HEADER]: "true" })).toContain(
      "sample-audio",
    );
    expect(await readClipSchema()).not.toContain("sample-audio");
  });

  it("follows POST /config, which a header can turn off", async () => {
    const response = await postSetting(true);

    expect(await response.json()).toStrictEqual(
      expect.objectContaining({ sampleAudioEnabled: true }),
    );
    // The device's toggle shows the change.
    expect(Max.outlet).toHaveBeenCalledWith("config", "sampleAudioEnabled", 1);
    expect(await readClipSchema()).toContain("sample-audio");
    expect(
      await readClipSchema({ [SAMPLE_AUDIO_HEADER]: "false" }),
    ).not.toContain("sample-audio");

    await postSetting(false);
    expect(await readClipSchema()).not.toContain("sample-audio");
  });

  it("refuses a value that isn't a boolean", async () => {
    const response = await postSetting("true");

    expect(response.status).toBe(400);
    expect(await response.json()).toStrictEqual(
      expect.objectContaining({
        fields: { sampleAudioEnabled: "must be a boolean" },
      }),
    );
  });
});

describe("sample audio in the skills", () => {
  const SECTION = "### Hearing a Clip (sample-audio)";
  const ON = { [SAMPLE_AUDIO_HEADER]: "true" };
  const skills = (headers = {}): Promise<string> =>
    connectSkillsBlock(appState.serverUrl, headers);

  it("teaches listening to the request that turned it on", async () => {
    expect(await skills(ON)).toContain(SECTION);
    expect(await skills()).not.toContain(SECTION);
  });

  it("follows the saved setting, as does the preview", async () => {
    const preview = async (): Promise<string> => {
      const response = await fetch(`${appState.baseUrl}/skills-preview`);

      return await response.text();
    };

    expect(await preview()).not.toContain(SECTION);
    await postSetting(true);
    expect(await skills()).toContain(SECTION);
    expect(await preview()).toContain(SECTION);
    await postSetting(false);
  });

  it("never reaches REST, which can't send audio", async () => {
    const response = await fetch(`${appState.baseUrl}/api/tools/ppal-connect`, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...ON },
      body: "{}",
    });
    const text = await response.text();

    expect(text).toContain("# Producer Pal Skills");
    expect(text).not.toContain(SECTION);
  });
});
