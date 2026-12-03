/** Shared Leaflet + OpenStreetMap HTML for native WebView and web iframe. */
export function buildLeafletHtml(lat: number, lng: number): string {
  // Jangareddygudem service footprint (~40 km). Keep in sync with
  // src/constants/serviceArea.ts (center 17.4362, 81.2661).
  const serviceLat = 17.4362;
  const serviceLng = 81.2661;
  const radiusM = 40000;
  const pad = 0.4;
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
