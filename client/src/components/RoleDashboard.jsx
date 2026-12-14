import {
  api,
  formatCountdown,
  LIFECYCLE_STEPS,
  STATUS_BADGE,
} from '../api.js';

export default function RoleDashboard({
  user,
  donations,
  nowMs,
  onRefresh,
  onEditDonation,
  onViewTimeline,
  onRequireAuth,
  showToast,
}) {
  if (!user) {
    return (
      <section className="tab-panel active">
        <div className="panel form-panel empty-state">
          <h2>Role-Based Dashboard</h2>
          <p>
            Sign in as a <strong>Donor</strong>, <strong>NGO</strong>, or{' '}
            <strong>Volunteer</strong> to manage your donations, claims, and
            deliveries.
          </p>
          <button
            type="button"
            className="btn-primary"
            style={{ marginTop: '0.75rem' }}
            onClick={onRequireAuth}
          >
            Sign In / Register
          </button>
        </div>
      </section>
    );
  }

  async function handleAssignVolunteer(id) {
    try {
      await api(`/api/donations/${encodeURIComponent(id)}/assign-volunteer`, {
        method: 'POST',
        body: JSON.stringify({}),
      });
      showToast('Pickup accepted! Navigate to donor pickup location.');
      onRefresh();
    } catch (err) {
      showToast(err.message);
    }
  }

  async function handleTransition(id, status, extra = {}) {
    try {
      await api(`/api/donations/${encodeURIComponent(id)}/transition`, {
        method: 'POST',
        body: JSON.stringify({ status, ...extra }),
      });
      showToast(`Status updated to ${status.replace('_', ' ')}`);
      onRefresh();
    } catch (err) {
      showToast(err.message);
    }
  }

  async function handleCancel(id) {
    try {
      await api(`/api/donations/${encodeURIComponent(id)}/cancel`, {
        method: 'POST',
        body: JSON.stringify({ note: 'Cancelled by donor' }),
      });
      showToast('Donation cancelled');
      onRefresh();
    } catch (err) {
      showToast(err.message);
    }
  }

  // Filter items relevant to the signed-in user's role
  const myItems =
    user.role === 'donor'
      ? donations.filter((d) => d.donor_id === user.id)
      : user.role === 'ngo'
        ? donations.filter((d) => d.claimed_by_id === user.id)
        : donations.filter((d) => d.volunteer_id === user.id);

  const openPickupRequests =
    user.role === 'volunteer'
      ? donations.filter((d) => d.status === 'claimed')
      : [];

  function renderCard(d, isOpenRequest = false) {
    const currentIdx = LIFECYCLE_STEPS.indexOf(d.status);

    return (
      <article key={d.id} className="donation-card">
        <div className="card-top">
          <div>
            <h3 className="card-title">{d.title}</h3>
            <div className="card-meta">
              Donor: <strong>{d.donor_name}</strong> &middot; Pickup:{' '}
              {d.pickup_address}
            </div>
            {d.delivery_address && (
              <div className="card-meta">
                Delivery to: <strong>{d.claimed_by_name}</strong> &middot;{' '}
                {d.delivery_address}
              </div>
            )}
          </div>
          <div style={{ display: 'flex', gap: '0.4rem', alignItems: 'center' }}>
            <span className="badge">{formatCountdown(d.expires_at, nowMs)}</span>
            <span className={`badge ${STATUS_BADGE[d.status] || ''}`}>
              {d.status.replace('_', ' ')}
            </span>
          </div>
        </div>

        {currentIdx >= 0 && (
          <div className="stepper">
            {LIFECYCLE_STEPS.map((st, idx) => {
              const cls =
                idx < currentIdx ? 'done' : idx === currentIdx ? 'current' : '';
              return (
                <span
                  key={st}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.35rem',
                  }}
                >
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
                {d.quantity} {d.unit}
              </strong>
            </span>
            {d.pickup_code && (
              <span className="pickup-code">Code: {d.pickup_code}</span>
            )}
            {d.volunteer_name && (
              <span className="muted">Volunteer: {d.volunteer_name}</span>
            )}
          </div>

          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            <button
              type="button"
              className="btn-ghost btn-xs"
              onClick={() => onViewTimeline(d.id)}
            >
              Timeline
            </button>

            {user.role === 'donor' && d.status === 'available' && (
              <button
                type="button"
                className="btn-ghost btn-xs"
                onClick={() => onEditDonation(d)}
              >
                Edit
              </button>
            )}

            {user.role === 'donor' &&
              ['available', 'claimed'].includes(d.status) && (
                <button
                  type="button"
                  className="btn-danger"
                  onClick={() => handleCancel(d.id)}
                >
                  Cancel Donation
                </button>
              )}

            {user.role === 'volunteer' && isOpenRequest && (
              <button
                type="button"
                className="btn-primary"
                onClick={() => handleAssignVolunteer(d.id)}
              >
                Accept Pickup Request
              </button>
            )}

            {user.role === 'volunteer' &&
              !isOpenRequest &&
              d.status === 'volunteer_assigned' && (
                <>
                  <button
                    type="button"
                    className="btn-primary"
                    onClick={() =>
                      handleTransition(d.id, 'picked_up', {
                        pickup_code: d.pickup_code,
                      })
                    }
                  >
                    Mark Picked Up
                  </button>
                  <button
                    type="button"
                    className="btn-danger"
                    onClick={() => handleTransition(d.id, 'delivery_failed')}
                  >
                    Failed
                  </button>
                </>
              )}

            {user.role === 'volunteer' &&
              !isOpenRequest &&
              d.status === 'picked_up' && (
                <>
                  <button
                    type="button"
                    className="btn-primary"
                    onClick={() => handleTransition(d.id, 'delivered')}
                  >
                    Mark Delivered
                  </button>
                  <button
                    type="button"
                    className="btn-danger"
                    onClick={() => handleTransition(d.id, 'delivery_failed')}
                  >
                    Delivery Failed
                  </button>
                </>
              )}

            {user.role === 'ngo' && d.status === 'delivered' && (
              <button
                type="button"
                className="btn-primary"
                onClick={() => handleTransition(d.id, 'completed')}
              >
                Confirm Receipt
              </button>
            )}
          </div>
        </div>
      </article>
    );
  }

  return (
    <section className="tab-panel active">
      <div className="panel-header spaced">
        <div>
          <h2>
            {user.role === 'donor'
              ? 'Donor Dashboard — My Posted Donations'
              : user.role === 'ngo'
                ? 'NGO Dashboard — My Claimed Donations'
                : 'Volunteer Dashboard — Pickup & Delivery Dispatch'}
          </h2>
          <p className="muted">
            Signed in as <strong>{user.organization_name || user.name}</strong>{' '}
            ({user.role.toUpperCase()})
          </p>
        </div>
      </div>

      {user.role === 'volunteer' && (
        <div style={{ marginBottom: '1.75rem' }}>
          <h3 style={{ marginBottom: '0.75rem', color: 'var(--primary)' }}>
            Available Pickup Requests ({openPickupRequests.length})
          </h3>
          <div className="cards-stack">
            {openPickupRequests.length === 0 ? (
              <div className="empty-state">
                No claimed donations waiting for volunteer pickup right now.
              </div>
            ) : (
              openPickupRequests.map((d) => renderCard(d, true))
            )}
          </div>
        </div>
      )}

      <div>
        {user.role === 'volunteer' && (
          <h3 style={{ marginBottom: '0.75rem', color: 'var(--primary)' }}>
            My Assigned Pickups &amp; History ({myItems.length})
          </h3>
        )}
        <div className="cards-stack">
          {myItems.length === 0 ? (
            <div className="empty-state">
              <strong>No items in your dashboard yet</strong>
              <p>
                {user.role === 'donor'
                  ? 'Post surplus food from the Post Surplus tab.'
                  : user.role === 'ngo'
                    ? 'Claim available food from Browse Nearby.'
                    : 'Accept an available pickup request above.'}
              </p>
            </div>
          ) : (
            myItems.map((d) => renderCard(d, false))
          )}
        </div>
      </div>
    </section>
  );
}
