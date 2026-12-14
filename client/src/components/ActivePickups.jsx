import { api, STATUS_BADGE } from '../api.js';

const STEPS = ['reserved', 'picked_up', 'in_transit', 'delivered'];

export default function ActivePickups({
  reservations,
  statusFilter,
  onStatusFilterChange,
  onRefresh,
  showToast,
}) {
  async function handleTransition(id, nextStatus, pickupCode) {
    const body = {
      status: nextStatus,
      actor: 'Volunteer Coordinator',
    };
    if (nextStatus === 'picked_up' && pickupCode) {
      body.pickup_code = pickupCode;
    }
    try {
      await api(`/api/reservations/${encodeURIComponent(id)}/transition`, {
        method: 'POST',
        body: JSON.stringify(body),
      });
      showToast(`Status updated to ${nextStatus.replace('_', ' ')}`);
      onRefresh();
    } catch (err) {
      showToast(err.message);
    }
  }

  return (
    <section className="tab-panel active">
      <div className="panel-header spaced">
        <div>
          <h2>Active Pickups &amp; Delivery Tracking</h2>
          <p className="muted">
            Track claimed food through pickup verification, transit, and final
            NGO delivery.
          </p>
        </div>
        <select
          className="input"
          value={statusFilter}
          onChange={(e) => onStatusFilterChange(e.target.value)}
        >
          <option value="reserved,picked_up,in_transit">Active Only</option>
          <option value="all">All Reservations</option>
          <option value="delivered">Delivered</option>
          <option value="expired,cancelled">Expired / Cancelled</option>
        </select>
      </div>

      <div className="cards-stack">
        {reservations.length === 0 ? (
          <div className="empty-state">
            <strong>No reservations in this view</strong>
            <p>
              Claim a surplus food listing from Browse Nearby to start tracking
              pickup &amp; delivery.
            </p>
          </div>
        ) : (
          reservations.map((r) => {
            const currentIdx = STEPS.indexOf(r.status);
            return (
              <article key={r.id} className="donation-card">
                <div className="card-top">
                  <div>
                    <h3 className="card-title">{r.donation_title}</h3>
                    <div className="card-meta">
                      Claimed by <strong>{r.claimer_name}</strong> (
                      {r.claimer_type}) &middot; Pickup: {r.pickup_address}
                    </div>
                  </div>
                  <span className={`badge ${STATUS_BADGE[r.status] || ''}`}>
                    {r.status.replace('_', ' ')}
                  </span>
                </div>

                {currentIdx >= 0 && (
                  <div className="stepper">
                    {STEPS.map((st, idx) => {
                      const cls =
                        idx < currentIdx
                          ? 'done'
                          : idx === currentIdx
                            ? 'current'
                            : '';
                      return (
                        <span key={st} style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}>
                          {idx > 0 && <span className="step-arrow">&rarr;</span>}
                          <span className={`step-item ${cls}`}>
                            {st.replace('_', ' ')}
                          </span>
                        </span>
                      );
                    })}
                  </div>
                )}

                <div className="card-footer">
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '0.75rem',
                      flexWrap: 'wrap',
                    }}
                  >
                    <span>
                      <strong>
                        {r.claimed_quantity} {r.donation_unit}
                      </strong>
                    </span>
                    <span
                      className="pickup-code"
                      title="Share with donor at pickup"
                    >
                      Code: {r.pickup_code}
                    </span>
                    {r.notes && <span className="muted">{r.notes}</span>}
                  </div>

                  <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                    {r.status === 'reserved' && (
                      <>
                        <button
                          className="btn-primary"
                          type="button"
                          onClick={() =>
                            handleTransition(r.id, 'picked_up', r.pickup_code)
                          }
                        >
                          Confirm Pickup
                        </button>
                        <button
                          className="btn-danger"
                          type="button"
                          onClick={() => handleTransition(r.id, 'cancelled')}
                        >
                          Release Claim
                        </button>
                      </>
                    )}
                    {r.status === 'picked_up' && (
                      <>
                        <button
                          className="btn-primary"
                          type="button"
                          onClick={() => handleTransition(r.id, 'in_transit')}
                        >
                          Mark In Transit
                        </button>
                        <button
                          className="btn-ghost"
                          type="button"
                          onClick={() => handleTransition(r.id, 'delivered')}
                        >
                          Mark Delivered
                        </button>
                      </>
                    )}
                    {r.status === 'in_transit' && (
                      <button
                        className="btn-primary"
                        type="button"
                        onClick={() => handleTransition(r.id, 'delivered')}
                      >
                        Confirm Delivery
                      </button>
                    )}
                  </div>
                </div>
              </article>
            );
          })
        )}
      </div>
    </section>
  );
}
