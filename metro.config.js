const { getDefaultConfig } = require("expo/metro-config");
const path = require("path");

const config = getDefaultConfig(__dirname);
// Release bundles can exceed available memory when Metro starts a worker per
// CPU core on lower-memory Windows build machines.
config.maxWorkers = 1;
const originalResolveRequest = config.resolver?.resolveRequest;

// react-native-maps is a native-only module with no web target. On web, swap a
// placeholder in so the customer app bundles in a browser (see
// web-stubs/react-native-maps.ts). Native builds keep the real implementation.
//
// fontfaceobserver measures test string 'BESbswy' which causes 6000ms timeout on
// icon fonts (Ionicons) on web. Swap our safe web stub in on web platform.
config.resolver.resolveRequest = (context, moduleName, platform) => {
  if (platform === "web" && moduleName === "react-native-maps") {
    return { type: "sourceFile", filePath: path.join(__dirname, "web-stubs", "react-native-maps.ts") };
  }
  if (platform === "web" && moduleName === "@msg91comm/sendotp-react-native") {
    return { type: "sourceFile", filePath: path.join(__dirname, "web-stubs", "msg91-sendotp.ts") };
  }
  if (platform === "web" && (moduleName === "fontfaceobserver" || moduleName.startsWith("fontfaceobserver/"))) {
    return { type: "sourceFile", filePath: path.join(__dirname, "web-stubs", "fontfaceobserver.ts") };
  }
  // Force the real Android/iOS WebView implementation. The package root can
  // resolve to the stub that only shows "does not support this platform".
  if (moduleName === "react-native-webview" && (platform === "android" || platform === "ios")) {
    const file = platform === "ios" ? "WebView.ios.js" : "WebView.android.js";
    return {
      type: "sourceFile",
      filePath: path.join(__dirname, "node_modules", "react-native-webview", "lib", file),
    };
  }
  return originalResolveRequest
    ? originalResolveRequest(context, moduleName, platform)
    : context.resolveRequest(context, moduleName, platform);
};

module.exports = config;
