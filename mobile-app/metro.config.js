// The app shares the portal's pure modules with the website (status words, the
// calendar grid, the application wizard's rules, account rules, dates and money),
// so Metro reads those parts of the repository too. "@/" means the repository
// root, as it does on the web; "~/" means this app's own source. Only the shared
// parts below may be imported, so nothing of the web interface reaches the app.
const path = require("node:path");
const { getDefaultConfig } = require("expo/metro-config");

const appRoot = __dirname;
const repoRoot = path.resolve(appRoot, "..");
const SHARED = [
  "lib/format.ts",
  "lib/organization.ts",
  "lib/birth-date.ts",
  "app/api/demo/rules.ts",
  "app/portal/portal-data.ts",
  "app/portal/calendar-model.ts",
  "app/apliko/wizard-model.ts",
  "app/components/accountAccess.ts",
];
const sharedFiles = new Set(SHARED.map((file) => path.join(repoRoot, file)));
const watched = [...new Set(SHARED.map((file) => path.join(repoRoot, path.dirname(file))))];

const config = getDefaultConfig(appRoot);
config.watchFolders = [...(config.watchFolders ?? []), ...watched];
// Shared files import no packages; anything else resolves from this app's own packages first.
config.resolver.nodeModulesPaths = [path.join(appRoot, "node_modules")];

const defaultResolve = config.resolver.resolveRequest;
config.resolver.resolveRequest = (context, moduleName, platform) => {
  let target = moduleName;
  if (moduleName.startsWith("@/")) {
    target = path.join(repoRoot, moduleName.slice(2));
    if (!sharedFiles.has(`${target}.ts`))
      throw new Error(
        `The app shares only these files of the website: ${SHARED.join(", ")}. Not ${moduleName}.`,
      );
  } else if (moduleName.startsWith("~/")) {
    target = path.join(appRoot, "src", moduleName.slice(2));
  }
  return (defaultResolve ?? context.resolveRequest)(context, target, platform);
};

module.exports = config;
