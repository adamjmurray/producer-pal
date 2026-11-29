// Producer Pal
// Copyright (C) 2026 Adam Murray
// AI assistance: Claude (Anthropic)
// SPDX-License-Identifier: MIT

// What the portal answers on its own while the device is down: the setup
// guidance (told apart by whether Live's remote script answers) and the
// ppal-manage actions that need only this machine.
//
// Run with: npm run e2e:portal

import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  callToolText,
  copyPortal,
  listToolNames,
  type PortalSession,
  startPortal,
  stopAfterEach,
} from "../portal-test-helpers";
import { createStubDevice } from "../stub-device";
import { createStubRemoteScript } from "../stub-remote-script";

const NO_MANAGE = ["--disable-tools", "ppal-manage"];

const track = stopAfterEach();
const scratch: string[] = [];

afterEach(() => {
  for (const dir of scratch.splice(0)) rmSync(dir, { recursive: true });
});

/** @returns A User Library folder that is gone after the test */
function scratchLibrary(): string {
  const dir = mkdtempSync(join(tmpdir(), "ppal-portal-e2e-"));

  scratch.push(dir);

  return dir;
}

/** What a portal with the device down is set up with. */
interface DownOptions {
  /** Whether the stub remote script answers */
  scriptRunning: boolean;
  /** CLI flags for the portal */
  args?: string[];
  /** The User Library the running remote script reports */
  library?: string;
  /** The portal's HOME, where it looks for a User Library of its own */
  home?: string;
  /** Whether the portal ships with the device file */
  bundled?: boolean;
}

/**
 * A portal whose device is down, with a remote script that answers or not.
 * @param options - See {@link DownOptions}
 * @returns The portal
 */
async function portalDown(options: DownOptions): Promise<PortalSession> {
  const device = track(await createStubDevice({ online: false }));
  const script = track(
    await createStubRemoteScript({
      online: options.scriptRunning,
      userLibrary: options.library,
    }),
  );
  const copy = track(copyPortal(options.bundled !== false));
  // The user's real Live preferences must not steer the library lookup.
  const home = options.home ?? scratchLibrary();
  const env = {
    ...script.env,
    HOME: home,
    USERPROFILE: home,
    // Windows finds Live's preferences and database here, not under HOME
    APPDATA: join(home, "AppData", "Roaming"),
    LOCALAPPDATA: join(home, "AppData", "Local"),
  };

  return track(await startPortal(device.origin, options.args, env, copy.file));
}

/**
 * @param scriptRunning - Whether the stub remote script answers
 * @param args - CLI flags for the portal
 * @returns The portal
 */
function portalWithDeviceDown(
  scriptRunning: boolean,
  args: string[] = [],
): Promise<PortalSession> {
  return portalDown({ scriptRunning, args });
}

describe("the offline guidance", () => {
  it("says to run Live with the device when the remote script isn't running", async () => {
    const portal = await portalWithDeviceDown(false);

    const { text, isError } = await callToolText(portal, "ppal-connect");

    expect(isError).toBe(true);
    expect(text).toContain("Cannot connect to Ableton Live.");
    expect(text).toContain('ppal-manage action "install-producer-pal"');
  });

  it("says the device is missing when the remote script is running", async () => {
    const portal = await portalWithDeviceDown(true);

    const { text, isError } = await callToolText(portal, "ppal-connect");

    expect(isError).toBe(true);
    expect(text).toContain("Producer Pal isn't in this Live Set.");
    expect(text).toContain(
      'Ask the user, then call ppal-manage action "add-producer-pal".',
    );
    expect(text).not.toContain("Cannot connect");
  });

  it("doesn't mention ppal-manage to a portal that withholds it", async () => {
    const portal = await portalWithDeviceDown(false, NO_MANAGE);

    expect(await listToolNames(portal)).not.toContain("ppal-manage");

    const { text } = await callToolText(portal, "ppal-connect");

    expect(text).toContain("Cannot connect to Ableton Live.");
    expect(text).not.toContain("ppal-manage");
  });

  it("gives ppal-manage the guidance when the portal doesn't offer it", async () => {
    const portal = await portalWithDeviceDown(false, NO_MANAGE);
    const library = scratchLibrary();

    const { text } = await installProducerPal(portal, library);

    expect(text).toContain("Cannot connect to Ableton Live.");
    expect(existsSync(join(library, "Remote Scripts"))).toBe(false);
  });
});

const DEVICE_DIR = ["Presets", "MIDI Effects", "Max MIDI Effect"];
const CAN_FIND_LIBRARY = process.platform !== "linux";

/**
 * @param home - A portal's HOME
 * @returns The User Library the portal finds there by default
 */
