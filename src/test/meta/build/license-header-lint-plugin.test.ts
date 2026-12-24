// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { RuleTester } from "oxlint/plugins-dev";
import { describe, it } from "vitest";
import plugin, {
  LICENSE_HEADER,
} from "../../../../config/license-header-lint-plugin.ts";

RuleTester.describe = describe;
RuleTester.it = it;

const SHEBANG = "#!/usr/bin/env node\n";
const CODE = "const x = 1;\n";
const errors = 1;

new RuleTester().run("license-header", plugin.rules["license-header"], {
  valid: [
    LICENSE_HEADER,
    `${LICENSE_HEADER}\n\n${CODE}`,
    `${SHEBANG}${LICENSE_HEADER}\n\n${CODE}`,
  ],
  invalid: [
    { code: CODE, output: `${LICENSE_HEADER}\n\n${CODE}`, errors },
    {
      name: "keeps a shebang on line 1",
      code: `${SHEBANG}${CODE}`,
      output: `${SHEBANG}${LICENSE_HEADER}\n\n${CODE}`,
      errors,
    },
    {
      name: "adds the header above an ordinary comment",
      code: `// About this file\n${CODE}`,
      output: `${LICENSE_HEADER}\n\n// About this file\n${CODE}`,
      errors,
    },
    {
      name: "reports another license notice without replacing it",
      code: `// Copyright (C) 2020 Someone Else\n// SPDX-License-Identifier: MIT\n\n${CODE}`,
      output: null,
      errors,
    },
  ],
});
