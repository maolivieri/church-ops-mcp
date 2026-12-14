import js from "@eslint/js";
import tseslint from "typescript-eslint";
import globals from "globals";

export default tseslint.config(
  { ignores: ["**/node_modules/**", "coverage/**"] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  { languageOptions: { globals: globals.node } },
  {
    // The core is pure: no I/O, no network, no dependencies. Only relative
    // imports are allowed, so the rule "the core decides, adapters fetch" is
    // checked by the linter, not by good intentions.
    files: ["packages/core/src/**/*.ts"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              regex: "^(?!\\.\\.?/)",
              message: "packages/core is dependency-free: import only relative files.",
            },
          ],
        },
      ],
    },
  },
);
