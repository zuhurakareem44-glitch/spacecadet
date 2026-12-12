// Metro entry shim.
// Expo Router's real entry lives in the hoisted pnpm store at the monorepo
// root (../../node_modules/.pnpm/.../expo-router/entry.js). Gradle's
// BundleHermesCTask relativizes --entry-file against the project root on
// Windows, producing ../../node_modules/... paths that Metro (whose root
// Expo CLI sets to the workspace root) cannot resolve. Keeping the entry
// file inside apps/mobile makes the relative path trivial (./entry.js)
// while this shim forwards to the real router entry.
export * from 'expo-router/entry';