function defaultLibrary(home: string): string {
  const parent = process.platform === "darwin" ? "Music" : "Documents";
  const library = join(home, parent, "Ableton", "User Library");

  mkdirSync(library, { recursive: true });

  return library;
}

/**
 * @param library - A User Library
 * @param version - The version its remote script reports
 */
function installScript(library: string, version: string): void {
  const folder = join(library, "Remote Scripts", "Producer_Pal");

  mkdirSync(folder, { recursive: true });
  writeFileSync(join(folder, "__init__.py"), "");
  writeFileSync(join(folder, "version.py"), `VERSION = "${version}"\n`);
}

/**
 * @param library - A User Library
 * @param contents - What the installed device file holds
 */
function installDevice(library: string, contents: string): void {
  mkdirSync(join(library, ...DEVICE_DIR), { recursive: true });
  writeFileSync(join(library, ...DEVICE_DIR, "Producer_Pal.amxd"), contents);
}

/**
 * Call ppal-manage install-producer-pal.
 * @param portal - The portal
 * @param userLibrary - The User Library to install into, if given
 * @returns The result's text and error flag
 */
function installProducerPal(
  portal: PortalSession,
  userLibrary?: string,
): Promise<{ text: string; isError: boolean | undefined }> {
  return callToolText(portal, "ppal-manage", {
    action: "install-producer-pal",
    ...(userLibrary != null && { userLibrary }),
  });
}

describe("the offline guidance names what is installed", () => {
  it("asks for the User Library when none can be found", async () => {
    const portal = await portalDown({ scriptRunning: false });

    const { text } = await callToolText(portal, "ppal-connect");

    expect(text).toContain("Live's User Library wasn't found");
    expect(text).toContain("pass it as userLibrary");
  });

  it.skipIf(!CAN_FIND_LIBRARY)(
    "offers the remote script install when it isn't there",
    async () => {
      const home = scratchLibrary();
      const library = defaultLibrary(home);
      const portal = await portalDown({ scriptRunning: false, home });

      const { text } = await callToolText(portal, "ppal-connect");

      expect(text).toContain(
        `(it installs the remote script to ${join(library, "Remote Scripts", "Producer_Pal")} and the device)`,
      );
      // The install puts the device in place, so the add only adds it.
      expect(text).toContain(
        'After that, ppal-manage action "add-producer-pal" adds the device to a new MIDI track.',
      );
      expect(text).not.toContain("installs the Producer Pal device to");
    },
  );

  it.skipIf(!CAN_FIND_LIBRARY)(
    "says an installed remote script just isn't running",
    async () => {
      const home = scratchLibrary();

      installScript(defaultLibrary(home), "99.0.0");

      const portal = await portalDown({ scriptRunning: false, home });
      const { text } = await callToolText(portal, "ppal-connect");

      expect(text).toContain("remote script is installed (99.0.0,");
      expect(text).toContain("but not running");
    },
  );

  it.skipIf(!CAN_FIND_LIBRARY)(
    "offers an update for an old remote script",
    async () => {
      const home = scratchLibrary();

      installScript(defaultLibrary(home), "0.0.1");

      const portal = await portalDown({ scriptRunning: false, home });
      const { text } = await callToolText(portal, "ppal-connect");

      expect(text).toContain("is out of date (0.0.1; this is ");
      expect(text).toContain("to update it");
    },
  );

  it("says what adding the device will install", async () => {
    const library = scratchLibrary();
    const portal = await portalDown({ scriptRunning: true, library });

    const { text } = await callToolText(portal, "ppal-connect");

    expect(text).toContain(
      `It installs the Producer Pal device to ${join(library, ...DEVICE_DIR, "Producer_Pal.amxd")} and adds it to a new MIDI track.`,
    );
  });

  it("says when the device is already there", async () => {
    const library = scratchLibrary();

    installDevice(library, "stand-in device");

    const portal = await portalDown({ scriptRunning: true, library });
    const { text } = await callToolText(portal, "ppal-connect");

    expect(text).toContain("nothing needs installing");
  });

  it("says when a different device is used as is", async () => {
    const library = scratchLibrary();

    installDevice(library, "another device");

    const portal = await portalDown({ scriptRunning: true, library });
    const { text } = await callToolText(portal, "ppal-connect");

    expect(text).toContain(
      "Producer Pal device already in the User Library (unknown version) to a new MIDI track, as is.",
    );
  });

  it("sends the user to the install guide when no device shipped", async () => {
    const library = scratchLibrary();
    const portal = await portalDown({
      scriptRunning: true,
      library,
      bundled: false,
    });

    const { text } = await callToolText(portal, "ppal-connect");

    expect(text).toContain(
      "ppal-manage can't add the device from this install",
    );
    expect(text).not.toContain("add-producer-pal");
  });
});

