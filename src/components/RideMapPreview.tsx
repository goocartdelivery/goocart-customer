import { useEffect, useMemo, useRef } from "react";
import { StyleSheet, View } from "react-native";
import { LeafletMapCanvas, LeafletMapCanvasHandle } from "@/components/LeafletMapCanvas";
import { colors, radius } from "@/theme";

type Props = {
  pickup: { latitude: number; longitude: number; address: string };
  drop: { latitude: number; longitude: number; address: string };
  partner?: { latitude: number; longitude: number; name?: string } | null;
  pickupLabel?: string;
  dropLabel?: string;
  height?: number;
  interactive?: boolean;
  followPartner?: boolean;
};

function buildPreviewHtml(
  pickup: { latitude: number; longitude: number },
  drop: { latitude: number; longitude: number },
  partner?: { latitude: number; longitude: number } | null,
  pickupLabel = "Store / pickup",
  dropLabel = "Customer / drop-off",
  interactive = false,
  followPartner = false,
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
    var map = L.map('map', { zoomControl: ${interactive}, attributionControl: true, dragging: ${interactive}, touchZoom: ${interactive}, scrollWheelZoom: false, doubleClickZoom: ${interactive}, boxZoom: ${interactive}, keyboard: ${interactive} });
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; OpenStreetMap'
    }).addTo(map);
    var pickup = L.latLng(${pickup.latitude}, ${pickup.longitude});
    var drop = L.latLng(${drop.latitude}, ${drop.longitude});
    window.trackingMarkers = {};
    window.trackingMarkers.pickup = L.marker(pickup).addTo(map).bindTooltip(${JSON.stringify(pickupLabel)});
    window.trackingMarkers.drop = L.marker(drop).addTo(map).bindTooltip(${JSON.stringify(dropLabel)});
    ${partner ? `window.trackingMarkers.partner = L.marker([${partner.latitude}, ${partner.longitude}], { icon: L.divIcon({ className: 'partner-marker', html: '<div style="background:#ff6b35;border:3px solid white;border-radius:50%;width:30px;height:30px;display:flex;align-items:center;justify-content:center;font-size:16px;box-shadow:0 2px 8px #555">🛵</div>', iconSize:[36,36], iconAnchor:[18,18] }) }).addTo(map).bindTooltip('Delivery partner');` : ""}
    L.polyline([pickup, drop], { color: '#FF6B35', weight: 3, opacity: 0.9, dashArray: '7 7' }).addTo(map);
    var fitPoints = [pickup, drop];
    ${partner ? `fitPoints.push(L.latLng(${partner.latitude}, ${partner.longitude}));` : ""}
    map.fitBounds(L.latLngBounds(fitPoints).pad(0.35));
    if (map.getZoom() > ${zoom + 2}) map.setZoom(${zoom + 2});
    map.setView([${midLat}, ${midLng}], map.getZoom());
    window.updateTrackingMarker = function(key, lat, lng) {
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) return;
      if (!window.trackingMarkers[key]) {
        window.trackingMarkers[key] = L.marker([lat, lng], { icon: L.divIcon({ className: 'partner-marker', html: '<div style="background:#ff6b35;border:3px solid white;border-radius:50%;width:30px;height:30px;display:flex;align-items:center;justify-content:center;font-size:16px;box-shadow:0 2px 8px #555">🛵</div>', iconSize:[36,36], iconAnchor:[18,18] }) }).addTo(map).bindTooltip('Delivery partner');
      } else { window.trackingMarkers[key].setLatLng([lat, lng]); }
      ${followPartner ? "map.panTo([lat, lng], { animate: true, duration: 0.8 });" : ""}
    };
  </script>
</body>
</html>`;
}

// OSM + Leaflet preview — works on web and Android without a Google Maps API key.
export function RideMapPreview({ pickup, drop, partner, pickupLabel, dropLabel, height = 200, interactive = false, followPartner = false }: Props) {
  const mapRef = useRef<LeafletMapCanvasHandle>(null);
  const pickupLatitude = pickup.latitude;
  const pickupLongitude = pickup.longitude;
  const dropLatitude = drop.latitude;
  const dropLongitude = drop.longitude;
  const partnerLatitude = partner?.latitude;
  const partnerLongitude = partner?.longitude;
  const html = useMemo(() => buildPreviewHtml(
    { latitude: pickupLatitude, longitude: pickupLongitude },
    { latitude: dropLatitude, longitude: dropLongitude },
    partnerLatitude == null || partnerLongitude == null ? null : { latitude: partnerLatitude, longitude: partnerLongitude },
    pickupLabel,
    dropLabel,
    interactive,
    followPartner,
  ), [pickupLatitude, pickupLongitude, dropLatitude, dropLongitude, partnerLatitude, partnerLongitude, pickupLabel, dropLabel, interactive, followPartner]);
  useEffect(() => {
    if (partnerLatitude != null && partnerLongitude != null) mapRef.current?.updateMarker("partner", partnerLatitude, partnerLongitude);
  }, [partnerLatitude, partnerLongitude]);

  return (
    <View style={[styles.wrap, { height }]}>
      <LeafletMapCanvas ref={mapRef} html={html} onMapMessage={() => {}} />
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
