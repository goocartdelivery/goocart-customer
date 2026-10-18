/** Shared Leaflet + OpenStreetMap HTML for native WebView and web iframe. */
export function buildLeafletHtml(lat: number, lng: number): string {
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
    window.map = L.map('map', { zoomControl: true, attributionControl: true })
      .setView([${lat}, ${lng}], 16);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; OpenStreetMap'
    }).addTo(window.map);

    function post(type, payload) {
      var data = JSON.stringify(Object.assign({ type: type }, payload || {}));
      if (window.ReactNativeWebView) {
        window.ReactNativeWebView.postMessage(data);
      } else if (window.parent && window.parent !== window) {
        window.parent.postMessage(data, '*');
      }
    }

    window.map.whenReady(function () {
      post('ready', { latitude: window.map.getCenter().lat, longitude: window.map.getCenter().lng });
    });

    window.map.on('moveend', function () {
      var c = window.map.getCenter();
      post('moveend', { latitude: c.lat, longitude: c.lng, zoom: window.map.getZoom() });
    });

    window.setMapView = function (latitude, longitude, zoom) {
      if (!window.map) return;
      var z = zoom || 16;
      if (window.map.flyTo) {
        window.map.flyTo([latitude, longitude], z, { animate: true, duration: 0.75 });
      } else {
        window.map.setView([latitude, longitude], z, { animate: true });
      }
      setTimeout(function () {
        try { window.map.invalidateSize(); } catch (e) {}
      }, 250);
    };
  </script>
</body>
</html>`;
}