describe("ppal-manage while the device is down", () => {
  it("installs the remote script and the device into the User Library it is given", async () => {
    const portal = await portalWithDeviceDown(false);
    const library = scratchLibrary();
    const folder = join(library, "Remote Scripts", "Producer_Pal");
    const device = join(library, ...DEVICE_DIR, "Producer_Pal.amxd");

    const { text, isError } = await installProducerPal(portal, library);

    expect(isError).toBeFalsy();
    expect(text).toContain(`remoteScript:{status:"installed"`);
    expect(text).toContain(`path:${JSON.stringify(folder)}`);
    expect(text).toContain(
      `device:{status:"installed",path:${JSON.stringify(device)}}`,
    );
    expect(text).toContain("nextSteps:");
    expect(text).toContain("restart Live");
    expect(text).toContain("Then call add-producer-pal");
    expect(text).toContain("drag Producer Pal onto a MIDI track in Live");
    expect(existsSync(join(folder, "__init__.py"))).toBe(true);
    expect(readFileSync(device, "utf8")).toBe("stand-in device");
  });

  it("installs into the User Library the running remote script reports, as add does", async () => {
    const library = scratchLibrary();
    const portal = await portalDown({ scriptRunning: true, library });

    const { text, isError } = await installProducerPal(portal);

    expect(isError).toBeFalsy();
    expect(text).toContain(
      `path:${JSON.stringify(join(library, "Remote Scripts", "Producer_Pal"))}`,
    );
    expect(existsSync(join(library, ...DEVICE_DIR, "Producer_Pal.amxd"))).toBe(
      true,
    );
  });

  it("still accepts the retired install-remote-script name", async () => {
    const portal = await portalWithDeviceDown(false);
    const library = scratchLibrary();

    const { text, isError } = await callToolText(portal, "ppal-manage", {
      action: "install-remote-script",
      userLibrary: library,
    });

    expect(isError).toBeFalsy();
    expect(text).toContain(`remoteScript:{status:"installed"`);
    expect(text).toContain(`device:{status:"installed"`);
    expect(existsSync(join(library, ...DEVICE_DIR, "Producer_Pal.amxd"))).toBe(
      true,
    );
  });

  it("leaves an installed device that is different as it is, saying so", async () => {
    const portal = await portalWithDeviceDown(false);
    const library = scratchLibrary();

    installDevice(library, "another device");

    const { text, isError } = await installProducerPal(portal, library);

    expect(isError).toBeFalsy();
    expect(text).toContain(`device:{status:"kept"`);
    expect(text).toContain("left the installed device (unknown version)");
    expect(
      readFileSync(join(library, ...DEVICE_DIR, "Producer_Pal.amxd"), "utf8"),
    ).toBe("another device");
  });

  it("reports the script as installed and the device as failed when none shipped", async () => {
    const portal = await portalDown({ scriptRunning: false, bundled: false });
    const library = scratchLibrary();

    const { text, isError } = await installProducerPal(portal, library);

    expect(isError).toBeFalsy();
    expect(text).toContain(`remoteScript:{status:"installed"`);
    expect(text).toContain(`device:{ok:false`);
    expect(text).toContain("no bundled device");
    expect(text).toContain(
      "Only the remote script was installed; the device was not (see device).",
    );
    expect(existsSync(join(library, "Remote Scripts", "Producer_Pal"))).toBe(
      true,
    );
    // The companion devices still go in (the MPE adapter shares the device's
    // folder); only the device is missing.
    expect(existsSync(join(library, ...DEVICE_DIR, "Producer_Pal.amxd"))).toBe(
      false,
    );
  });

  it("installs nothing and says so for a User Library that isn't a folder", async () => {
    const portal = await portalWithDeviceDown(false);

    const { text, isError } = await installProducerPal(
      portal,
      join(scratchLibrary(), "missing"),
    );

    expect(isError).toBe(true);
    expect(text).toContain("nothing was installed");
    expect(text).toContain("pass it as userLibrary");
  });

  it("refuses a bad call the way the device does", async () => {
    const portal = await portalWithDeviceDown(false);

    const { text, isError } = await callToolText(portal, "ppal-manage", {
      action: "undo",
      userLibrary: "/somewhere",
    });

    expect(isError).toBe(true);
    expect(text).toContain("userLibrary");
  });

  it("gives undo the setup guidance", async () => {
    const portal = await portalWithDeviceDown(false);

    const { text, isError } = await callToolText(portal, "ppal-manage", {
      action: "undo",
    });

    expect(isError).toBe(true);
    expect(text).toContain("Cannot connect to Ableton Live.");
  });
});
