import { useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { formatCountdown } from '../api.js';

export default function LeafletMap({
  donations,
  userLat,
  userLng,
  radiusKm,
  nowMs,
  onSelectPin,
}) {
  const containerRef = useRef(null);
  const mapRef = useRef(null);
  const layerRef = useRef(null);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: [userLat, userLng],
      zoom: 12,
      zoomControl: true,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 19,
    }).addTo(map);

    layerRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;

    return () => {
      map.remove();
      mapRef.current = null;
      layerRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    const layer = layerRef.current;
    if (!map || !layer) return;

    layer.clearLayers();
    map.setView([userLat, userLng], radiusKm && radiusKm <= 5 ? 13 : 12);

    // User location marker
    L.circleMarker([userLat, userLng], {
      radius: 8,
      color: '#ffffff',
      weight: 2,
      fillColor: '#1d4ed8',
      fillOpacity: 1,
    })
      .bindPopup('<strong>Your Location</strong>')
      .addTo(layer);

    // Search radius circle
    if (radiusKm) {
      L.circle([userLat, userLng], {
        radius: radiusKm * 1000,
        color: '#1b432e',
        weight: 1.5,
        dashArray: '5 5',
        fillColor: '#1b432e',
        fillOpacity: 0.05,
      }).addTo(layer);
    }

    // Donation pins
    donations.forEach((d) => {
      const isUrgent = d.expires_at - nowMs < 2 * 3600 * 1000;
      const color = isUrgent ? '#c79a4b' : '#1b432e';

      const marker = L.circleMarker([d.lat, d.lng], {
        radius: 9,
        color: '#ffffff',
        weight: 2,
        fillColor: color,
        fillOpacity: 0.95,
      });

      marker.bindPopup(
        `<div style="min-width:160px">
          <strong>${d.title}</strong><br/>
          <span>${d.donor_name}</span><br/>
          <span>${d.quantity} ${d.unit} &middot; ${d.distance_km ?? '?'} km</span><br/>
          <small>${formatCountdown(d.expires_at, nowMs)}</small>
        </div>`
      );
      marker.on('click', () => onSelectPin(d.id));
      marker.addTo(layer);
    });
  }, [donations, userLat, userLng, radiusKm, nowMs, onSelectPin]);

  return (
    <aside className="radar-column">
      <div className="panel radar-panel">
        <div className="panel-header">
          <div>
            <h3>Interactive Map</h3>
            <p className="muted">
              {radiusKm
                ? `Showing ${donations.length} listings within ${radiusKm} km`
                : `Showing ${donations.length} listings (all distances)`}
            </p>
          </div>
          <span className="live-indicator">
            <span className="pulse"></span> Live
          </span>
        </div>

        <div
          ref={containerRef}
          style={{
            width: '100%',
            height: '340px',
            borderRadius: '14px',
            border: '1px solid var(--border)',
            overflow: 'hidden',
            zIndex: 1,
          }}
        />

        <div className="radar-legend">
          <span>
            <i className="dot dot-you"></i> Your Location
          </span>
          <span>
            <i className="dot dot-avail"></i> Available
          </span>
          <span>
            <i className="dot dot-urgent"></i> Urgent (&lt;2h)
          </span>
        </div>
      </div>
    </aside>
  );
}
