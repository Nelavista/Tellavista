// Expo SDK 52's default config detects the pnpm workspace: it watches the repo
// root and resolves the shared @nelavista/* packages from their source.
const { getDefaultConfig } = require('expo/metro-config');

module.exports = getDefaultConfig(__dirname);
