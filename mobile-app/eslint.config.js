// Lint rules of the member app: Expo's recommended set for React Native, plus the
// hooks rules. The shared website modules are linted with the website.
const { defineConfig } = require("eslint/config");
const expoConfig = require("eslint-config-expo/flat");

module.exports = defineConfig([
  expoConfig,
  {
    ignores: ["dist/*", ".expo/*", "ios/*", "android/*", "node_modules/*"],
  },
  {
    settings: {
      "import/resolver": {
        typescript: { project: "./tsconfig.json" },
      },
    },
    rules: {
      // "@/" points outside this folder by design (see metro.config.js); the bundler checks it.
      "import/no-unresolved": "off",
    },
  },
]);
