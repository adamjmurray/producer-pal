# Copyright (C) Producer Pal contributors
# SPDX-License-Identifier: MIT

# Dev-only, added by `npm run install:remote-script -- --probe`.
from .hot_reload import reload_route as _reload_route  # noqa: E402
ROUTES["/reload"] = _reload_route
POST_ONLY = POST_ONLY + ("/reload",)
