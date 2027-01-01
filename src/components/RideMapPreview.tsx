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
    .leaflet-control-zoom { border: 0 !important; box-shadow: 0 3px 12px rgba(15,23,42,.18) !important; }
    .leaflet-control-zoom a { color: #172033 !important; background: #fff !important; border: 0 !important; }
    .route-marker { background: transparent; border: 0; }
    .route-marker-bubble { width: 32px; height: 32px; border-radius: 16px; border: 3px solid #fff; display: flex; align-items: center; justify-content: center; color: #fff; font: 900 14px Arial, sans-serif; box-shadow: 0 3px 10px rgba(15,23,42,.35); }
    .route-marker-label { margin-top: 3px; padding: 2px 6px; border-radius: 8px; background: rgba(255,255,255,.94); color: #172033; font: 700 9px Arial, sans-serif; white-space: nowrap; box-shadow: 0 2px 7px rgba(15,23,42,.16); }
    .route-legend { position: absolute; z-index: 500; left: 9px; bottom: 24px; padding: 6px 8px; border-radius: 9px; background: rgba(255,255,255,.94); color: #172033; font: 700 9px Arial, sans-serif; box-shadow: 0 2px 9px rgba(15,23,42,.16); }
    .route-legend-row { display: flex; align-items: center; gap: 5px; line-height: 14px; }
    .route-legend-dot { width: 8px; height: 8px; border-radius: 50%; display: inline-block; }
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
    function routeMarker(latLng, letter, color, label) {
      return L.marker(latLng, { icon: L.divIcon({ className: 'route-marker', html: '<div class="route-marker-bubble" style="background:' + color + '">' + letter + '</div><div class="route-marker-label">' + label + '</div>', iconSize:[120,58], iconAnchor:[60,33] }) }).addTo(map).bindTooltip(label);
    }
    window.trackingMarkers.pickup = routeMarker(pickup, 'P', '#0F8A4B', ${JSON.stringify(pickupLabel)});
    window.trackingMarkers.drop = routeMarker(drop, 'D', '#FF6B35', ${JSON.stringify(dropLabel)});
    ${partner ? `window.trackingMarkers.partner = routeMarker([${partner.latitude}, ${partner.longitude}], 'R', '#3159B8', 'Delivery partner');` : ""}
    L.polyline([pickup, drop], { color: '#FF6B35', weight: 3, opacity: 0.9, dashArray: '7 7' }).addTo(map);
    var fitPoints = [pickup, drop];
    ${partner ? `fitPoints.push(L.latLng(${partner.latitude}, ${partner.longitude}));` : ""}
    var legend = document.createElement('div');
    legend.className = 'route-legend';
    legend.innerHTML = '<div class="route-legend-row"><span class="route-legend-dot" style="background:#0F8A4B"></span>Pickup</div><div class="route-legend-row"><span class="route-legend-dot" style="background:#FF6B35"></span>Drop-off</div>${partner ? `<div class="route-legend-row"><span class="route-legend-dot" style="background:#3159B8"></span>Rider</div>` : ""}';
    document.getElementById('map').appendChild(legend);
    map.fitBounds(L.latLngBounds(fitPoints).pad(0.35));
    if (map.getZoom() > ${zoom + 2}) map.setZoom(${zoom + 2});
    map.setView([${midLat}, ${midLng}], map.getZoom());
    window.updateTrackingMarker = function(key, lat, lng) {
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) return;
      if (!window.trackingMarkers[key]) {
        window.trackingMarkers[key] = routeMarker([lat, lng], 'R', '#3159B8', 'Delivery partner');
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
