/**
 * On iOS and Android the font files are built into the app (the expo-font plugin in app.json,
 * D109), so nothing is loaded before the first screen. The web loads them at start-up (fonts.ts).
 */
export const fontAssets = {};
