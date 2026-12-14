export default function ProximityRadar({
  donations,
  userLat,
  userLng,
  radiusKm,
  nowMs,
  onSelectPin,
}) {
  const maxDonationDist = donations.reduce(
    (max, d) => Math.max(max, d.distance_km ?? 0),
    0
  );
  const maxR = radiusKm
    ? Math.max(radiusKm, 2)
    : Math.max(10, Math.ceil(maxDonationDist * 1.1));
  const cx = 180;
  const cy = 180;
  const plotRadius = 150;

  return (
    <aside className="radar-column">
      <div className="panel radar-panel">
        <div className="panel-header">
          <div>
            <h3>Proximity Radar</h3>
            <p className="muted">
              {radiusKm
                ? `Showing ${donations.length} listings within ${maxR} km`
                : `Showing ${donations.length} listings (up to ${maxR} km)`}
            </p>
          </div>
          <span className="live-indicator">
            <span className="pulse"></span> Live
          </span>
        </div>

        <div className="radar-wrap">
          <svg
            id="radar-svg"
            viewBox="0 0 360 360"
            role="img"
            aria-label="Nearby food donations map"
          >
            <line x1={cx} y1="20" x2={cx} y2="340" stroke="#ece9e0" />
            <line x1="20" y1={cy} x2="340" y2={cy} stroke="#ece9e0" />

            {[0.33, 0.66, 1].map((frac) => {
              const r = plotRadius * frac;
              const kmLabel = (maxR * frac).toFixed(1);
              return (
                <g key={frac}>
                  <circle
                    cx={cx}
                    cy={cy}
                    r={r}
                    fill="none"
                    stroke="#e2dfd5"
                    strokeDasharray="4 4"
                  />
                  <text
                    x={cx + 4}
                    y={cy - r + 12}
                    fontSize="10"
                    fill="#6b665c"
                  >
                    {kmLabel}km
                  </text>
                </g>
              );
            })}

            {donations.map((d) => {
              const dLatKm = (d.lat - userLat) * 111.32;
              const dLngKm =
                (d.lng - userLng) *
                111.32 *
                Math.cos((userLat * Math.PI) / 180);
              const dist = Math.hypot(dLatKm, dLngKm);
              const clampedDist = Math.min(dist, maxR);
              const scale =
                dist > 0 ? (clampedDist / maxR) * (plotRadius / dist) : 0;
              const px = cx + dLngKm * scale;
              const py = cy - dLatKm * scale;
              const isUrgent = d.expires_at - nowMs < 2 * 3600 * 1000;
              const fill = isUrgent ? '#d97706' : '#166534';

              return (
                <g
                  key={d.id}
                  className="radar-pin"
                  style={{ cursor: 'pointer' }}
                  onClick={() => onSelectPin(d.id)}
                >
                  <line
                    x1={cx}
                    y1={cy}
                    x2={px}
                    y2={py}
                    stroke={fill}
                    strokeOpacity="0.22"
                  />
                  <circle
                    cx={px}
                    cy={py}
                    r="8"
                    fill={fill}
                    stroke="#fff"
                    strokeWidth="2"
                  />
                  <title>
                    {d.title} ({d.distance_km ?? '?'} km)
                  </title>
                </g>
              );
            })}

            <circle
              cx={cx}
              cy={cy}
              r="14"
              fill="rgba(29, 78, 216, 0.14)"
            />
            <circle
              cx={cx}
              cy={cy}
              r="6"
              fill="#1d4ed8"
              stroke="#fff"
              strokeWidth="2"
            />
          </svg>
        </div>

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
