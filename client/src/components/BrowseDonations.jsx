import { CATEGORY_LABELS, formatCountdown } from '../api.js';
import LeafletMap from './LeafletMap.jsx';

export default function BrowseDonations({
  donations,
  filters,
  onFilterChange,
  user,
  userLat,
  userLng,
  nowMs,
  highlightedId,
  onSelectPin,
  onClaim,
  onRequireAuth,
  onViewTimeline,
}) {
  return (
    <section className="tab-panel active">
      <div className="toolbar">
        <div className="toolbar-group">
          <input
            type="search"
            className="input"
            placeholder="Search food, donor, or street..."
            value={filters.q}
            onChange={(e) => onFilterChange({ q: e.target.value })}
          />
          <select
            className="input"
            value={filters.category}
            onChange={(e) => onFilterChange({ category: e.target.value })}
          >
            <option value="all">All Categories</option>
            <option value="prepared_meals">Prepared Meals</option>
            <option value="baked_goods">Baked Goods</option>
            <option value="produce">Fresh Produce</option>
            <option value="dairy_chilled">Dairy &amp; Chilled</option>
            <option value="packaged">Packaged Goods</option>
            <option value="beverages">Beverages</option>
          </select>
          <select
            className="input"
            value={filters.maxExpiryHours}
            onChange={(e) => onFilterChange({ maxExpiryHours: e.target.value })}
          >
            <option value="">Any Expiry</option>
            <option value="2">Expiring &lt; 2h</option>
            <option value="6">Expiring &lt; 6h</option>
            <option value="12">Expiring &lt; 12h</option>
            <option value="24">Expiring &lt; 24h</option>
          </select>
        </div>

        <div className="toolbar-group">
          <label className="inline-label">
            Radius
            <select
              className="input"
              value={filters.radiusKm}
              onChange={(e) => onFilterChange({ radiusKm: e.target.value })}
            >
              <option value="2">Within 2 km</option>
              <option value="5">Within 5 km</option>
              <option value="10">Within 10 km</option>
              <option value="25">Within 25 km</option>
              <option value="">Any distance</option>
            </select>
          </label>
          <label className="inline-label">
            Sort
            <select
              className="input"
              value={filters.sort}
              onChange={(e) => onFilterChange({ sort: e.target.value })}
            >
              <option value="distance">Nearest first</option>
              <option value="expiry">Expiring soonest</option>
              <option value="newest">Newest posted</option>
            </select>
          </label>
        </div>
      </div>

      <div className="browse-grid">
        <div className="donations-column">
          <div className="cards-stack">
            {donations.length === 0 ? (
              <div className="empty-state">
                <strong>No matching surplus food nearby</strong>
                <p>
                  {filters.radiusKm
                    ? `No available listings within ${filters.radiusKm} km of (${userLat.toFixed(4)}, ${userLng.toFixed(4)}).`
                    : 'Try clearing category or expiry filters.'}
                </p>
                {filters.radiusKm && (
                  <button
                    type="button"
                    className="btn-ghost"
                    style={{ marginTop: '0.5rem' }}
                    onClick={() => onFilterChange({ radiusKm: '' })}
                  >
                    Show All Distances
                  </button>
                )}
              </div>
            ) : (
              donations.map((d) => {
                const msLeft = d.expires_at - nowMs;
                const urgencyClass =
                  msLeft < 45 * 60 * 1000
                    ? 'badge-red'
                    : msLeft < 2 * 3600 * 1000
                      ? 'badge-amber'
                      : 'badge-green';
                const distLabel =
                  d.distance_km !== null
                    ? `${d.distance_km.toFixed(2)} km away`
                    : 'Distance N/A';

                return (
                  <article
                    key={d.id}
                    id={`donation-${d.id}`}
                    className={`donation-card ${highlightedId === d.id ? 'highlighted' : ''}`}
                  >
                    <div className="card-top">
                      <div>
                        <h3 className="card-title">{d.title}</h3>
                        <div className="card-meta">
                          {d.donor_name} ({d.donor_type}) &middot;{' '}
                          {d.pickup_address}
                        </div>
                      </div>
                      <span className={`badge ${urgencyClass}`}>
                        {formatCountdown(d.expires_at, nowMs)}
                      </span>
                    </div>

                    {d.description && (
                      <p className="card-desc">{d.description}</p>
                    )}

                    {d.storage_instructions && (
                      <p className="muted" style={{ fontSize: '0.8rem' }}>
                        Storage: {d.storage_instructions}
                      </p>
                    )}

                    <div className="badges-row">
                      <span className="badge badge-blue">{distLabel}</span>
                      <span className="badge">
                        {CATEGORY_LABELS[d.category] || d.category}
                      </span>
                      {(d.dietary_tags || []).map((t) => (
                        <span key={t} className="badge">
                          {t.replace('_', '-')}
                        </span>
                      ))}
                    </div>

                    <div className="card-footer">
                      <div className="qty-box">
                        {d.quantity} {d.unit} available
                      </div>
                      <div style={{ display: 'flex', gap: '0.5rem' }}>
                        <button
                          className="btn-ghost btn-xs"
                          type="button"
                          onClick={() => onViewTimeline(d.id)}
                        >
                          Timeline
                        </button>
                        {!user ? (
                          <button
                            className="btn-primary"
                            type="button"
                            onClick={onRequireAuth}
                          >
                            Sign in (NGO) to Claim
                          </button>
                        ) : user.role === 'ngo' ? (
                          <button
                            className="btn-primary"
                            type="button"
                            onClick={() => onClaim(d)}
                          >
                            Claim &amp; Reserve
                          </button>
                        ) : (
                          <span className="badge">NGOs Claim</span>
                        )}
                      </div>
                    </div>
                  </article>
                );
              })
            )}
          </div>
        </div>

        <LeafletMap
          donations={donations}
          userLat={userLat}
          userLng={userLng}
          radiusKm={filters.radiusKm ? Number(filters.radiusKm) : null}
          nowMs={nowMs}
          onSelectPin={onSelectPin}
        />
      </div>
    </section>
  );
}
