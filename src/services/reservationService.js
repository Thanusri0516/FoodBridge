import { randomInt, randomUUID } from 'node:crypto';
import { sweepExpiredListings } from '../domain/expiry.js';
import {
  assertReservationTransition,
  ConflictError,
  NotFoundError,
  ValidationError,
} from '../domain/stateMachine.js';
import { Donation } from '../models/Donation.js';
import { Reservation } from '../models/Reservation.js';
import { StatusEvent } from '../models/StatusEvent.js';

export const VALID_CLAIMER_TYPES = ['ngo', 'volunteer'];

function generatePickupCode() {
  return `NB-${randomInt(1000, 9999)}`;
}

/**
 * Atomically claim/reserve a surplus food donation (full or partial quantity).
 * Uses MongoDB conditional findOneAndUpdate to prevent double-booking race conditions.
 *
 * @param {string} donationId
 * @param {object} payload
 * @param {number} [nowMs]
 */
export async function claimDonation(donationId, payload, nowMs = Date.now()) {
  if (!payload || typeof payload !== 'object') {
    throw new ValidationError('Request body must be a JSON object');
  }

  const claimerName = String(payload.claimer_name ?? '').trim();
  const claimerType = String(payload.claimer_type ?? 'ngo').trim();
  const claimerContact = String(payload.claimer_contact ?? '').trim();
  const notes = String(payload.notes ?? '').trim();

  if (!claimerName) {
    throw new ValidationError('claimer_name is required');
  }
  if (!VALID_CLAIMER_TYPES.includes(claimerType)) {
    throw new ValidationError(
      `Invalid claimer_type. Must be one of: ${VALID_CLAIMER_TYPES.join(', ')}`
    );
  }

  await sweepExpiredListings(nowMs);

  const existing = await Donation.findById(donationId).lean();
  if (!existing) {
    throw new NotFoundError(`Donation '${donationId}' not found`);
  }
  if (existing.expires_at <= nowMs || existing.status === 'expired') {
    throw new ConflictError('Donation has expired and cannot be claimed');
  }
  if (existing.status !== 'available' || existing.remaining_quantity <= 0) {
    throw new ConflictError(
      `Donation is not available for reservation (current status: '${existing.status}')`
    );
  }

  const requestedQty =
    payload.claimed_quantity !== undefined && payload.claimed_quantity !== null
      ? Number(payload.claimed_quantity)
      : existing.remaining_quantity;

  if (!Number.isFinite(requestedQty) || requestedQty <= 0) {
    throw new ValidationError('claimed_quantity must be a positive number');
  }
  if (requestedQty > existing.remaining_quantity) {
    throw new ConflictError(
      `Requested quantity (${requestedQty}) exceeds remaining quantity (${existing.remaining_quantity} ${existing.unit})`
    );
  }

  // Atomic conditional decrement in MongoDB
  const updatedDonation = await Donation.findOneAndUpdate(
    {
      _id: donationId,
      status: 'available',
      expires_at: { $gt: nowMs },
      remaining_quantity: { $gte: requestedQty },
    },
    {
      $inc: { remaining_quantity: -requestedQty },
      $set: { updated_at: nowMs },
    },
    { new: true }
  );

  if (!updatedDonation) {
    throw new ConflictError(
      'Donation was just claimed or expired by another request'
    );
  }

  const roundedRemaining =
    Math.round(updatedDonation.remaining_quantity * 1000) / 1000;
  if (roundedRemaining <= 0) {
    await Donation.updateOne(
      { _id: donationId, remaining_quantity: { $lte: 0.0001 } },
      { $set: { remaining_quantity: 0, status: 'reserved', updated_at: nowMs } }
    );
    await StatusEvent.create({
      _id: randomUUID(),
      entity_type: 'donation',
      entity_id: donationId,
      from_status: 'available',
      to_status: 'reserved',
      actor: claimerName,
      note: `Fully reserved (${requestedQty} ${existing.unit})`,
      created_at: nowMs,
    });
  } else if (roundedRemaining !== updatedDonation.remaining_quantity) {
    await Donation.updateOne(
      { _id: donationId },
      { $set: { remaining_quantity: roundedRemaining } }
    );
  }

  const reservationId = `res-${randomUUID().slice(0, 8)}`;
  const pickupCode = generatePickupCode();

  await Reservation.create({
    _id: reservationId,
    donation_id: donationId,
    claimer_name: claimerName,
    claimer_type: claimerType,
    claimer_contact: claimerContact,
    claimed_quantity: requestedQty,
    pickup_code: pickupCode,
    notes,
    status: 'reserved',
    created_at: nowMs,
    updated_at: nowMs,
  });

  await StatusEvent.create({
    _id: randomUUID(),
    entity_type: 'reservation',
    entity_id: reservationId,
    from_status: null,
    to_status: 'reserved',
    actor: claimerName,
    note: `Claimed ${requestedQty} ${existing.unit} (Pickup code: ${pickupCode})`,
    created_at: nowMs,
  });

  return getReservationById(reservationId, nowMs);
}

