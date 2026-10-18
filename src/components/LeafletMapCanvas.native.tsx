import { forwardRef, useImperativeHandle, useRef } from "react";
import { Platform, StyleSheet } from "react-native";

// Import the platform-specific implementation directly. The package root
// (`react-native-webview`) can resolve to the stub WebView.tsx that only
// renders "does not support this platform" when Metro skips .android/.ios
// extensions — common with Expo web dual-targets and some bundler setups.
const NativeWebView =
  Platform.OS === "ios"
    ? require("react-native-webview/lib/WebView.ios").default
    : require("react-native-webview/lib/WebView.android").default;

export type LeafletMapCanvasHandle = {
  setView: (latitude: number, longitude: number, zoom?: number) => void;
};

type Props = {
  html: string;
  onMapMessage: (raw: string) => void;
};

export const LeafletMapCanvas = forwardRef<LeafletMapCanvasHandle, Props>(function LeafletMapCanvas(
  { html, onMapMessage },
  ref,
) {
  const webRef = useRef<{ injectJavaScript: (script: string) => void } | null>(null);

  useImperativeHandle(ref, () => ({
    setView: (latitude, longitude, zoom = 16) => {
      const script = `window.setMapView && window.setMapView(${Number(latitude)}, ${Number(longitude)}, ${Number(zoom)}); true;`;
      // Inject twice — Android WebView sometimes drops the first call while
      // the map is still settling from a previous gesture.
      webRef.current?.injectJavaScript(script);
      setTimeout(() => webRef.current?.injectJavaScript(script), 80);
    },
  }));

  return (
    <NativeWebView
      ref={webRef}
      originWhitelist={["*"]}
      source={{ html }}
      style={styles.map}
      onMessage={(event: { nativeEvent: { data: string } }) => onMapMessage(event.nativeEvent.data)}
      javaScriptEnabled
      domStorageEnabled
      mixedContentMode="always"
      setSupportMultipleWindows={false}
      // Never watch GPS inside the WebView — live location is a one-shot
      // native fix only when the user taps the locate button.
      geolocationEnabled={false}
      allowsInlineMediaPlayback
    />
  );
});

const styles = StyleSheet.create({
  map: { flex: 1, backgroundColor: "#F3F3F3" },
});
