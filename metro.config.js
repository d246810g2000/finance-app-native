const { getDefaultConfig } = require("expo/metro-config");

const config = getDefaultConfig(__dirname);

// expo-sqlite web worker imports wa-sqlite.wasm. Metro only resolves
// extensions listed in assetExts.
config.resolver.assetExts = [...(config.resolver.assetExts ?? []), "wasm"];

module.exports = config;