/**
 * Transition a reservation through pickup and delivery states, or cancel/release it.
 *
 * @param {string} reservationId
 * @param {string} toStatus
 * @param {object} [payload]
 * @param {number} [nowMs]
 */
export async function transitionReservationStatus(
  reservationId,
  toStatus,
  payload = {},
  nowMs = Date.now()
) {
  await sweepExpiredListings(nowMs);

  const actor = String(payload?.actor ?? 'volunteer').trim() || 'volunteer';
  const note = String(payload?.note ?? '').trim();

  const res = await Reservation.findById(reservationId).lean();
  if (!res) {
    throw new NotFoundError(`Reservation '${reservationId}' not found`);
  }

  assertReservationTransition(res.status, toStatus);

  const donation = await Donation.findById(res.donation_id).lean();
  if (!donation) {
    throw new NotFoundError(`Donation '${res.donation_id}' not found`);
  }

  if (
    toStatus === 'picked_up' &&
    payload?.pickup_code &&
    String(payload.pickup_code).trim().toUpperCase() !== res.pickup_code
  ) {
    throw new ConflictError('Invalid pickup verification code');
  }

  if (toStatus === 'picked_up' && donation.expires_at <= nowMs) {
    throw new ConflictError('Cannot pick up food after its expiry time');
  }

  const updateFields = {
    status: toStatus,
    updated_at: nowMs,
  };
  if (toStatus === 'picked_up') updateFields.picked_up_at = nowMs;
  if (toStatus === 'in_transit') updateFields.in_transit_at = nowMs;
  if (toStatus === 'delivered') updateFields.delivered_at = nowMs;

  const updated = await Reservation.findOneAndUpdate(
    { _id: reservationId, status: res.status },
    { $set: updateFields },
    { new: true }
  );

  if (!updated) {
    throw new ConflictError('Reservation status changed concurrently');
  }

  await StatusEvent.create({
    _id: randomUUID(),
    entity_type: 'reservation',
    entity_id: reservationId,
    from_status: res.status,
    to_status: toStatus,
    actor,
    note: note || `Status changed to ${toStatus}`,
    created_at: nowMs,
  });

  if (toStatus === 'cancelled') {
    const restoredRemaining =
      Math.round((donation.remaining_quantity + res.claimed_quantity) * 1000) /
      1000;
    const isExpired = donation.expires_at <= nowMs;
    const nextDonationStatus = isExpired ? 'expired' : 'available';

    await Donation.updateOne(
      { _id: donation._id },
      {
        $set: {
          remaining_quantity: restoredRemaining,
          status: nextDonationStatus,
          updated_at: nowMs,
        },
      }
    );

    if (nextDonationStatus !== donation.status) {
      await StatusEvent.create({
        _id: randomUUID(),
        entity_type: 'donation',
        entity_id: donation._id,
        from_status: donation.status,
        to_status: nextDonationStatus,
        actor,
        note: isExpired
          ? 'Reservation cancelled after expiry'
          : `Released ${res.claimed_quantity} ${donation.unit} back to pool`,
        created_at: nowMs,
      });
    }
  } else if (
    ['picked_up', 'in_transit', 'delivered'].includes(toStatus) &&
    donation.remaining_quantity === 0
  ) {
    const siblings = await Reservation.find({
      donation_id: donation._id,
      status: { $ne: 'cancelled' },
    })
      .select('status')
      .lean();

    const rank = { reserved: 1, picked_up: 2, in_transit: 3, delivered: 4, expired: 0 };
    const minRank = Math.min(...siblings.map((s) => rank[s.status] ?? 0));
    const rankToStatus = { 1: 'reserved', 2: 'picked_up', 3: 'in_transit', 4: 'delivered' };
    const nextDonationStatus = rankToStatus[minRank] || donation.status;

    if (nextDonationStatus !== donation.status) {
      await Donation.updateOne(
        { _id: donation._id },
        { $set: { status: nextDonationStatus, updated_at: nowMs } }
      );
      await StatusEvent.create({
        _id: randomUUID(),
        entity_type: 'donation',
        entity_id: donation._id,
        from_status: donation.status,
        to_status: nextDonationStatus,
        actor,
        note: `Synced from reservation ${reservationId}`,
        created_at: nowMs,
      });
    }
  }

  return getReservationById(reservationId, nowMs);
}

