import { formatCountdown } from '../api.js';

const CATEGORY_EMOJI = {
  prepared_meals: '🍛',
  baked_goods: '🥐',
  produce: '🥬',
  dairy_chilled: '🧀',
  packaged: '📦',
  beverages: '🥤',
};

export default function LandingPage({
  user,
  donations,
  impact,
  nowMs,
  onNavigate,
  onClaim,
}) {
  const topDonations = donations.slice(0, 3);
  const urgent = donations[0] || null;
  const mealsRescued = impact?.meals_rescued ?? 125;
  const kgSaved = impact?.kg_rescued ?? 53;
  const co2Saved = impact?.co2e_avoided_kg ?? 132.5;

  return (
    <section className="landing-hero">
      <div className="landing-left">
        <div className="hero-pill">
          <span className="hero-pill-dot"></span>
          Live Food Rescue Network &middot; Bangalore
        </div>

        <h1 className="hero-title">
          Good food.
          <br />
          <em className="hero-title-accent">Shared nearby.</em>
          <br />
          Zero waste.
        </h1>

        <p className="hero-copy">
          Restaurants, bakeries, and community hosts often have surplus food
          left at the end of service. On <strong>FoodBridge</strong>, nearby
          NGOs and volunteers see{' '}
          <strong>exact quantities, expiry, and pickup distance</strong> — and
          reserve every meal atomically before it goes to waste.
        </p>

        <div className="hero-stats">
          <div className="hero-stat">
            <div className="hero-stat-value">{mealsRescued}+</div>
            <div className="hero-stat-label">
              Meals rescued
              <br />
              &amp; delivered
            </div>
          </div>
          <div className="hero-stat">
            <div className="hero-stat-value hero-stat-gold">
              {donations.length}
            </div>
            <div className="hero-stat-label">
              Surplus batches
              <br />
              open nearby
            </div>
          </div>
          <div className="hero-stat">
            <div className="hero-stat-value">{co2Saved}kg</div>
            <div className="hero-stat-label">
              CO&#8322;e emissions
              <br />
              prevented
            </div>
          </div>
        </div>

        <div className="hero-actions">
          <button
            type="button"
            className="btn-hero-primary"
            onClick={() => onNavigate('browse')}
          >
            Browse Nearby Surplus &rarr;
          </button>
          <button
            type="button"
            className="btn-hero-secondary"
            onClick={() =>
              onNavigate(
                user && user.role !== 'donor' ? 'dashboard' : 'post'
              )
            }
          >
            {user && user.role !== 'donor'
              ? 'Open My Dashboard'
              : 'Post Surplus Food'}
          </button>
          <span className="hero-note">
            Free for NGOs &amp; donors &middot; Instant pickup codes
          </span>
        </div>
      </div>

      <div className="landing-right">
        {urgent && (
          <div
            className="float-card-urgent"
            onClick={() => onClaim(urgent)}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => e.key === 'Enter' && onClaim(urgent)}
          >
            <div className="float-urgent-top">
              🔥 ENDING SOON &middot; {urgent.donor_name}
            </div>
            <div className="float-urgent-qty">
              {urgent.quantity} {urgent.unit}{' '}
              <span>{urgent.distance_km?.toFixed(1) ?? '0.8'} km</span>
            </div>
            <div className="float-urgent-sub">{urgent.title}</div>
          </div>
        )}

        <div className="phone-mockup">
          <div className="phone-header">
            <div className="phone-brand">FoodBridge</div>
            <div className="phone-sub">Rescue surplus food nearby</div>
          </div>

          <div
            className="phone-search"
            onClick={() => onNavigate('browse')}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => e.key === 'Enter' && onNavigate('browse')}
          >
            <span>🔍</span> Search bakeries, meals, NGOs...
          </div>

          <div className="phone-section-label">🔥 ENDING SOON</div>

          <div className="phone-list">
            {topDonations.length === 0 ? (
              <div className="phone-empty">
                No open listings in current radius
              </div>
            ) : (
              topDonations.map((d) => (
                <div
                  key={d.id}
                  className="phone-item"
                  onClick={() => onClaim(d)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => e.key === 'Enter' && onClaim(d)}
                >
                  <div className="phone-thumb">
                    <span className="phone-thumb-tag">
                      {d.distance_km !== null
                        ? `${d.distance_km.toFixed(1)}km`
                        : 'LIVE'}
                    </span>
                    <span className="phone-emoji">
                      {CATEGORY_EMOJI[d.category] || '🥗'}
                    </span>
                  </div>
                  <div className="phone-item-body">
                    <div className="phone-item-title">{d.title}</div>
                    <div className="phone-item-meta">{d.donor_name}</div>
                    <div className="phone-item-time">
                      🕒 {formatCountdown(d.expires_at, nowMs)}
                    </div>
                  </div>
                  <div className="phone-item-qty">
                    <strong>
                      {d.quantity} {d.unit}
                    </strong>
                    <span>Claim</span>
                  </div>
                </div>
              ))
            )}
          </div>

          <div className="phone-bottom-nav">
            <button type="button" onClick={() => onNavigate('home')}>
              <span>🏠</span>Home
            </button>
            <button type="button" onClick={() => onNavigate('browse')}>
              <span>🧭</span>Nearby
            </button>
            <button type="button" onClick={() => onNavigate('pickups')}>
              <span>🚚</span>Pickups
            </button>
            <button type="button" onClick={() => onNavigate('impact')}>
              <span>📊</span>Impact
            </button>
          </div>
        </div>

        <div className="float-card-impact">
          <span>🌍</span>
          <div>
            <strong>{kgSaved} kg</strong> food rescued
            <br />
            across the network
          </div>
        </div>
      </div>
    </section>
  );
}
