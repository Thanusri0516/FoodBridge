import {
  CATEGORY_LABELS,
  formatCountdown,
  formatTime,
  STATUS_BADGE,
} from '../api.js';

export default function ImpactDashboard({
  impact,
  history,
  historyStatus,
  onHistoryStatusChange,
  onSweepExpired,
  onViewTimeline,
  nowMs,
}) {
  const maxMeals = impact
    ? Math.max(
        1,
        ...impact.category_breakdown.map(
          (c) => Number(c.delivered_meals) || 0
        )
      )
    : 1;

  const monthlyTrends = impact?.monthly_trends || [];
  const maxMonthlyTotal = Math.max(
    1,
    ...monthlyTrends.map((m) => m.total_donations || 0)
  );

  return (
    <section className="tab-panel active">
      <div className="panel-header spaced">
        <div>
          <h2>Impact Dashboard &amp; Donation History</h2>
          <p className="muted">
            Real-time rescue metrics, monthly trends, participating users, and
            immutable status audit trail.
          </p>
        </div>
        <button className="btn-ghost" type="button" onClick={onSweepExpired}>
          Run Expiry Sweep
        </button>
      </div>

      {impact && (
        <>
          <div className="kpi-grid">
            <div className="kpi-card">
              <div className="kpi-label">Meals Rescued</div>
              <div className="kpi-value">{impact.meals_rescued}</div>
              <div className="kpi-sub">
                Across {impact.delivered_count} completed deliveries
              </div>
            </div>
            <div className="kpi-card">
              <div className="kpi-label">Surplus Food Saved</div>
              <div className="kpi-value">{impact.kg_rescued} kg</div>
              <div className="kpi-sub">
                {impact.active_available_count} listings open now
              </div>
            </div>
            <div className="kpi-card">
              <div className="kpi-label">CO₂e Emissions Avoided</div>
              <div className="kpi-value">{impact.co2e_avoided_kg} kg</div>
              <div className="kpi-sub">
                {impact.rescue_rate_pct}% rescue success rate
              </div>
            </div>
            <div className="kpi-card">
              <div className="kpi-label">Participating Users</div>
              <div className="kpi-value">
                {impact.participating_users?.total ?? 0}
              </div>
              <div className="kpi-sub">
                {impact.participating_users?.donor ?? 0} Donors &middot;{' '}
                {impact.participating_users?.ngo ?? 0} NGOs &middot;{' '}
                {impact.participating_users?.volunteer ?? 0} Volunteers
              </div>
            </div>
          </div>

          <div className="panel" style={{ marginBottom: '1.25rem' }}>
            <div className="panel-header">
              <div>
                <h3>Monthly Donation Trends (6 Months)</h3>
                <p className="muted">
                  Total donations posted vs. completed food rescues
                </p>
              </div>
            </div>
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: `repeat(${Math.max(1, monthlyTrends.length)}, 1fr)`,
                gap: '0.75rem',
                alignItems: 'end',
                height: '170px',
                paddingTop: '1rem',
              }}
            >
              {monthlyTrends.map((m) => {
                const totalH = Math.round(
                  (m.total_donations / maxMonthlyTotal) * 110
                );
                const compH = Math.round(
                  (m.completed_donations / maxMonthlyTotal) * 110
                );
                return (
                  <div
                    key={m.month}
                    style={{
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      gap: '0.35rem',
                    }}
                  >
                    <div
                      style={{
                        fontSize: '0.72rem',
                        color: 'var(--muted)',
                        fontWeight: 600,
                      }}
                    >
                      {m.completed_donations}/{m.total_donations}
                    </div>
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'flex-end',
                        gap: '4px',
                        height: '115px',
                      }}
                    >
                      <div
                        title={`Total: ${m.total_donations}`}
                        style={{
                          width: '18px',
                          height: `${Math.max(4, totalH)}px`,
                          background: 'var(--gold)',
                          borderRadius: '6px 6px 2px 2px',
                        }}
                      />
                      <div
                        title={`Completed: ${m.completed_donations}`}
                        style={{
                          width: '18px',
                          height: `${Math.max(4, compH)}px`,
                          background: 'var(--primary)',
                          borderRadius: '6px 6px 2px 2px',
                        }}
                      />
                    </div>
                    <div
                      style={{
                        fontSize: '0.75rem',
                        fontWeight: 600,
                        color: 'var(--text)',
                      }}
                    >
                      {m.label}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="impact-split">
            <div className="panel">
              <h3>Rescued Volume by Category</h3>
              <div className="breakdown-list">
                {impact.category_breakdown.map((c) => {
                  const pct = Math.round(
                    ((Number(c.delivered_meals) || 0) / maxMeals) * 100
                  );
                  return (
                    <div key={c.category} className="bar-row">
                      <div className="bar-meta">
                        <span>
                          {CATEGORY_LABELS[c.category] || c.category} (
                          {c.listing_count} listings)
                        </span>
                        <span>
                          {Math.round(c.delivered_meals)} meals &middot;{' '}
                          {Math.round(c.delivered_kg * 10) / 10} kg
                        </span>
                      </div>
                      <div className="bar-track">
                        <div
                          className="bar-fill"
                          style={{ width: `${pct}%` }}
                        ></div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="panel">
              <h3>Recent System &amp; Delivery Events</h3>
              <div className="events-feed">
                {impact.recent_events.map((ev) => (
                  <div key={ev.id} className="event-row">
                    <div>
                      <strong>{ev.entity_type}</strong> &rarr;{' '}
                      <span
                        className={`badge ${STATUS_BADGE[ev.to_status] || ''}`}
                      >
                        {ev.to_status}
                      </span>{' '}
                      <span className="muted">{ev.note}</span>
                    </div>
                    <span className="muted">{formatTime(ev.created_at)}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </>
      )}

      <div className="panel history-panel">
        <div className="panel-header spaced">
          <h3>Complete Donation Ledger</h3>
          <select
            className="input"
            value={historyStatus}
            onChange={(e) => onHistoryStatusChange(e.target.value)}
          >
            <option value="all">All Statuses</option>
            <option value="available">Available</option>
            <option value="claimed">Claimed</option>
            <option value="volunteer_assigned">Volunteer Assigned</option>
            <option value="picked_up">Picked Up</option>
            <option value="delivered">Delivered</option>
            <option value="completed">Completed</option>
            <option value="expired">Expired</option>
            <option value="cancelled">Cancelled</option>
            <option value="delivery_failed">Delivery Failed</option>
          </select>
        </div>

        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Food Listing</th>
                <th>Donor</th>
                <th>Quantity</th>
                <th>Status</th>
                <th>Expiry</th>
                <th>Audit</th>
              </tr>
            </thead>
            <tbody>
              {history.map((d) => (
                <tr key={d.id}>
                  <td>
                    <strong>{d.title}</strong>
                    <br />
                    <span className="muted">{d.pickup_address}</span>
                  </td>
                  <td>{d.donor_name}</td>
                  <td>
                    {d.quantity} {d.unit}
                  </td>
                  <td>
                    <span className={`badge ${STATUS_BADGE[d.status] || ''}`}>
                      {d.status.replace('_', ' ')}
                    </span>
                  </td>
                  <td>{formatCountdown(d.expires_at, nowMs)}</td>
                  <td>
                    <button
                      className="btn-ghost btn-xs"
                      type="button"
                      onClick={() => onViewTimeline(d.id)}
                    >
                      Timeline
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}
