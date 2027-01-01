import {
  SERVICE_AREA_CENTER,
  SERVICE_AREA_RADIUS_M,
} from "@/constants/serviceArea";

/** Shared Leaflet + OpenStreetMap HTML for native WebView and web iframe. */
export function buildLeafletHtml(
  lat: number,
  lng: number,
  storeLocation?: { latitude: number; longitude: number; name?: string | null },
  coverage?: { latitude: number; longitude: number; radiusKm: number; label?: string },
): string {
  // Use the branch's published service radius when available. The constants
  // remain a safe fallback for the first map paint and for locations where the
  // serviceability endpoint cannot be reached.
  const serviceLat = Number.isFinite(coverage?.latitude) ? coverage!.latitude : SERVICE_AREA_CENTER.latitude;
  const serviceLng = Number.isFinite(coverage?.longitude) ? coverage!.longitude : SERVICE_AREA_CENTER.longitude;
  const radiusKm = Number.isFinite(coverage?.radiusKm) && coverage!.radiusKm > 0 ? coverage!.radiusKm : SERVICE_AREA_RADIUS_M / 1000;
  const radiusM = radiusKm * 1000;
  const coverageLabel = String(coverage?.label || "Service area").replace(/[<>&"']/g, "");
  const storeLat = Number.isFinite(storeLocation?.latitude) ? Number(storeLocation?.latitude) : null;
  const storeLng = Number.isFinite(storeLocation?.longitude) ? Number(storeLocation?.longitude) : null;
  const storeName = String(storeLocation?.name || "Goocart Main Store").replace(/[<>&"']/g, "");
  // Keep the whole published circle inside the initial map bounds. One degree
  // of latitude is roughly 111 km, with a small visual margin around it.
  const pad = Math.max(0.22, (radiusKm / 111) * 1.35);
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
    .leaflet-control-zoom { border: 0 !important; box-shadow: 0 3px 12px rgba(15,23,42,.18) !important; }
    .leaflet-control-zoom a { color: #172033 !important; background: #fff !important; border: 0 !important; }
    .goocart-marker { background: transparent; border: 0; }
    .goocart-marker-bubble {
      width: 34px; height: 34px; border-radius: 17px; border: 3px solid #fff;
      display: flex; align-items: center; justify-content: center; color: #fff;
      font: 900 15px Arial, sans-serif; box-shadow: 0 3px 10px rgba(15,23,42,.35);
    }
    .goocart-marker-label {
      margin-top: 3px; padding: 2px 6px; border-radius: 8px; background: rgba(255,255,255,.94);
      color: #172033; font: 700 10px Arial, sans-serif; white-space: nowrap;
      box-shadow: 0 2px 7px rgba(15,23,42,.16);
    }
    .goocart-legend {
      position: absolute; z-index: 500; left: 10px; bottom: 26px; padding: 8px 10px;
      border-radius: 10px; background: rgba(255,255,255,.94); color: #172033;
      font: 700 10px Arial, sans-serif; box-shadow: 0 2px 9px rgba(15,23,42,.16);
    }
    .goocart-legend-row { display: flex; align-items: center; gap: 6px; line-height: 16px; }
    .goocart-legend-dot { width: 9px; height: 9px; border-radius: 50%; display: inline-block; }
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
    }).addTo(window.map).bindTooltip(${JSON.stringify(coverageLabel + " · " + radiusKm + " km")});
    function brandedMarker(latLng, letter, color, label) {
      return L.marker(latLng, {
        icon: L.divIcon({
          className: 'goocart-marker',
          html: '<div class="goocart-marker-bubble" style="background:' + color + '">' + letter + '</div><div class="goocart-marker-label">' + label + '</div>',
          iconSize: [120, 60], iconAnchor: [60, 34]
        })
      }).addTo(window.map).bindTooltip(label, { permanent: false });
    }
    // The delivery circle is the only service-area indicator. Do not add a
    // second synthetic "service area center" pin: customers should see the
    // exact GooCart/store pin and their selected map pin, not an arbitrary
    // marker that looks like a deliverable address.
    ${storeLat != null && storeLng != null ? `
    var goocartStore = L.latLng(${storeLat}, ${storeLng});
    brandedMarker(goocartStore, 'G', '#0F8A4B', ${JSON.stringify(storeName)});
    ` : ""}

    var legend = document.createElement('div');
    legend.className = 'goocart-legend';
    legend.innerHTML = '<div class="goocart-legend-row"><span class="goocart-legend-dot" style="background:#FF6B35"></span>' + ${JSON.stringify(coverageLabel + " · " + radiusKm + " km")} + '</div>' +
      '<div class="goocart-legend-row"><span class="goocart-legend-dot" style="background:#0F8A4B"></span>Goocart store</div>';
    document.getElementById('map').appendChild(legend);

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
