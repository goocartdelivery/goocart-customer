import {
  SERVICE_AREA_CENTER,
  SERVICE_AREA_RADIUS_M,
} from "@/constants/serviceArea";

/** Shared Leaflet + OpenStreetMap HTML for native WebView and web iframe. */
export function buildLeafletHtml(
  lat: number,
  lng: number,
  storeLocation?: { latitude: number; longitude: number; name?: string | null },
): string {
  // Keep in sync with src/constants/serviceArea.ts — Jangareddygudem bus stand + 20 km.
  const serviceLat = SERVICE_AREA_CENTER.latitude;
  const serviceLng = SERVICE_AREA_CENTER.longitude;
  const radiusM = SERVICE_AREA_RADIUS_M;
  const storeLat = Number.isFinite(storeLocation?.latitude) ? Number(storeLocation?.latitude) : null;
  const storeLng = Number.isFinite(storeLocation?.longitude) ? Number(storeLocation?.longitude) : null;
  const storeName = String(storeLocation?.name || "Goocart Main Store").replace(/[<>&"']/g, "");
  // ~20 km ≈ 0.18°; pad so panning stays near the service circle.
  const pad = 0.22;
  return `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no" />
  <link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css" />
  <script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
  <style>
    html, body, #map { margin:0; padding:0; height:100%; width:100%; background:#f3f3f3; }
    .leaflet-control-attribution { font-size: 10px; }
  </style>
</head>
<body>
  <div id="map"></div>
  <script>
    var serviceCenter = L.latLng(${serviceLat}, ${serviceLng});
    var maxBounds = L.latLngBounds(
      [${serviceLat - pad}, ${serviceLng - pad}],
      [${serviceLat + pad}, ${serviceLng + pad}]
    );
    window.map = L.map('map', {
      zoomControl: true,
      attributionControl: true,
      maxBounds: maxBounds,
      maxBoundsViscosity: 0.85,
      minZoom: 10
    }).setView([${lat}, ${lng}], 12);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; OpenStreetMap'
    }).addTo(window.map);
    L.circle(serviceCenter, {
      radius: ${radiusM},
      color: '#FF6B35',
      weight: 2,
      fillColor: '#FF6B35',
      fillOpacity: 0.12
    }).addTo(window.map);
    L.circleMarker(serviceCenter, {
      radius: 6,
      color: '#FF6B35',
      weight: 2,
      fillColor: '#fff',
      fillOpacity: 1
    }).addTo(window.map).bindTooltip('Jangareddygudem Bus Stand', { permanent: false });
    ${storeLat != null && storeLng != null ? `
    var goocartStore = L.latLng(${storeLat}, ${storeLng});
    L.marker(goocartStore, {
      icon: L.divIcon({
        className: 'goocart-store-marker',
        html: '<div style="background:#ff6b35;border:3px solid white;border-radius:50%;width:28px;height:28px;display:flex;align-items:center;justify-content:center;color:white;font-weight:900;font-size:14px;box-shadow:0 2px 8px rgba(0,0,0,.35)">G</div>',
        iconSize: [34, 34],
        iconAnchor: [17, 17]
      })
    }).addTo(window.map).bindTooltip(${JSON.stringify(storeName)}, { permanent: false });
    ` : ""}

    // While true, moveend is from our own setMapView / flyTo — do not post
    // back to React (that loop was causing "Detecting…" to blink forever).
    var suppressMoveEnd = false;
    var suppressTimer = null;

    function post(type, payload) {
      var data = JSON.stringify(Object.assign({ type: type }, payload || {}));
      if (window.ReactNativeWebView) {
        window.ReactNativeWebView.postMessage(data);
      } else if (window.parent && window.parent !== window) {
        window.parent.postMessage(data, '*');
      }
    }

    function armSuppress(ms) {
      suppressMoveEnd = true;
      if (suppressTimer) clearTimeout(suppressTimer);
      suppressTimer = setTimeout(function () {
        suppressMoveEnd = false;
        suppressTimer = null;
      }, ms || 900);
    }

    window.map.whenReady(function () {
      post('ready', { latitude: window.map.getCenter().lat, longitude: window.map.getCenter().lng });
    });

    window.map.on('moveend', function () {
      if (suppressMoveEnd) return;
      var c = window.map.getCenter();
      post('moveend', { latitude: c.lat, longitude: c.lng, zoom: window.map.getZoom() });
    });

    window.setMapView = function (latitude, longitude, zoom) {
      if (!window.map) return;
      var z = zoom || 16;
      // Ignore moveend events produced by this programmatic pan/zoom.
      armSuppress(1000);
      // Instant setView — flyTo fires many intermediate moveends and fought
      // with React's reverse-geocode settle timer (blink loop).
      window.map.setView([latitude, longitude], z, { animate: false });
    };
  </script>
</body>
</html>`;
}
