// Metro config for the monorepo: watch workspace root so shared packages
// (@spacecadet/domain) resolve from packages/* (SPEC §14.6).
const { getDefaultConfig } = require('expo/metro-config');
const path = require('node:path');

const projectRoot = __dirname;
const workspaceRoot = path.resolve(projectRoot, '../..');

const config = getDefaultConfig(projectRoot);
// Pin Metro's project root to the mobile app (not the workspace root):
// Gradle's BundleHermesCTask passes --entry-file relative to this root on
// Windows, and Expo CLI otherwise infers the workspace root, breaking
// entry resolution (see scripts/build-apk-short.bat usage notes).
config.projectRoot = projectRoot;
config.watchFolders = [workspaceRoot];
config.resolver.nodeModulesPaths = [
  path.resolve(projectRoot, 'node_modules'),
  path.resolve(workspaceRoot, 'node_modules'),
];

module.exports = config;
