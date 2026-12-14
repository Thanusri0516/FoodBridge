import express from 'express';
import cors from 'cors';
import { existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { AppError, ValidationError } from '../domain/stateMachine.js';
import { sweepExpiredListings } from '../domain/expiry.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { loginUser, registerUser } from '../services/authService.js';
import {
  assignVolunteer,
  claimDonation,
  createDonation,
  getDonationById,
  listDonations,
  transitionDonationStatus,
  updateDonation,
} from '../services/donationService.js';
import { getImpactSummary } from '../services/impactService.js';

const __dirname = fileURLToPath(new URL('.', import.meta.url));
const DEFAULT_CLIENT_DIST = resolve(__dirname, '../../client/dist');

/**
 * Create the Express application for FoodBridge.
 * @param {{ clientDistDir?: string, nowFn?: () => number }} [options]
 */
export function createApp(options = {}) {
  const clientDistDir = options.clientDistDir ?? DEFAULT_CLIENT_DIST;
  const nowFn = options.nowFn ?? (() => Date.now());
  const sseClients = new Set();

  function broadcastEvent(eventName, payload = {}) {
    const data = `event: ${eventName}\ndata: ${JSON.stringify(payload)}\n\n`;
    for (const client of sseClients) {
      try {
        client.write(data);
      } catch {
        sseClients.delete(client);
      }
    }
  }

  const app = express();
  app.use(cors());
  app.use(express.json({ limit: '1mb' }));

  const asyncHandler = (fn) => (req, res, next) =>
    Promise.resolve(fn(req, res, next)).catch(next);

  // Server-Sent Events
  app.get('/api/events', (req, res) => {
    res.writeHead(200, {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache',
      Connection: 'keep-alive',
    });
    res.write(`event: connected\ndata: ${JSON.stringify({ ok: true })}\n\n`);
    sseClients.add(res);
    req.on('close', () => {
      sseClients.delete(res);
    });
  });

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', app: 'FoodBridge', stack: 'MERN', timestamp: nowFn() });
  });

  // Auth
  app.post(
    '/api/auth/register',
    asyncHandler(async (req, res) => {
      const result = await registerUser(req.body, nowFn());
      res.status(201).json(result);
    })
  );

  app.post(
    '/api/auth/login',
    asyncHandler(async (req, res) => {
      const result = await loginUser(req.body);
      res.json(result);
    })
  );

  app.get('/api/auth/me', requireAuth, (req, res) => {
    res.json({ user: req.user });
  });

  // Impact & Expiry
  app.get(
    '/api/impact',
    asyncHandler(async (_req, res) => {
      const impact = await getImpactSummary(nowFn());
      res.json(impact);
    })
  );

  app.post(
    '/api/sweep-expired',
    asyncHandler(async (_req, res) => {
      const result = await sweepExpiredListings(nowFn());
      if (result.expiredDonationIds.length > 0) {
        broadcastEvent('expired', result);
      }
      res.json(result);
    })
  );

  // Donations Discovery & Management
  app.get(
    '/api/donations',
    asyncHandler(async (req, res) => {
      const filters = {
        lat: req.query.lat,
        lng: req.query.lng,
        radiusKm: req.query.radiusKm,
        status: req.query.status ?? 'available',
        category: req.query.category,
        dietary: req.query.dietary,
        maxExpiryHours: req.query.maxExpiryHours,
        donor_id: req.query.donor_id,
        claimed_by_id: req.query.claimed_by_id,
        volunteer_id: req.query.volunteer_id,
        q: req.query.q,
        sort: req.query.sort,
      };
      const items = await listDonations(filters, nowFn());
      res.json({ donations: items, count: items.length });
    })
  );

  app.post(
    '/api/donations',
    requireAuth,
    requireRole('donor'),
    asyncHandler(async (req, res) => {
      const created = await createDonation(req.body, req.user, nowFn());
      broadcastEvent('donation:created', { id: created.id });
      res.status(201).json({ donation: created });
    })
  );

  app.get(
    '/api/donations/:id',
    asyncHandler(async (req, res) => {
      const donation = await getDonationById(req.params.id, nowFn());
      res.json({ donation });
    })
  );

  app.patch(
    '/api/donations/:id',
    requireAuth,
    requireRole('donor'),
    asyncHandler(async (req, res) => {
      const donation = await updateDonation(
        req.params.id,
        req.body,
        req.user,
        nowFn()
      );
      broadcastEvent('donation:updated', { id: donation.id });
      res.json({ donation });
    })
  );

  app.post(
    '/api/donations/:id/cancel',
    requireAuth,
    requireRole('donor'),
    asyncHandler(async (req, res) => {
      const donation = await transitionDonationStatus(
        req.params.id,
        'cancelled',
        req.user,
        req.body,
        nowFn()
      );
      broadcastEvent('donation:updated', { id: donation.id, status: 'cancelled' });
      res.json({ donation });
    })
  );

  // NGO Reservation
  app.post(
    '/api/donations/:id/claim',
    requireAuth,
    requireRole('ngo'),
    asyncHandler(async (req, res) => {
      const donation = await claimDonation(
        req.params.id,
        req.user,
        req.body,
        nowFn()
      );
      broadcastEvent('donation:updated', { id: donation.id, status: 'claimed' });
      res.json({ donation });
    })
  );

  // Volunteer Pickup Acceptance
  app.post(
    '/api/donations/:id/assign-volunteer',
    requireAuth,
    requireRole('volunteer'),
    asyncHandler(async (req, res) => {
      const donation = await assignVolunteer(
        req.params.id,
        req.user,
        req.body,
        nowFn()
      );
      broadcastEvent('donation:updated', {
        id: donation.id,
        status: 'volunteer_assigned',
      });
      res.json({ donation });
    })
  );

  // Lifecycle Transitions (picked_up, delivered, completed, delivery_failed)
  app.post(
    '/api/donations/:id/transition',
    requireAuth,
    asyncHandler(async (req, res) => {
      const toStatus = req.body?.status;
      if (!toStatus) {
        throw new ValidationError('Target status is required');
      }
      const donation = await transitionDonationStatus(
        req.params.id,
        toStatus,
        req.user,
        req.body,
        nowFn()
      );
      broadcastEvent('donation:updated', { id: donation.id, status: donation.status });
      res.json({ donation });
    })
  );

  // Serve built React SPA if client/dist exists
  if (existsSync(clientDistDir)) {
    app.use(express.static(clientDistDir));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api/')) {
        return next();
      }
      return res.sendFile(join(clientDistDir, 'index.html'));
    });
  }

  app.use('/api', (req, res) => {
    res.status(404).json({
      error: {
        code: 'NOT_FOUND',
        message: `Route not found: ${req.method} ${req.originalUrl}`,
      },
    });
  });

  app.use((err, _req, res, _next) => {
    if (err instanceof AppError) {
      return res.status(err.statusCode).json({
        error: { code: err.code, message: err.message },
      });
    }
    if (err?.type === 'entity.parse.failed') {
      return res.status(400).json({
        error: { code: 'VALIDATION_ERROR', message: 'Invalid JSON request body' },
      });
    }
    console.error('[express] Unexpected error:', err);
    return res.status(500).json({
      error: { code: 'INTERNAL_ERROR', message: 'Internal server error' },
    });
  });

  return { app, broadcastEvent };
}
