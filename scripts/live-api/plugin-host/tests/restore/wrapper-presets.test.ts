// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  handlePluginHostResponse,
  requestPluginHost,
} from "#src/live-api-adapter/protocols/plugin-host-v8-protocol.ts";
import {
  blobState,
  blobStoredForm,
  loadWrapper,
} from "../wrapper-test-helpers.ts";

const loaded = "C74_VST3:/Synth 123";
const original = "3.ABCD";
const edited = "3.EF+.";
const program = { expectedLoaded: loaded, index: 3, expectedName: "Bass" };
const preset = { expectedLoaded: loaded, expectedEpoch: 0, blob: edited };

beforeEach(() => {
  vi.stubGlobal(
    "Task",
    class {
      schedule(): void {}
    },
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.mocked(globalThis.messnamed).mockReset();
});

// Route the V8 protocol through the wrapper script, including its Max Dicts.
function host() {
  let now = 10_000;
  const names: Array<string | null> = ["Lead", null, "Bass"];
  const messages: unknown[] = [];
  const replies: string[] = [];
  const rig = loadWrapper(
    loaded,
    (_outlet, message) => {
      messages.push(message);

      if (message === "pgmnames") {
        const emit = rig.run("pgmname") as (...names: unknown[]) => void;

        emit(names[0]);
        emit(...names.slice(1));
      }

      if (typeof message === "number") {
        rig.mirror.state = blobState(edited);
      }
    },
    undefined,
    {
      Date: { now: () => now },
      messnamed: (
        _bus: string,
        _op: string,
        id: string,
        ...parts: string[]
      ) => {
        const json = parts.join("");

        replies.push(json);
        handlePluginHostResponse(id, json);
      },
    },
  );

  rig.run("makeRestorer()");
  rig.mirror.state = blobState(original);
  const request = rig.run("request") as (id: unknown, payload: unknown) => void;

  vi.mocked(globalThis.messnamed).mockImplementation(
    (_bus, _op, id, payload) => {
      request(id, payload);
    },
  );
  vi.stubGlobal("Dict", rig.run("Dict"));
  const released = vi.spyOn(Dict.prototype, "freepeer");

  const settle = () => {
    // The zero-delay task replaces the transient pattr before the first poll.
    rig.run("makeRestorer()");
    const tick = rig.tasks.at(-1)?.fn;

    now += 250;
    tick?.();
    now += 1250;
    tick?.();
    now += 250;
    tick?.();
  };

  return { rig, names, messages, replies, released, settle };
}

describe("hosted presets", () => {
  it("lists the entire current bank without shifting gaps or saving", async () => {
    const { names, rig } = host();

    for (let i = 4; i <= 512; i++) {
      names.push(`Program ${i}`);
    }

    const result = await requestPluginHost("1", "programs");

    expect(result).toStrictEqual({
      success: true,
      loaded,
      programs: names.map((name) => name ?? ""),
    });
    expect(rig.writes).toStrictEqual([]);
  });

  it("rechecks the bank and sends a 1-based program number, then persists", async () => {
    const { messages, rig, settle } = host();
    const pending = requestPluginHost("1", "program", program);

    expect(messages).toStrictEqual(["pgmnames", 3]);
    expect(rig.writes).toStrictEqual([]);
    settle();
    await expect(pending).resolves.toStrictEqual({ success: true });
    expect(rig.writes).toStrictEqual([blobStoredForm(edited)]);
  });

  it("reports an unchanged program without saving it as a new edit", async () => {
    const { rig, settle } = host();
    const pending = requestPluginHost("1", "program", program);

    rig.mirror.state = blobState(original);
    settle();
    await expect(pending).resolves.toMatchObject({
      success: false,
      error: expect.stringContaining("unchanged"),
    });
    expect(rig.writes).toStrictEqual([]);
  });

  it("reports an unreadable state after sending the program", async () => {
    const { rig, settle } = host();
    const pending = requestPluginHost("1", "program", program);

    rig.mirror.state = "{}";
    settle();
    await expect(pending).resolves.toMatchObject({
      success: false,
      changed: true,
    });
    expect(rig.writes).toStrictEqual([]);
  });

  it("refuses a program before sending it if the initial state is unreadable", async () => {
    const { rig, messages } = host();

    rig.mirror.state = "{}";
    await expect(
      requestPluginHost("1", "program", program),
    ).resolves.toMatchObject({ success: false });
    expect(messages).toStrictEqual(["pgmnames"]);
  });

  it("rejects a reload of the same plug-in during preset preparation", async () => {
    const { rig, settle } = host();
    const read = await requestPluginHost("1", "preset_snapshot");

    rig.run("replaceCount++");
    const pending = requestPluginHost("1", "preset_restore", {
      ...preset,
      expectedEpoch: read.epoch,
    });

    settle();
    await expect(pending).resolves.toMatchObject({ success: false });
    expect(rig.restored).toStrictEqual([]);
    expect(rig.writes).toStrictEqual([]);
  });

  it("rejects a different name at the same index after a bank change", async () => {
    const { messages, names, rig } = host();

    await requestPluginHost("1", "programs");
    names[2] = "Piano";
    const result = await requestPluginHost("1", "program", program);

    expect(result.success).toBe(false);
    expect(messages).toStrictEqual(["pgmnames", "pgmnames"]);
    expect(rig.writes).toStrictEqual([]);
  });

  it.each([0, -1, 4, 1.5, "3", 2])(
    "refuses an invalid or unnamed slot %s",
    async (index) => {
      const { messages } = host();
      const result = await requestPluginHost("1", "program", {
        ...program,
        index,
        expectedName: index === 2 ? "" : "Bass",
      });

      expect(result.success).toBe(false);
      expect(messages).toStrictEqual(["pgmnames"]);
    },
  );

  it("never transfers a stale preset to a different plug-in", async () => {
    const { rig, messages } = host();

    rig.plug.current = "C74_AU:/Synth 123";
    const selected = await requestPluginHost("1", "program", program);
    const applied = await requestPluginHost("1", "preset_restore", preset);

    expect(selected.success).toBe(false);
    expect(applied.success).toBe(false);
    expect(messages).toStrictEqual([]);
    expect(rig.restored).toStrictEqual([]);
    expect(rig.writes).toStrictEqual([]);
  });

  it("rejects an empty host and a pending Set restore", async () => {
    const { rig } = host();

    rig.run("restoreCheck = { ran: false }");
    await expect(
      requestPluginHost("1", "program", program),
    ).resolves.toMatchObject({ success: false });
    rig.plug.current = null;
    await expect(
      requestPluginHost("1", "preset_snapshot"),
    ).resolves.toMatchObject({ success: false });
    expect(rig.writes).toStrictEqual([]);
  });

  it("moves multi-MB state both ways, retaining the latest metadata", async () => {
    const { rig, messages, released, replies, settle } = host();
    const blob = "3145728." + "A.+B".repeat(1_048_576);

    rig.mirror.state = blobState(blob);
    const read = await requestPluginHost("1", "preset_snapshot");

    expect(read).toStrictEqual({ success: true, loaded, epoch: 0, blob });
    expect(rig.writes).toStrictEqual([]);
    expect(released).toHaveBeenCalledTimes(2);

    const fresh = {
      origin: "fresh",
      snapshot: { pluginname: "Synth", blob: original },
    };
    const applied = { ...fresh, snapshot: { ...fresh.snapshot, blob } };

    rig.mirror.state = JSON.stringify(fresh);
    const pending = requestPluginHost("1", "preset_restore", {
      expectedLoaded: read.loaded,
      expectedEpoch: read.epoch,
      blob: read.blob,
    });

    expect(rig.restored).toStrictEqual([JSON.stringify(applied)]);
    expect(messages).toStrictEqual([]);
    settle();
    await expect(pending).resolves.toStrictEqual({ success: true });
    expect(rig.run("storedState()")).toBe(JSON.stringify(applied));
    expect(released).toHaveBeenCalledTimes(4);
    expect(
      JSON.stringify(vi.mocked(globalThis.messnamed).mock.calls).length,
    ).toBeLessThan(512);
    expect(replies.join("").length).toBeLessThan(512);
    expect(rig.posts).toStrictEqual([]);
  });

  it.each(["broken", "{}", '{"snapshot":{"blob":null}}'])(
    "refuses unreadable state %s",
    async (state) => {
      const { rig } = host();

      rig.mirror.state = state;
      const result = await requestPluginHost("1", "preset_snapshot");

      expect(result.success).toBe(false);
      expect(rig.writes).toStrictEqual([]);
    },
  );

  it.each(["2.ABCD", "3.A!CD", "xyz", "0."])(
    "rejects a bad state %s before restore",
    async (blob) => {
      const { rig, released } = host();
      const result = await requestPluginHost("1", "preset_restore", {
        ...preset,
        blob,
      });

      expect(result.success).toBe(false);
      expect(rig.restored).toStrictEqual([]);
      expect(rig.writes).toStrictEqual([]);
      expect(released).toHaveBeenCalledTimes(2);
    },
  );

  it("retries a dropped first restore, then waits and saves once", async () => {
    const { rig, settle, replies } = host();

    rig.restores.take = false;
    const pending = requestPluginHost("1", "preset_restore", preset);

    rig.restores.take = true;
    settle();
    expect(rig.restored).toStrictEqual([blobState(edited), blobState(edited)]);
    expect(replies).toStrictEqual([]);
    expect(rig.writes).toStrictEqual([]);
    settle();
    await expect(pending).resolves.toStrictEqual({ success: true });
    expect(rig.writes).toStrictEqual([blobStoredForm(edited)]);
    expect(rig.run("[busy, holding].join()")).toBe("0,0");
  });

  it.each(["writeSeq++", "replaceCount++", "loadedPlugin = () => 'another'"])(
    "never retries over an interruption (%s)",
    async (change) => {
      const { rig, settle } = host();

      rig.restores.take = false;
      const pending = requestPluginHost("1", "preset_restore", preset);

      rig.run(change);
      settle();
      await expect(pending).resolves.toMatchObject({
        success: false,
        changed: true,
      });
      expect(rig.restored).toHaveLength(1);
      expect(rig.writes).toStrictEqual([]);
    },
  );

  it.each(["slotWriteAt++", "edited = true"])(
    "avoids retrying over a local change (%s)",
    async (change) => {
      const { rig, settle } = host();

      rig.restores.take = false;
      const pending = requestPluginHost("1", "preset_restore", preset);

      rig.run(change);
      settle();
      await expect(pending).resolves.toMatchObject({ success: false });
      expect(rig.restored).toHaveLength(1);
      expect(rig.writes).toStrictEqual([]);
    },
  );

  it("releases the wrapper without saving if the retry throws", async () => {
    const { rig, settle } = host();

    rig.restores.take = false;
    const pending = requestPluginHost("1", "preset_restore", preset);

    rig.run("restoreInto = () => { throw Error('unavailable'); }");
    settle();
    await expect(pending).resolves.toMatchObject({
      success: false,
      changed: true,
    });
    expect(rig.writes).toStrictEqual([]);
    expect(rig.run("[busy, holding].join()")).toBe("0,0");
  });

  it("does not retry if the same blob now has different metadata", async () => {
    const { rig, settle } = host();

    rig.restores.take = false;
    const pending = requestPluginHost("1", "preset_restore", preset);

    rig.mirror.state = JSON.stringify({
      origin: "different",
      snapshot: { blob: original },
    });
    settle();
    await expect(pending).resolves.toMatchObject({ success: false });
    expect(rig.restored).toHaveLength(1);
  });

  it("reports a plug-in that ignored a different preset", async () => {
    const { rig, settle } = host();

    rig.restores.take = false;
    const pending = requestPluginHost("1", "preset_restore", preset);

    settle();
    expect(rig.restored).toHaveLength(2);
    settle();
    await expect(pending).resolves.toStrictEqual({
      success: false,
      error: "the plug-in kept its previous state",
    });
    expect(rig.restored).toHaveLength(2);
    expect(rig.writes).toStrictEqual([]);
  });

  it("reports an interrupted recall without saving the replacement", async () => {
    const { rig, settle } = host();
    const pending = requestPluginHost("1", "program", program);

    rig.plug.current = "another";
    settle();
    await expect(pending).resolves.toMatchObject({
      success: false,
      changed: true,
    });
    expect(rig.writes).toStrictEqual([]);
  });

  it("does not save an unreadable state returned by the plug-in", async () => {
    const { rig, settle } = host();
    const pending = requestPluginHost("1", "preset_restore", preset);

    rig.mirror.state = "{}";
    settle();
    await expect(pending).resolves.toMatchObject({
      success: false,
      changed: true,
    });
    expect(rig.writes).toStrictEqual([]);
  });

  it("does not mistake reapplying the current preset for an ignored restore", async () => {
    const { settle } = host();
    const pending = requestPluginHost("1", "preset_restore", {
      ...preset,
      blob: original,
    });

    settle();
    await expect(pending).resolves.toStrictEqual({ success: true });
  });

  it("reports a failed save separately from a successful restore", async () => {
    const { rig, settle } = host();

    rig.failWrites.on = true;
    const pending = requestPluginHost("1", "preset_restore", preset);

    settle();
    await expect(pending).resolves.toStrictEqual({
      success: true,
      stateError: "could not save the plug-in state: boom",
    });
    expect(rig.mirror.state).toBe(blobState(edited));
  });
});
