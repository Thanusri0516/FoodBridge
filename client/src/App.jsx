import { useCallback, useEffect, useRef, useState } from 'react';
import { api, getAuthToken, setAuthToken } from './api.js';
import LandingPage from './components/LandingPage.jsx';
import BrowseDonations from './components/BrowseDonations.jsx';
import PostSurplusForm from './components/PostSurplusForm.jsx';
import RoleDashboard from './components/RoleDashboard.jsx';
import ImpactDashboard from './components/ImpactDashboard.jsx';
import AuthModal from './components/AuthModal.jsx';
import { ClaimModal, TimelineModal } from './components/Modals.jsx';

const LOCATION_PRESETS = [
  { label: 'MG Road / Central', lat: 12.9716, lng: 77.5946 },
  { label: 'Indiranagar', lat: 12.9784, lng: 77.6408 },
  { label: 'Koramangala', lat: 12.9352, lng: 77.6245 },
  { label: 'Malleswaram', lat: 13.0031, lng: 77.5643 },
  { label: 'Jayanagar', lat: 12.9299, lng: 77.5824 },
];

export default function App() {
  const [tab, setTab] = useState('home');
  const [user, setUser] = useState(null);
  const [authOpen, setAuthOpen] = useState(false);
  const [userLat, setUserLat] = useState(12.9716);
  const [userLng, setUserLng] = useState(77.5946);
  const [locating, setLocating] = useState(false);
  const [filters, setFilters] = useState({
    q: '',
    category: 'all',
    maxExpiryHours: '',
    radiusKm: '10',
    sort: 'distance',
  });
  const [donations, setDonations] = useState([]);
  const [allDonations, setAllDonations] = useState([]);
  const [editingDonation, setEditingDonation] = useState(null);
  const [impact, setImpact] = useState(null);
  const [history, setHistory] = useState([]);
  const [historyStatus, setHistoryStatus] = useState('all');
  const [highlightedId, setHighlightedId] = useState(null);
  const [claimTarget, setClaimTarget] = useState(null);
  const [timelineDonation, setTimelineDonation] = useState(null);
  const [toast, setToast] = useState('');
  const [nowMs, setNowMs] = useState(() => Date.now());
  const toastTimerRef = useRef(null);

  const showToast = useCallback((msg) => {
    setToast(msg);
    clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToast(''), 3200);
  }, []);

  // Restore JWT session on boot
  useEffect(() => {
    if (!getAuthToken()) return;
    api('/api/auth/me')
      .then((res) => setUser(res.user))
      .catch(() => setAuthToken(''));
  }, []);

  const loadDonations = useCallback(async () => {
    const params = new URLSearchParams({
      status: 'available',
      lat: String(userLat),
      lng: String(userLng),
      sort: filters.sort,
    });
    if (filters.radiusKm) params.set('radiusKm', filters.radiusKm);
    if (filters.category !== 'all') params.set('category', filters.category);
    if (filters.maxExpiryHours) {
      params.set('maxExpiryHours', filters.maxExpiryHours);
    }
    if (filters.q.trim()) params.set('q', filters.q.trim());

    const [availRes, allRes] = await Promise.all([
      api(`/api/donations?${params.toString()}`),
      api('/api/donations?status=all&sort=newest'),
    ]);
    setDonations(availRes.donations);
    setAllDonations(allRes.donations);
  }, [userLat, userLng, filters]);

  const loadImpactAndHistory = useCallback(async () => {
    const [impactData, historyData] = await Promise.all([
      api('/api/impact'),
      api(`/api/donations?status=${encodeURIComponent(historyStatus)}&sort=newest`),
    ]);
    setImpact(impactData);
    setHistory(historyData.donations);
  }, [historyStatus]);

  useEffect(() => {
    loadDonations().catch(console.error);
  }, [loadDonations]);

  useEffect(() => {
    loadImpactAndHistory().catch(console.error);
  }, [loadImpactAndHistory]);

  useEffect(() => {
    const id = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    const es = new EventSource('/api/events');
    const refresh = () => {
      loadDonations().catch(() => {});
      loadImpactAndHistory().catch(() => {});
    };
    es.addEventListener('donation:created', refresh);
    es.addEventListener('donation:updated', refresh);
    es.addEventListener('expired', () => {
      showToast('Outdated food listings automatically expired');
      refresh();
    });
    return () => es.close();
  }, [loadDonations, loadImpactAndHistory, showToast]);

  async function handleViewTimeline(id) {
    const { donation } = await api(`/api/donations/${encodeURIComponent(id)}`);
    setTimelineDonation(donation);
  }

  async function handleSweepExpired() {
    const res = await api('/api/sweep-expired', { method: 'POST' });
    showToast(`Expiry sweep complete: ${res.expiredDonationIds.length} listings expired`);
    await Promise.all([loadImpactAndHistory(), loadDonations()]);
  }

  function handleGps() {
    if (!navigator.geolocation) {
      showToast('Geolocation is not supported by this browser');
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const la = Number(pos.coords.latitude.toFixed(4));
        const ln = Number(pos.coords.longitude.toFixed(4));
        setUserLat(la);
        setUserLng(ln);
        setLocating(false);
        showToast(`GPS location set (${la}, ${ln})`);
      },
      (err) => {
        setLocating(false);
        if (err.code === 1) {
          showToast('Location permission denied — allow location in browser settings');
        } else if (err.code === 3) {
          showToast('GPS request timed out — using selected hub');
        } else {
          showToast('Unable to read GPS location — using selected hub');
        }
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 }
    );
  }

  function handleLogout() {
    setAuthToken('');
    setUser(null);
    if (tab === 'post' || tab === 'dashboard') {
      setTab('home');
    }
    showToast('Signed out');
  }

  const isPreset = LOCATION_PRESETS.some(
    (p) => p.lat === userLat && p.lng === userLng
  );

  const activeDashboardCount = user
    ? allDonations.filter((d) =>
        user.role === 'donor'
          ? d.donor_id === user.id &&
            !['completed', 'expired', 'cancelled'].includes(d.status)
          : user.role === 'ngo'
            ? d.claimed_by_id === user.id &&
              !['completed', 'expired', 'cancelled'].includes(d.status)
            : d.status === 'claimed' ||
              (d.volunteer_id === user.id &&
                ['volunteer_assigned', 'picked_up'].includes(d.status))
      ).length
    : 0;

  return (
    <>
      <header className="topbar">
        <div className="topbar-inner">
          <div
            className="brand"
            style={{ cursor: 'pointer' }}
            onClick={() => setTab('home')}
          >
            <div className="brand-mark" aria-hidden="true">
              🍃
            </div>
            <div>
              <div className="brand-name">FoodBridge</div>
            </div>
          </div>

          <nav className="tabs" role="tablist" aria-label="Main navigation">
            <button
              className={`tab-btn ${tab === 'home' ? 'active' : ''}`}
              onClick={() => setTab('home')}
            >
              Home
            </button>
            <button
              className={`tab-btn ${tab === 'browse' ? 'active' : ''}`}
              onClick={() => setTab('browse')}
            >
              Browse Nearby
              <span className="tab-badge">{donations.length}</span>
            </button>
            {user?.role === 'donor' && (
              <button
                className={`tab-btn ${tab === 'post' ? 'active' : ''}`}
                onClick={() => {
                  setEditingDonation(null);
                  setTab('post');
                }}
              >
                Post Surplus
              </button>
            )}
            {user && (
              <button
                className={`tab-btn ${tab === 'dashboard' ? 'active' : ''}`}
                onClick={() => setTab('dashboard')}
              >
                {user.role === 'donor'
                  ? 'Donor Dashboard'
                  : user.role === 'ngo'
                    ? 'NGO Dashboard'
                    : 'Volunteer Dispatch'}
                {activeDashboardCount > 0 && (
                  <span className="tab-badge">{activeDashboardCount}</span>
                )}
              </button>
            )}
            <button
              className={`tab-btn ${tab === 'impact' ? 'active' : ''}`}
              onClick={() => setTab('impact')}
            >
              Impact &amp; History
            </button>
          </nav>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
            <div className="location-pill" title="Current pickup/discovery origin">
              <span className="loc-dot"></span>
              <select
                aria-label="Select neighborhood"
                value={`${userLat},${userLng}`}
                onChange={(e) => {
                  const [la, ln] = e.target.value.split(',').map(Number);
                  setUserLat(la);
                  setUserLng(ln);
                }}
              >
                {!isPreset && (
                  <option value={`${userLat},${userLng}`}>
                    GPS ({userLat.toFixed(4)}, {userLng.toFixed(4)})
                  </option>
                )}
                {LOCATION_PRESETS.map((p) => (
                  <option key={p.label} value={`${p.lat},${p.lng}`}>
                    {p.label}
                  </option>
                ))}
              </select>
              <button
                className="btn-gps"
                type="button"
                disabled={locating}
                onClick={handleGps}
              >
                {locating ? 'Locating...' : 'GPS'}
              </button>
            </div>

            {user ? (
              <div className="location-pill">
                <span style={{ fontSize: '0.78rem', fontWeight: 700 }}>
                  {user.name} ({user.role.toUpperCase()})
                </span>
                <button
                  type="button"
                  className="btn-ghost btn-xs"
                  onClick={handleLogout}
                >
                  Sign Out
                </button>
              </div>
            ) : (
              <button
                type="button"
                className="btn-primary"
                onClick={() => setAuthOpen(true)}
              >
                Sign In / Register
              </button>
            )}
          </div>
        </div>
      </header>

      <div className="ticker-bar" aria-hidden="true">
        <div className="ticker-track">
          <span>&bull; Live surplus food rescue</span>
          <span>&bull; Restaurants, bakeries &amp; individuals</span>
          <span>&bull; Claimed by verified NGOs &amp; volunteers</span>
          <span>&bull; You see exact quantities &amp; expiry</span>
          <span>&bull; Track pickup to delivery</span>
          <span>&bull; Auto-expiry protection</span>
          <span>&bull; Live surplus food rescue</span>
          <span>&bull; Restaurants, bakeries &amp; individuals</span>
          <span>&bull; Claimed by verified NGOs &amp; volunteers</span>
          <span>&bull; You see exact quantities &amp; expiry</span>
        </div>
      </div>

      <main className="container">
        {tab === 'home' && (
          <LandingPage
            user={user}
            donations={donations}
            impact={impact}
            nowMs={nowMs}
            onNavigate={setTab}
            onClaim={(d) => {
              if (!user || user.role !== 'ngo') {
                setAuthOpen(true);
              } else {
                setClaimTarget(d);
              }
            }}
          />
        )}

        {tab === 'browse' && (
          <BrowseDonations
            donations={donations}
            filters={filters}
            onFilterChange={(patch) => setFilters((f) => ({ ...f, ...patch }))}
            user={user}
            userLat={userLat}
            userLng={userLng}
            nowMs={nowMs}
            highlightedId={highlightedId}
            onSelectPin={(id) => {
              setHighlightedId(id);
              document
                .getElementById(`donation-${id}`)
                ?.scrollIntoView({ behavior: 'smooth', block: 'center' });
            }}
            onClaim={(d) => setClaimTarget(d)}
            onRequireAuth={() => setAuthOpen(true)}
            onViewTimeline={handleViewTimeline}
          />
        )}

        {tab === 'post' && (
          <PostSurplusForm
            user={user}
            userLat={userLat}
            userLng={userLng}
            editingDonation={editingDonation}
            onCancelEdit={() => {
              setEditingDonation(null);
              setTab('dashboard');
            }}
            onCreated={() => {
              loadDonations();
              loadImpactAndHistory();
            }}
            onRequireAuth={() => setAuthOpen(true)}
            showToast={showToast}
          />
        )}

        {tab === 'dashboard' && (
          <RoleDashboard
            user={user}
            donations={allDonations}
            nowMs={nowMs}
            onRefresh={() => {
              loadDonations();
              loadImpactAndHistory();
            }}
            onEditDonation={(d) => {
              setEditingDonation(d);
              setTab('post');
            }}
            onViewTimeline={handleViewTimeline}
            onRequireAuth={() => setAuthOpen(true)}
            showToast={showToast}
          />
        )}

        {tab === 'impact' && (
          <ImpactDashboard
            impact={impact}
            history={history}
            historyStatus={historyStatus}
            onHistoryStatusChange={setHistoryStatus}
            onSweepExpired={handleSweepExpired}
            onViewTimeline={handleViewTimeline}
            nowMs={nowMs}
          />
        )}
      </main>

      <AuthModal
        open={authOpen}
        onClose={() => setAuthOpen(false)}
        onAuthenticated={(u) => {
          setUser(u);
          if (u.role !== 'donor' && tab === 'post') {
            setTab('dashboard');
          }
        }}
        showToast={showToast}
      />

      <ClaimModal
        user={user}
        donation={claimTarget}
        onClose={() => setClaimTarget(null)}
        onClaimed={() => {
          loadDonations();
          loadImpactAndHistory();
        }}
        showToast={showToast}
      />

      <TimelineModal
        donation={timelineDonation}
        onClose={() => setTimelineDonation(null)}
      />

      {toast && (
        <div className="toast" role="status">
          {toast}
        </div>
      )}
    </>
  );
}
