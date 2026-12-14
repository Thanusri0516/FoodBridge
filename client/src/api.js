export const CATEGORY_LABELS = {
  prepared_meals: 'Prepared Meals',
  baked_goods: 'Baked Goods',
  produce: 'Fresh Produce',
  dairy_chilled: 'Dairy & Chilled',
  packaged: 'Packaged Goods',
  beverages: 'Beverages',
};

export const STATUS_BADGE = {
  available: 'badge-green',
  claimed: 'badge-blue',
  volunteer_assigned: 'badge-blue',
  picked_up: 'badge-amber',
  delivered: 'badge-amber',
  completed: 'badge-green',
  expired: 'badge-red',
  cancelled: 'badge-red',
  delivery_failed: 'badge-red',
};

export const LIFECYCLE_STEPS = [
  'available',
  'claimed',
  'volunteer_assigned',
  'picked_up',
  'delivered',
  'completed',
];

const TOKEN_KEY = 'foodbridge_jwt';

export function getAuthToken() {
  return localStorage.getItem(TOKEN_KEY) || '';
}

export function setAuthToken(token) {
  if (token) {
    localStorage.setItem(TOKEN_KEY, token);
  } else {
    localStorage.removeItem(TOKEN_KEY);
  }
}

export function formatCountdown(expiresAt, nowMs = Date.now()) {
  const diff = expiresAt - nowMs;
  if (diff <= 0) return 'Expired';
  const totalSec = Math.floor(diff / 1000);
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  if (h >= 1) return `${h}h ${m}m left`;
  if (m >= 1) return `${m}m ${s}s left`;
  return `${s}s left`;
}

export function formatTime(ts) {
  if (!ts) return '—';
  return new Date(ts).toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
  });
}

export async function api(path, options = {}) {
  const token = getAuthToken();
  const headers = {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(options.headers || {}),
  };
  const res = await fetch(path, {
    ...options,
    headers,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.error?.message || `Request failed (${res.status})`);
  }
  return data;
}
