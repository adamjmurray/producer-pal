// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

// The producer-pal/license-header lint rule, loaded by .oxlintrc.json.

type Rule = Parameters<import("oxlint/plugins-dev").RuleTester["run"]>[1];

/** The first two lines of every source file, after any shebang. */
export const LICENSE_HEADER =
  "// Copyright (C) Producer Pal contributors\n// SPDX-License-Identifier: MIT";

const SHEBANG = /^#!.*\n/;
const LEADING_LINE_COMMENTS = /^(?:\/\/.*\n?)*/;
const LICENSE_TEXT = /copyright|SPDX-License-Identifier/i;

const licenseHeader: Rule = {
  meta: { type: "problem", fixable: "code" },
  create(context) {
    return {
      Program(node) {
        const { text } = context.sourceCode;
        const start = SHEBANG.exec(text)?.[0].length ?? 0;
        const body = text.slice(start);

        if (body === LICENSE_HEADER || body.startsWith(`${LICENSE_HEADER}\n`)) {
          return;
        }

        // Another license notice may be someone else's, so never replace one.
        const topComment = LEADING_LINE_COMMENTS.exec(body)?.[0] ?? "";
        const fixable = !LICENSE_TEXT.test(topComment);

        context.report({
          node,
          message: `Start the file with this license header:\n${LICENSE_HEADER}`,
          fix: (fixer) =>
            fixable
              ? fixer.insertTextBeforeRange(
                  [start, start],
                  `${LICENSE_HEADER}\n\n`,
                )
              : null,
        });
      },
    };
  },
};

export default {
  meta: { name: "producer-pal" },
  rules: { "license-header": licenseHeader },
};
