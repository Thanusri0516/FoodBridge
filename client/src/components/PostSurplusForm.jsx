import { useEffect, useState } from 'react';
import { api } from '../api.js';

const HUBS = [
  { label: 'MG Road (12.9716, 77.5946)', lat: 12.9716, lng: 77.5946 },
  { label: 'Indiranagar (12.9784, 77.6408)', lat: 12.9784, lng: 77.6408 },
  { label: 'Koramangala (12.9352, 77.6245)', lat: 12.9352, lng: 77.6245 },
  { label: 'Malleswaram (13.0031, 77.5643)', lat: 13.0031, lng: 77.5643 },
  { label: 'Jayanagar (12.9299, 77.5824)', lat: 12.9299, lng: 77.5824 },
];

export default function PostSurplusForm({
  user,
  userLat,
  userLng,
  editingDonation,
  onCancelEdit,
  onCreated,
  onRequireAuth,
  showToast,
}) {
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('prepared_meals');
  const [donorType, setDonorType] = useState('restaurant');
  const [quantity, setQuantity] = useState(15);
  const [unit, setUnit] = useState('meals');
  const [dietary, setDietary] = useState(['vegetarian']);
  const [description, setDescription] = useState('');
  const [storageInstructions, setStorageInstructions] = useState('');
  const [prepTime, setPrepTime] = useState('');
  const [donorName, setDonorName] = useState(user?.organization_name || user?.name || '');
  const [donorContact, setDonorContact] = useState(user?.phone || '');
  const [pickupAddress, setPickupAddress] = useState(user?.address || '');
  const [pickupInstructions, setPickupInstructions] = useState('');
  const [lat, setLat] = useState(userLat ?? 12.9716);
  const [lng, setLng] = useState(userLng ?? 77.5946);
  const [locating, setLocating] = useState(false);
  const [selectedHours, setSelectedHours] = useState(2);
  const [customExpiry, setCustomExpiry] = useState('');
  const [feedback, setFeedback] = useState('');

  useEffect(() => {
    if (editingDonation) {
      setTitle(editingDonation.title || '');
      setCategory(editingDonation.category || 'prepared_meals');
      setDonorType(editingDonation.donor_type || 'restaurant');
      setQuantity(editingDonation.quantity || 10);
      setUnit(editingDonation.unit || 'meals');
      setDietary(editingDonation.dietary_tags || ['vegetarian']);
      setDescription(editingDonation.description || '');
      setStorageInstructions(editingDonation.storage_instructions || '');
      setDonorName(editingDonation.donor_name || '');
      setDonorContact(editingDonation.donor_contact || '');
      setPickupAddress(editingDonation.pickup_address || '');
      setPickupInstructions(editingDonation.pickup_instructions || '');
      setLat(editingDonation.lat ?? 12.9716);
      setLng(editingDonation.lng ?? 77.5946);
    } else if (user) {
      setDonorName((prev) => prev || user.organization_name || user.name || '');
      setDonorContact((prev) => prev || user.phone || '');
      setPickupAddress((prev) => prev || user.address || '');
    }
  }, [editingDonation, user]);

  if (!user || user.role !== 'donor') {
    return (
      <section className="tab-panel active">
        <div className="panel form-panel empty-state">
          <h2>Donor Access Required</h2>
          <p>
            Please sign in with a <strong>Donor</strong> account to post, edit,
            or manage surplus food donations.
          </p>
          <button
            type="button"
            className="btn-primary"
            style={{ marginTop: '0.75rem' }}
            onClick={onRequireAuth}
          >
            Sign In / Switch to Demo Donor
          </button>
        </div>
      </section>
    );
  }

  const matchingHub = HUBS.find(
    (h) => h.lat === Number(lat) && h.lng === Number(lng)
  );

  function toggleDietary(tag) {
    setDietary((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]
    );
  }

  function handleUseMyGps() {
    if (!navigator.geolocation) {
      showToast('Geolocation not supported by this browser');
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLat(Number(pos.coords.latitude.toFixed(4)));
        setLng(Number(pos.coords.longitude.toFixed(4)));
        setLocating(false);
        showToast('Pickup coordinates updated from GPS');
      },
      () => {
        setLocating(false);
        showToast('Unable to read GPS — enter coordinates manually or pick a hub');
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 }
    );
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setFeedback('');

    const expiresAt = customExpiry
      ? new Date(customExpiry).getTime()
      : Date.now() + selectedHours * 3600 * 1000;

    const preparationTime = prepTime ? new Date(prepTime).getTime() : Date.now();

    const payload = {
      title: title.trim(),
      category,
      donor_type: donorType,
      quantity: Number(quantity),
      unit,
      dietary_tags: dietary,
      description: description.trim(),
      storage_instructions: storageInstructions.trim(),
      preparation_time: preparationTime,
      donor_name: donorName.trim(),
      donor_contact: donorContact.trim(),
      pickup_address: pickupAddress.trim(),
      pickup_instructions: pickupInstructions.trim(),
      lat: Number(lat),
      lng: Number(lng),
      expires_at: expiresAt,
    };

    try {
      if (editingDonation) {
        await api(`/api/donations/${encodeURIComponent(editingDonation.id)}`, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        });
        showToast('Donation updated!');
        onCancelEdit?.();
      } else {
        await api('/api/donations', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        setTitle('');
        setDescription('');
        setStorageInstructions('');
        setPrepTime('');
        setPickupInstructions('');
        setCustomExpiry('');
        setFeedback('Surplus listing published!');
        showToast('Donation posted to nearby NGOs');
      }
      onCreated();
    } catch (err) {
      setFeedback(`Error: ${err.message}`);
    }
  }

  return (
    <section className="tab-panel active">
      <div className="panel form-panel">
        <div className="panel-header">
          <div>
            <h2>{editingDonation ? 'Edit Surplus Listing' : 'Post Surplus Food'}</h2>
            <p className="muted">
              Share available food with nearby NGOs and verified volunteers before
              it expires.
            </p>
          </div>
          {editingDonation && (
            <button type="button" className="btn-ghost" onClick={onCancelEdit}>
              Cancel Edit
            </button>
          )}
        </div>

        <form className="form-grid" onSubmit={handleSubmit}>
          <div className="field span-2">
            <label htmlFor="post-title">Food Name *</label>
            <input
              id="post-title"
              className="input"
              required
              placeholder="e.g., Fresh Vegetable Pulao Trays"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
          </div>

          <div className="field">
            <label htmlFor="post-category">Category *</label>
            <select
              id="post-category"
              className="input"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
            >
              <option value="prepared_meals">Prepared Meals</option>
              <option value="baked_goods">Baked Goods</option>
              <option value="produce">Fresh Produce</option>
              <option value="dairy_chilled">Dairy &amp; Chilled</option>
              <option value="packaged">Packaged Goods</option>
              <option value="beverages">Beverages</option>
            </select>
          </div>

          <div className="field">
            <label htmlFor="post-donor-type">Donor Type *</label>
            <select
              id="post-donor-type"
              className="input"
              value={donorType}
              onChange={(e) => setDonorType(e.target.value)}
            >
              <option value="restaurant">Restaurant / Cafe</option>
              <option value="bakery">Bakery</option>
              <option value="grocery">Grocery / Co-op</option>
              <option value="individual">Individual / Event</option>
            </select>
          </div>

          <div className="field">
            <label htmlFor="post-quantity">Quantity *</label>
            <input
              id="post-quantity"
              type="number"
              step="0.5"
              min="0.5"
              className="input"
              required
              value={quantity}
              onChange={(e) => setQuantity(e.target.value)}
            />
          </div>

          <div className="field">
            <label htmlFor="post-unit">Unit *</label>
            <select
              id="post-unit"
              className="input"
              value={unit}
              onChange={(e) => setUnit(e.target.value)}
            >
              <option value="meals">meals</option>
              <option value="kg">kg</option>
              <option value="loaves">loaves</option>
              <option value="boxes">boxes</option>
              <option value="packs">packs</option>
              <option value="trays">trays</option>
              <option value="liters">liters</option>
            </select>
          </div>

          <div className="field">
            <label htmlFor="post-prep-time">Preparation Time</label>
            <input
              id="post-prep-time"
              type="datetime-local"
              className="input"
              value={prepTime}
              onChange={(e) => setPrepTime(e.target.value)}
            />
          </div>

          <div className="field">
            <label htmlFor="post-storage">Storage Instructions</label>
            <input
              id="post-storage"
              className="input"
              placeholder="e.g., Keep refrigerated at 4°C"
              value={storageInstructions}
              onChange={(e) => setStorageInstructions(e.target.value)}
            />
          </div>

          <div className="field span-2">
            <label>Dietary Tags</label>
            <div className="checkbox-row">
              {['vegetarian', 'vegan', 'halal', 'gluten_free'].map((tag) => (
                <label key={tag} className="chip-check">
                  <input
                    type="checkbox"
                    checked={dietary.includes(tag)}
                    onChange={() => toggleDietary(tag)}
                  />
                  {tag.replace('_', '-')}
                </label>
              ))}
            </div>
          </div>

          <div className="field span-2">
            <label htmlFor="post-description">Description</label>
            <textarea
              id="post-description"
              className="input"
              rows="2"
              placeholder="Packaging details, allergens..."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>

          <div className="field">
            <label htmlFor="post-donor-name">Donor Name *</label>
            <input
              id="post-donor-name"
              className="input"
              required
              value={donorName}
              onChange={(e) => setDonorName(e.target.value)}
            />
          </div>

          <div className="field">
            <label htmlFor="post-donor-contact">Contact Phone</label>
            <input
              id="post-donor-contact"
              className="input"
              value={donorContact}
              onChange={(e) => setDonorContact(e.target.value)}
            />
          </div>

          <div className="field span-2">
            <label htmlFor="post-address">Pickup Address *</label>
            <input
              id="post-address"
              className="input"
              required
              placeholder="Street, building, landmark"
              value={pickupAddress}
              onChange={(e) => setPickupAddress(e.target.value)}
            />
          </div>

          <div className="field span-2">
            <label>Pickup Coordinates (Hub, GPS, or Custom) *</label>
            <div className="coords-row">
              <select
                className="input"
                value={matchingHub ? `${matchingHub.lat},${matchingHub.lng}` : 'custom'}
                onChange={(e) => {
                  if (e.target.value === 'custom') return;
                  const [la, ln] = e.target.value.split(',').map(Number);
                  setLat(la);
                  setLng(ln);
                }}
              >
                {!matchingHub && <option value="custom">Custom Coordinates</option>}
                {HUBS.map((h) => (
                  <option key={h.label} value={`${h.lat},${h.lng}`}>
                    {h.label}
                  </option>
                ))}
              </select>
              <input
                type="number"
                step="0.0001"
                className="input"
                required
                value={lat}
                onChange={(e) => setLat(e.target.value)}
                aria-label="Latitude"
              />
              <input
                type="number"
                step="0.0001"
                className="input"
                required
                value={lng}
                onChange={(e) => setLng(e.target.value)}
                aria-label="Longitude"
              />
              <button
                type="button"
                className="btn-ghost"
                disabled={locating}
                onClick={handleUseMyGps}
              >
                {locating ? 'Locating...' : 'Use My GPS'}
              </button>
            </div>
          </div>

          <div className="field span-2">
            <label htmlFor="post-instructions">Pickup Instructions</label>
            <input
              id="post-instructions"
              className="input"
              placeholder="e.g., Ask for kitchen manager at side door"
              value={pickupInstructions}
              onChange={(e) => setPickupInstructions(e.target.value)}
            />
          </div>

          <div className="field span-2">
            <label>Expires In *</label>
            <div className="expiry-presets">
              {[2, 4, 6, 12].map((hrs) => (
                <button
                  key={hrs}
                  type="button"
                  className={`btn-chip ${!customExpiry && selectedHours === hrs ? 'active' : ''}`}
                  onClick={() => {
                    setSelectedHours(hrs);
                    setCustomExpiry('');
                  }}
                >
                  {hrs} hours
                </button>
              ))}
              <input
                type="datetime-local"
                className="input"
                aria-label="Custom expiry date and time"
                value={customExpiry}
                onChange={(e) => setCustomExpiry(e.target.value)}
              />
            </div>
          </div>

          <div className="form-actions span-2">
            <button type="submit" className="btn-primary">
              {editingDonation ? 'Save Changes' : 'Publish Surplus Listing'}
            </button>
            <span className="form-feedback" role="status">
              {feedback}
            </span>
          </div>
        </form>
      </div>
    </section>
  );
}