function formatJoinedReservation(res, donation, events = undefined) {
  return {
    id: res._id,
    donation_id: res.donation_id,
    claimer_name: res.claimer_name,
    claimer_type: res.claimer_type,
    claimer_contact: res.claimer_contact,
    claimed_quantity: res.claimed_quantity,
    pickup_code: res.pickup_code,
    notes: res.notes,
    status: res.status,
    created_at: res.created_at,
    updated_at: res.updated_at,
    picked_up_at: res.picked_up_at,
    in_transit_at: res.in_transit_at,
    delivered_at: res.delivered_at,
    donation_title: donation?.title ?? '',
    donation_category: donation?.category ?? '',
    donation_unit: donation?.unit ?? '',
    donor_name: donation?.donor_name ?? '',
    donor_contact: donation?.donor_contact ?? '',
    pickup_address: donation?.pickup_address ?? '',
    pickup_instructions: donation?.pickup_instructions ?? '',
    lat: donation?.lat ?? null,
    lng: donation?.lng ?? null,
    expires_at: donation?.expires_at ?? null,
    estimated_kg_per_unit: donation?.estimated_kg_per_unit ?? 1,
    estimated_meals_per_unit: donation?.estimated_meals_per_unit ?? 1,
    ...(events !== undefined ? { events } : {}),
  };
}

/**
 * Get a single reservation joined with its donation details and status events.
 * @param {string} id
 * @param {number} [nowMs]
 */
export async function getReservationById(id, nowMs = Date.now()) {
  await sweepExpiredListings(nowMs);

  const res = await Reservation.findById(id).lean();
  if (!res) {
    throw new NotFoundError(`Reservation '${id}' not found`);
  }

  const donation = await Donation.findById(res.donation_id).lean();
  const events = await StatusEvent.find({
    entity_type: 'reservation',
    entity_id: id,
  })
    .sort({ created_at: 1 })
    .lean();

  return formatJoinedReservation(
    res,
    donation,
    events.map((e) => ({ ...e, id: e._id }))
  );
}

/**
 * List reservations with optional status filter.
 * @param {object} [filters]
 * @param {number} [nowMs]
 */
export async function listReservations(filters = {}, nowMs = Date.now()) {
  await sweepExpiredListings(nowMs);

  const query = {};
  if (filters.status && filters.status !== 'all') {
    const statuses = String(filters.status)
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    if (statuses.length > 0) {
      query.status = { $in: statuses };
    }
  }

  const reservations = await Reservation.find(query)
    .sort({ updated_at: -1 })
    .lean();

  const donationIds = [...new Set(reservations.map((r) => r.donation_id))];
  const donations = await Donation.find({ _id: { $in: donationIds } }).lean();
  const donationMap = new Map(donations.map((d) => [d._id, d]));

  return reservations.map((r) =>
    formatJoinedReservation(r, donationMap.get(r.donation_id))
  );
}
