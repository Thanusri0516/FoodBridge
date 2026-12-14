import { useState } from 'react';
import { api, setAuthToken } from '../api.js';

export default function AuthModal({ open, onClose, onAuthenticated, showToast }) {
  const [mode, setMode] = useState('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState('ngo');
  const [organizationName, setOrganizationName] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  if (!open) return null;

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const endpoint =
        mode === 'login' ? '/api/auth/login' : '/api/auth/register';
      const body =
        mode === 'login'
          ? { email, password }
          : {
              name,
              email,
              password,
              role,
              organization_name: organizationName || name,
              phone,
              address,
            };

      const res = await api(endpoint, {
        method: 'POST',
        body: JSON.stringify(body),
      });
      setAuthToken(res.token);
      onAuthenticated(res.user);
      showToast(`Signed in as ${res.user.name} (${res.user.role.toUpperCase()})`);
      onClose();
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  async function handleDemoLogin(demoEmail) {
    setError('');
    setLoading(true);
    try {
      const res = await api('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email: demoEmail, password: 'password123' }),
      });
      setAuthToken(res.token);
      onAuthenticated(res.user);
      showToast(`Signed in as ${res.user.name} (${res.user.role.toUpperCase()})`);
      onClose();
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true">
      <div className="modal-card">
        <div className="modal-header">
          <h3>{mode === 'login' ? 'Sign In to FoodBridge' : 'Create FoodBridge Account'}</h3>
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
          <div style={{ fontWeight: 700, marginBottom: '0.45rem' }}>
            Quick Demo Accounts (password123):
          </div>
          <div style={{ display: 'flex', gap: '0.45rem', flexWrap: 'wrap' }}>
            <button
              type="button"
              className="btn-ghost btn-xs"
              disabled={loading}
              onClick={() => handleDemoLogin('donor@foodbridge.org')}
            >
              Demo Donor
            </button>
            <button
              type="button"
              className="btn-ghost btn-xs"
              disabled={loading}
              onClick={() => handleDemoLogin('ngo@foodbridge.org')}
            >
              Demo NGO
            </button>
            <button
              type="button"
              className="btn-ghost btn-xs"
              disabled={loading}
              onClick={() => handleDemoLogin('volunteer@foodbridge.org')}
            >
              Demo Volunteer
            </button>
          </div>
        </div>

        <form className="form-grid" onSubmit={handleSubmit}>
          {mode === 'register' && (
            <>
              <div className="field">
                <label>Full Name *</label>
                <input
                  className="input"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g., Priya Sharma"
                />
              </div>
              <div className="field">
                <label>Role *</label>
                <select
                  className="input"
                  value={role}
                  onChange={(e) => setRole(e.target.value)}
                >
                  <option value="donor">Donor (Restaurant / Bakery / Individual)</option>
                  <option value="ngo">NGO / Shelter</option>
                  <option value="volunteer">Volunteer Driver</option>
                </select>
              </div>
              <div className="field">
                <label>Organization Name</label>
                <input
                  className="input"
                  value={organizationName}
                  onChange={(e) => setOrganizationName(e.target.value)}
                  placeholder="Bakery or NGO name"
                />
              </div>
              <div className="field">
                <label>Phone</label>
                <input
                  className="input"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+91-98450-00000"
                />
              </div>
              <div className="field span-2">
                <label>Address (Pickup or Delivery Location)</label>
                <input
                  className="input"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="Street, neighborhood, city"
                />
              </div>
            </>
          )}

          <div className="field">
            <label>Email *</label>
            <input
              type="email"
              className="input"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.org"
            />
          </div>
          <div className="field">
            <label>Password *</label>
            <input
              type="password"
              className="input"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Min 6 characters"
            />
          </div>

          <div className="form-actions span-2" style={{ justifyContent: 'space-between' }}>
            <button type="submit" className="btn-primary" disabled={loading}>
              {loading
                ? 'Please wait...'
                : mode === 'login'
                  ? 'Sign In'
                  : 'Register Account'}
            </button>
            <button
              type="button"
              className="btn-ghost btn-xs"
              onClick={() => {
                setMode(mode === 'login' ? 'register' : 'login');
                setError('');
              }}
            >
              {mode === 'login' ? 'Need an account? Register' : 'Already have an account? Sign In'}
            </button>
          </div>
          {error && <div className="form-error span-2">{error}</div>}
        </form>
      </div>
    </div>
  );
}
