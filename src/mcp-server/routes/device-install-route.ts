// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

// REST endpoints the chat UI uses to copy the running device into Live's User
// Library, where Live Sets and the remote script can find it.

import { type Express, type Request, type Response } from "express";
import { findOldDeviceFiles } from "#src/portal/setup/plugin-host/old-device-files.ts";
import {
  UI_RETRY,
  describePluginHostParts,
  installPluginHostParts,
  pluginHostStates,
} from "#src/portal/setup/plugin-host/plugin-host-part.ts";
import { installRunningDevice } from "../rpc/device-install/device-install.ts";
import { syncDeviceInstallNotice } from "../rpc/device-install/device-install-notice.ts";
import { deviceInstallStatus } from "../rpc/device-install/device-install-status.ts";
import { deviceSwapCheck } from "../rpc/device-install/device-swap-check.ts";
import { swapForLibraryCopy } from "../rpc/device-install/device-swap.ts";
import { remoteScriptPing } from "../rpc/remote-script/remote-script-client.ts";
import { resolveUserLibraryFolder } from "../rpc/remote-script/user-library/user-library-folder.ts";
import {
  answerUserLibraryError,
  readUserLibraryPost,
} from "../helpers/http/user-library-post.ts";

const ROUTE = "/device-install";

/**
 * Register GET /device-install (status, plus each companion device's state
 * and any file of one under an old name), POST /device-install/install,
 * POST /device-install/plugin-host, and POST /device-install/swap.
 *
 * The install is a same-origin write, like the remote script's. A refused
 * install (a development device, or a newer copy without `force`) is a 409; a
 * failed one is a 500 with what it changed; a User Library path that isn't an
 * existing absolute folder is a 400. Once the device is in, the companion
 * devices (plug-in host wrappers, MPE adapter) go in beside it. They never fail
 * the install: what happened to them is in `pluginHost`, and the `detail` says
 * so.
 *
 * `/plugin-host` installs only the companion devices, which don't need a frozen
 * device. It answers 200 with `{ detail, pluginHost }` even when one failed
 * (that part has `ok: false`).
 *
 * A swap replaces the running device, so this server usually dies before it can
 * answer: the chat UI treats a dropped connection as the swap happening and
 * watches `GET /device-install` for the new device. A swap the server refuses
 * (no copy, an older copy, no remote script, Live said no) is a 409, and an
 * unreachable remote script a 502; neither changes the Set.
 *
 * @param app - Express application
 */
export function registerDeviceInstallRoutes(app: Express): void {
  app.get(ROUTE, async (_req: Request, res: Response) => {
    // An install, or a copy changed by hand, must show up on the next fetch.
    res.set("Cache-Control", "no-store");

    const status = await deviceInstallStatus();
    const { allowed, reason } = await deviceSwapCheck(status, remoteScriptPing);

    // Null when there is no User Library to check them in.
    const pluginHost = pluginHostStates(status.userLibrary);
    const oldDevices = findOldDeviceFiles(status.userLibrary);

    res.json({
      ...status,
      swap: { allowed, reason },
      ...(pluginHost == null ? {} : { pluginHost }),
      ...(oldDevices.length === 0 ? {} : { oldDevices }),
    });
  });

  app.post("/device-install/install", (req: Request, res: Response): void => {
    const posted = readUserLibraryPost(req, res);

    if (posted == null) {
      return;
    }

    try {
      const install = installRunningDevice(
        posted.userLibrary,
        posted.body?.force === true,
      );

      if (install.status === "done") {
        const pluginHost = installPluginHostParts(install.library, UI_RETRY);

        // The notice counts the wrappers, which are only now in.
        void syncDeviceInstallNotice();
        const { result } = install;

        res.json(
          pluginHost.length === 0
            ? result
            : {
                ...result,
                detail: `${result.detail} ${describePluginHostParts(pluginHost)}`,
                pluginHost,
              },
        );

        return;
      }

      res
        .status(install.status === "refused" ? 409 : 500)
        .json({ ...install.result, error: install.error });
    } catch (error) {
      answerUserLibraryError(error, res);
    }
  });

  app.post(
    "/device-install/plugin-host",
    (req: Request, res: Response): void => {
      const posted = readUserLibraryPost(req, res);

      if (posted == null) {
        return;
      }

      try {
        const library = resolveUserLibraryFolder(posted.userLibrary);
        const pluginHost = installPluginHostParts(library, UI_RETRY);

        // The device's "Finish installation" notice may be done with.
        void syncDeviceInstallNotice();

        res.json({
          detail:
            describePluginHostParts(pluginHost) ||
            "This build has no companion devices to install.",
          pluginHost,
        });
      } catch (error) {
        answerUserLibraryError(error, res);
      }
    },
  );

  app.post(
    "/device-install/swap",
    async (req: Request, res: Response): Promise<void> => {
      const posted = readUserLibraryPost(req, res);

      if (posted == null) {
        return;
      }

      try {
        const swap = await swapForLibraryCopy(posted.userLibrary);

        if (swap.status === "swapping") {
          res.json({ swapping: true, confirmed: true, track: swap.track });
        } else if (swap.status === "unconfirmed") {
          // Live may have swapped: this server may be about to go away, so
          // say what we know and let the page watch for the new device.
          res.json({ swapping: true, confirmed: false, note: swap.error });
        } else {
          res
            .status(swap.status === "refused" ? 409 : 502)
            .json({ error: swap.error });
        }
      } catch (error) {
        answerUserLibraryError(error, res);
      }
    },
  );
}
