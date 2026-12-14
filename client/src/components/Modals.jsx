import { useEffect, useState } from 'react';
import { api, formatCountdown, formatTime } from '../api.js';

export function ClaimModal({ user, donation, onClose, onClaimed, showToast }) {
  const [org, setOrg] = useState(
    user?.organization_name || user?.name || 'Akshaya Outreach Trust'
  );
  const [deliveryAddress, setDeliveryAddress] = useState(
    user?.address || '42 Jayanagar 3rd Block Shelter, Bengaluru'
  );
  const [contact, setContact] = useState(user?.phone || '');
  const [error, setError] = useState('');

  useEffect(() => {
    if (donation) {
      setError('');
    }
    if (user) {
      setOrg(user.organization_name || user.name || '');
      setDeliveryAddress(user.address || '');
      setContact(user.phone || '');
    }
  }, [donation, user]);

  if (!donation) return null;

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    try {
      const res = await api(
        `/api/donations/${encodeURIComponent(donation.id)}/claim`,
        {
          method: 'POST',
          body: JSON.stringify({
            claimer_name: org.trim(),
            delivery_address: deliveryAddress.trim(),
            claimer_contact: contact.trim(),
          }),
        }
      );
      showToast(`Claimed! Pickup Code: ${res.donation.pickup_code}`);
      onClaimed();
      onClose();
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true">
      <div className="modal-card">
        <div className="modal-header">
          <h3>Claim Surplus Food (NGO)</h3>
          <button
            className="btn-icon"
            type="button"
            onClick={onClose}
            aria-label="Close"
          >
            &times;
          </button>
        </div>

        <div className="modal-summary">
          <strong>{donation.title}</strong>
          <br />
          Donor: {donation.donor_name} &middot; {donation.pickup_address}
          <br />
          Quantity:{' '}
          <strong>
            {donation.quantity} {donation.unit}
          </strong>{' '}
          &middot; Expires: {formatCountdown(donation.expires_at)}
        </div>

        <form className="form-grid" onSubmit={handleSubmit}>
          <div className="field span-2">
            <label>NGO / Shelter Name *</label>
            <input
              className="input"
              required
              value={org}
              onChange={(e) => setOrg(e.target.value)}
            />
          </div>
          <div className="field span-2">
            <label>Delivery Address (for Volunteer) *</label>
            <input
              className="input"
              required
              placeholder="Where should the volunteer deliver this food?"
              value={deliveryAddress}
              onChange={(e) => setDeliveryAddress(e.target.value)}
            />
          </div>
          <div className="field span-2">
            <label>Contact Phone</label>
            <input
              className="input"
              placeholder="+91-99001-00000"
              value={contact}
              onChange={(e) => setContact(e.target.value)}
            />
          </div>
          <div className="form-actions span-2">
            <button type="submit" className="btn-primary">
              Confirm Atomic Reservation
            </button>
            {error && <span className="form-error">{error}</span>}
          </div>
        </form>
      </div>
    </div>
  );
}

export function TimelineModal({ donation, onClose }) {
  if (!donation) return null;

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true">
      <div className="modal-card">
        <div className="modal-header">
          <h3>Donation Audit Timeline</h3>
          <button
            className="btn-icon"
            type="button"
            onClick={onClose}
            aria-label="Close"
          >
            &times;
          </button>
        </div>

        <div className="modal-summary">
          <strong>{donation.title}</strong> ({donation.quantity}{' '}
          {donation.unit})
          <br />
          Status: <strong>{donation.status}</strong> &middot; Donor:{' '}
          {donation.donor_name}
          {donation.storage_instructions && (
            <>
              <br />
              Storage: {donation.storage_instructions}
            </>
          )}
          {donation.pickup_instructions && (
            <>
              <br />
              Instructions: {donation.pickup_instructions}
            </>
          )}
        </div>

        <div className="events-feed">
          {(donation.events || []).map((ev) => (
            <div key={ev.id} className="event-row">
              <div>
                <strong>{ev.entity_type}</strong>:{' '}
                {ev.from_status ? `${ev.from_status} → ` : ''}
                <strong>{ev.to_status}</strong>
                <div className="muted">
                  {ev.actor} &middot; {ev.note}
                </div>
              </div>
              <span className="muted">{formatTime(ev.created_at)}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
