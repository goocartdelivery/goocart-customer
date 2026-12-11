import { forwardRef, useEffect, useImperativeHandle, useRef } from "react";

export type LeafletMapCanvasHandle = {
  setView: (latitude: number, longitude: number, zoom?: number) => void;
  updateMarker: (key: string, latitude: number, longitude: number) => void;
};

type Props = {
  html: string;
  onMapMessage: (raw: string) => void;
};

// Web: Leaflet runs in an iframe — react-native-webview has no web target.
export const LeafletMapCanvas = forwardRef<LeafletMapCanvasHandle, Props>(function LeafletMapCanvas(
  { html, onMapMessage },
  ref,
) {
  const iframeRef = useRef<HTMLIFrameElement | null>(null);

  useImperativeHandle(ref, () => ({
    setView: (latitude, longitude, zoom = 16) => {
      // Single call — a delayed retry re-fired moveend and caused geocode blinks.
      const win = iframeRef.current?.contentWindow as (Window & { setMapView?: (a: number, b: number, c: number) => void }) | null;
      win?.setMapView?.(latitude, longitude, zoom);
    },
    updateMarker: (key, latitude, longitude) => {
      const win = iframeRef.current?.contentWindow as (Window & { updateTrackingMarker?: (k: string, a: number, b: number) => void }) | null;
      win?.updateTrackingMarker?.(key, latitude, longitude);
    },
  }));

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (typeof event.data !== "string") return;
      // Only accept messages that look like our Leaflet bridge payloads.
      if (!event.data.includes('"type"')) return;
      onMapMessage(event.data);
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [onMapMessage]);

  return (
    <iframe
      ref={iframeRef}
      title="OpenStreetMap"
      srcDoc={html}
      style={{ flex: 1, width: "100%", height: "100%", border: "none", background: "#F3F3F3" }}
      sandbox="allow-scripts allow-same-origin"
    />
  );
});
