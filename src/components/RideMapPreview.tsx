import { useMemo } from "react";
import { StyleSheet, View } from "react-native";
import { LeafletMapCanvas } from "@/components/LeafletMapCanvas";
import { colors, radius } from "@/theme";

type Props = {
  pickup: { latitude: number; longitude: number; address: string };
  drop: { latitude: number; longitude: number; address: string };
  height?: number;
};

function buildPreviewHtml(
  pickup: { latitude: number; longitude: number },
  drop: { latitude: number; longitude: number },
): string {
  const midLat = (pickup.latitude + drop.latitude) / 2;
  const midLng = (pickup.longitude + drop.longitude) / 2;
  const latSpan = Math.max(Math.abs(pickup.latitude - drop.latitude), 0.004);
  const lngSpan = Math.max(Math.abs(pickup.longitude - drop.longitude), 0.004);
  const zoom = latSpan > 0.08 || lngSpan > 0.08 ? 11 : latSpan > 0.03 || lngSpan > 0.03 ? 12 : 13;

  return `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no" />
  <link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css" />
  <script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
  <style>
    html, body, #map { margin: 0; padding: 0; width: 100%; height: 100%; background: #F3F3F3; }
    .leaflet-control-attribution { font-size: 9px; }
  </style>
</head>
<body>
  <div id="map"></div>
  <script>
    var map = L.map('map', { zoomControl: false, attributionControl: true, dragging: false, scrollWheelZoom: false, doubleClickZoom: false, boxZoom: false, keyboard: false });
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; OpenStreetMap'
    }).addTo(map);
    var pickup = L.latLng(${pickup.latitude}, ${pickup.longitude});
    var drop = L.latLng(${drop.latitude}, ${drop.longitude});
    L.marker(pickup).addTo(map);
    L.marker(drop).addTo(map);
    L.polyline([pickup, drop], { color: '#FF6B35', weight: 3, opacity: 0.9 }).addTo(map);
    map.fitBounds(L.latLngBounds(pickup, drop).pad(0.35));
    if (map.getZoom() > ${zoom + 2}) map.setZoom(${zoom + 2});
    map.setView([${midLat}, ${midLng}], map.getZoom());
  </script>
</body>
</html>`;
}

// OSM + Leaflet preview — works on web and Android without a Google Maps API key.
export function RideMapPreview({ pickup, drop, height = 200 }: Props) {
  const html = useMemo(
    () => buildPreviewHtml(pickup, drop),
    [pickup.latitude, pickup.longitude, drop.latitude, drop.longitude],
  );

  return (
    <View style={[styles.wrap, { height }]}>
      <LeafletMapCanvas html={html} onMapMessage={() => {}} />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    borderRadius: radius.lg,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
});
