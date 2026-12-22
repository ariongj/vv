import { defineConfig, globalIgnores } from "eslint/config";
import eslint from "@eslint/js";
import next from "@next/eslint-plugin-next";
import jsxA11y from "eslint-plugin-jsx-a11y";
import react from "eslint-plugin-react";
import reactHooks from "eslint-plugin-react-hooks";
import globals from "globals";
import tseslint from "typescript-eslint";

const eslintConfig = defineConfig([
  globalIgnores([
    ".next/**",
    "dist/**",
    "out/**",
    "build/**",
    "PRIVATE_ACCESS/**",
    // Temporary checkouts of background workers, never project source.
    ".claude/**",
    // Vendored static demo bundle: minified third-party code, not project source.
    "mobile-presentation/**",
    // The React Native member app has its own lint setup for native code (npm run lint in mobile-app).
    "mobile-app/**",
    "VV-FULL-PROJECT-*/**",
    "hostinger-entry.cjs",
    "next-env.d.ts",
  ]),
  eslint.configs.recommended,
  ...tseslint.configs.recommended,
  react.configs.flat.recommended,
  react.configs.flat["jsx-runtime"],
  reactHooks.configs.flat["recommended-latest"],
  jsxA11y.flatConfigs.recommended,
  next.configs["core-web-vitals"],
  {
    languageOptions: {
      globals: {
        ...globals.browser,
        ...globals.node,
        ...globals.serviceworker,
      },
    },
    settings: {
      react: {
        version: "detect",
      },
    },
    rules: {
      "jsx-a11y/label-has-associated-control": ["error", { depth: 5 }],
    },
  },
  {
    files: ["app/**/*.tsx"],
    rules: {
      // Hostinger's proxy requires full-page navigation for logout and recovery links.
      "@next/next/no-html-link-for-pages": "off",
    },
  },
  {
    files: ["app/components/SiteChrome.tsx"],
    rules: {
      // This small, static brand mark must remain a normal image in both runtimes.
      "@next/next/no-img-element": "off",
    },
  },
  {
    files: [
      "app/components/Art.tsx",
      "app/components/site/MovementStory.tsx",
      "app/components/site/PortalScreen.tsx",
    ],
    rules: {
      // Static WebP pictures at the size they are shown; the image optimizer is not used in either runtime.
      "@next/next/no-img-element": "off",
    },
  },
]);

export default eslintConfig;
