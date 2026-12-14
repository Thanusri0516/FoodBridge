import { randomInt, randomUUID } from 'node:crypto';
import { haversineDistanceKm, isValidCoordinates } from '../domain/geo.js';
import { sweepExpiredListings } from '../domain/expiry.js';
import {
  assertDonationTransition,
  ConflictError,
  ForbiddenError,
  NotFoundError,
  ValidationError,
} from '../domain/stateMachine.js';
import { Donation } from '../models/Donation.js';
import { StatusEvent } from '../models/StatusEvent.js';

export const VALID_CATEGORIES = [
  'prepared_meals',
  'baked_goods',
  'produce',
  'dairy_chilled',
  'packaged',
  'beverages',
];

export const VALID_DONOR_TYPES = ['restaurant', 'bakery', 'grocery', 'individual'];

const DEFAULT_KG_BY_UNIT = {
  kg: 1.0,
  meals: 0.45,
  boxes: 0.5,
  loaves: 0.6,
  packs: 0.5,
  liters: 1.0,
  trays: 2.5,
};

const DEFAULT_MEALS_BY_UNIT = {
  kg: 2.5,
  meals: 1.0,
  boxes: 1.2,
  loaves: 2.5,
  packs: 2.0,
  liters: 4.0,
  trays: 8.0,
};

function generatePickupCode() {
  return `FB-${randomInt(1000, 9999)}`;
}

export function serializeDonation(doc, userLat = null, userLng = null) {
  const distanceKm =
    userLat !== null && userLng !== null
      ? haversineDistanceKm(userLat, userLng, doc.lat, doc.lng)
      : null;

  return {
    id: doc._id,
    title: doc.title,
    description: doc.description || '',
    category: doc.category,
    dietary_tags: doc.dietary_tags || [],
    quantity: doc.quantity,
    unit: doc.unit,
    estimated_kg_per_unit: doc.estimated_kg_per_unit,
    estimated_meals_per_unit: doc.estimated_meals_per_unit,
    preparation_time: doc.preparation_time,
    expires_at: doc.expires_at,
    storage_instructions: doc.storage_instructions || '',
    donor_id: doc.donor_id,
    donor_name: doc.donor_name,
    donor_type: doc.donor_type,
    donor_contact: doc.donor_contact || '',
    pickup_address: doc.pickup_address,
    pickup_instructions: doc.pickup_instructions || '',
    lat: doc.lat,
    lng: doc.lng,
    distance_km: distanceKm,
    claimed_by_id: doc.claimed_by_id || null,
    claimed_by_name: doc.claimed_by_name || '',
    claimed_by_contact: doc.claimed_by_contact || '',
    delivery_address: doc.delivery_address || '',
    pickup_code: doc.pickup_code || '',
    claimed_at: doc.claimed_at || null,
    volunteer_id: doc.volunteer_id || null,
    volunteer_name: doc.volunteer_name || '',
    volunteer_contact: doc.volunteer_contact || '',
    assigned_at: doc.assigned_at || null,
    picked_up_at: doc.picked_up_at || null,
    delivered_at: doc.delivered_at || null,
    completed_at: doc.completed_at || null,
    failure_reason: doc.failure_reason || '',
    status: doc.status,
    created_at: doc.created_at,
    updated_at: doc.updated_at,
  };
}

/**
 * Create a new surplus food donation listing.
 */
export async function createDonation(payload, user, nowMs = Date.now()) {
  if (!payload || typeof payload !== 'object') {
    throw new ValidationError('Request body must be a JSON object');
  }

  const title = String(payload.title ?? '').trim();
  const description = String(payload.description ?? '').trim();
  const category = String(payload.category ?? 'prepared_meals').trim();
  const unit = String(payload.unit ?? 'meals').trim().toLowerCase();
  const quantity = Number(payload.quantity);
  const donorName = String(
    payload.donor_name ?? user?.organization_name ?? user?.name ?? ''
  ).trim();
  const donorType = String(payload.donor_type ?? 'restaurant').trim();
  const donorContact = String(payload.donor_contact ?? user?.phone ?? '').trim();
  const pickupAddress = String(payload.pickup_address ?? user?.address ?? '').trim();
  const pickupInstructions = String(payload.pickup_instructions ?? '').trim();
  const storageInstructions = String(payload.storage_instructions ?? '').trim();
  const lat = Number(payload.lat);
  const lng = Number(payload.lng);

  let prepTime = Number(payload.preparation_time);
  if (!Number.isFinite(prepTime) && typeof payload.preparation_time === 'string') {
    prepTime = Date.parse(payload.preparation_time);
  }
  if (!Number.isFinite(prepTime)) {
    prepTime = nowMs;
  }

  let expiresAt = Number(payload.expires_at);
  if (!Number.isFinite(expiresAt) && typeof payload.expires_at === 'string') {
    expiresAt = Date.parse(payload.expires_at);
  }

  if (!title || title.length < 3) {
    throw new ValidationError('Food name must be at least 3 characters');
  }
  if (!VALID_CATEGORIES.includes(category)) {
    throw new ValidationError(
      `Invalid category. Must be one of: ${VALID_CATEGORIES.join(', ')}`
    );
  }
  if (!VALID_DONOR_TYPES.includes(donorType)) {
    throw new ValidationError(
      `Invalid donor_type. Must be one of: ${VALID_DONOR_TYPES.join(', ')}`
    );
  }
  if (!Number.isFinite(quantity) || quantity <= 0) {
    throw new ValidationError('Quantity must be a positive number');
  }
  if (!unit) {
    throw new ValidationError('Unit is required');
  }
  if (!donorName) {
    throw new ValidationError('Donor name is required');
  }
  if (!pickupAddress) {
    throw new ValidationError('Pickup address is required');
  }
  if (!isValidCoordinates(lat, lng)) {
    throw new ValidationError(
      'Valid latitude (-90..90) and longitude (-180..180) are required'
    );
  }
  if (!Number.isFinite(expiresAt) || expiresAt <= nowMs) {
    throw new ValidationError('Expiry time (expires_at) must be in the future');
  }

  const dietaryTags = Array.isArray(payload.dietary_tags)
    ? payload.dietary_tags.map((t) => String(t).trim()).filter(Boolean)
    : [];

  const kgPerUnit =
    Number.isFinite(Number(payload.estimated_kg_per_unit)) &&
    Number(payload.estimated_kg_per_unit) > 0
      ? Number(payload.estimated_kg_per_unit)
      : DEFAULT_KG_BY_UNIT[unit] ?? 0.5;

  const mealsPerUnit =
    Number.isFinite(Number(payload.estimated_meals_per_unit)) &&
    Number(payload.estimated_meals_per_unit) > 0
      ? Number(payload.estimated_meals_per_unit)
      : DEFAULT_MEALS_BY_UNIT[unit] ?? 1.5;

  const id = `don-${randomUUID().slice(0, 8)}`;

  const created = await Donation.create({
    _id: id,
    title,
    description,
    category,
    dietary_tags: dietaryTags,
    quantity,
    unit,
    estimated_kg_per_unit: kgPerUnit,
    estimated_meals_per_unit: mealsPerUnit,
    preparation_time: prepTime,
    expires_at: expiresAt,
    storage_instructions: storageInstructions,
    donor_id: user?.id || 'usr-anonymous',
    donor_name: donorName,
    donor_type: donorType,
    donor_contact: donorContact,
    pickup_address: pickupAddress,
    pickup_instructions: pickupInstructions,
    lat,
    lng,
    location: { type: 'Point', coordinates: [lng, lat] },
    status: 'available',
    created_at: nowMs,
    updated_at: nowMs,
  });

  await StatusEvent.create({
    _id: randomUUID(),
    entity_type: 'donation',
    entity_id: id,
    from_status: null,
    to_status: 'available',
    actor: donorName,
    note: 'Surplus food listing posted',
    created_at: nowMs,
  });

  return serializeDonation(created.toObject());
}

/**
 * Edit an available donation (Donor only, must own the donation).
 */
export async function updateDonation(id, payload, user, nowMs = Date.now()) {
  await sweepExpiredListings(nowMs);

  const doc = await Donation.findById(id).lean();
  if (!doc) {
    throw new NotFoundError(`Donation '${id}' not found`);
  }
  if (user && doc.donor_id !== user.id) {
    throw new ForbiddenError('You can only edit your own donations');
  }
  if (doc.status !== 'available') {
    throw new ConflictError(
      `Cannot edit donation in '${doc.status}' status (only 'available' listings can be edited)`
    );
  }

  const updates = { updated_at: nowMs };
  if (payload.title !== undefined) {
    const title = String(payload.title).trim();
    if (title.length < 3) throw new ValidationError('Food name must be at least 3 characters');
    updates.title = title;
  }
  if (payload.description !== undefined) updates.description = String(payload.description).trim();
  if (payload.category !== undefined) {
    if (!VALID_CATEGORIES.includes(payload.category)) {
      throw new ValidationError('Invalid food category');
    }
    updates.category = payload.category;
  }
  if (payload.quantity !== undefined) {
    const qty = Number(payload.quantity);
    if (!Number.isFinite(qty) || qty <= 0) {
      throw new ValidationError('Quantity must be a positive number');
    }
    updates.quantity = qty;
  }
  if (payload.unit !== undefined) updates.unit = String(payload.unit).trim().toLowerCase();
  if (payload.storage_instructions !== undefined) {
    updates.storage_instructions = String(payload.storage_instructions).trim();
  }
  if (payload.pickup_address !== undefined) {
    const addr = String(payload.pickup_address).trim();
    if (!addr) throw new ValidationError('Pickup address cannot be empty');
    updates.pickup_address = addr;
  }
  if (payload.pickup_instructions !== undefined) {
    updates.pickup_instructions = String(payload.pickup_instructions).trim();
  }
  if (payload.expires_at !== undefined) {
    let exp = Number(payload.expires_at);
    if (!Number.isFinite(exp) && typeof payload.expires_at === 'string') {
      exp = Date.parse(payload.expires_at);
    }
    if (!Number.isFinite(exp) || exp <= nowMs) {
      throw new ValidationError('Expiry time must be in the future');
    }
    updates.expires_at = exp;
  }
  if (payload.lat !== undefined && payload.lng !== undefined) {
    const lat = Number(payload.lat);
    const lng = Number(payload.lng);
    if (!isValidCoordinates(lat, lng)) {
      throw new ValidationError('Invalid coordinates');
    }
    updates.lat = lat;
    updates.lng = lng;
    updates.location = { type: 'Point', coordinates: [lng, lat] };
  }

  await Donation.updateOne({ _id: id }, { $set: updates });
  await StatusEvent.create({
    _id: randomUUID(),
    entity_type: 'donation',
    entity_id: id,
    from_status: doc.status,
    to_status: doc.status,
    actor: user?.name || doc.donor_name,
    note: 'Listing details updated by donor',
    created_at: nowMs,
  });

  return getDonationById(id, nowMs);
}

/**
 * List donations using MongoDB 2dsphere geo queries + filters (category, distance, expiry, user roles).
 */
export async function listDonations(filters = {}, nowMs = Date.now()) {
  await sweepExpiredListings(nowMs);

  const hasCoords =
    filters.lat !== undefined &&
    filters.lng !== undefined &&
    filters.lat !== '' &&
    filters.lng !== '';

  let userLat = null;
  let userLng = null;
  if (hasCoords) {
    userLat = Number(filters.lat);
    userLng = Number(filters.lng);
    if (!isValidCoordinates(userLat, userLng)) {
      throw new ValidationError('Invalid lat/lng query parameters');
    }
  }

  const radiusKm =
    filters.radiusKm !== undefined && filters.radiusKm !== ''
      ? Number(filters.radiusKm)
      : null;
  if (radiusKm !== null && (!Number.isFinite(radiusKm) || radiusKm <= 0)) {
    throw new ValidationError('radiusKm must be a positive number');
  }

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

  if (filters.category && filters.category !== 'all') {
    query.category = String(filters.category);
  }

  if (filters.dietary && filters.dietary !== 'all') {
    query.dietary_tags = String(filters.dietary).trim().toLowerCase();
  }

  if (filters.maxExpiryHours !== undefined && filters.maxExpiryHours !== '') {
    const hrs = Number(filters.maxExpiryHours);
    if (Number.isFinite(hrs) && hrs > 0) {
      query.expires_at = {
        $gt: nowMs,
        $lte: nowMs + hrs * 3600 * 1000,
      };
    }
  }

  if (filters.donor_id) query.donor_id = String(filters.donor_id);
  if (filters.claimed_by_id) query.claimed_by_id = String(filters.claimed_by_id);
  if (filters.volunteer_id) query.volunteer_id = String(filters.volunteer_id);

  if (filters.q) {
    const escaped = String(filters.q)
      .trim()
      .replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(escaped, 'i');
    query.$or = [
      { title: regex },
      { description: regex },
      { donor_name: regex },
      { pickup_address: regex },
    ];
  }

  if (hasCoords && radiusKm !== null) {
    query.location = {
      $geoWithin: {
        $centerSphere: [[userLng, userLat], radiusKm / 6371],
      },
    };
  }

  const docs = await Donation.find(query).sort({ created_at: -1 }).lean();
  let results = docs.map((doc) => serializeDonation(doc, userLat, userLng));

  if (hasCoords && radiusKm !== null) {
    results = results.filter((d) => d.distance_km <= radiusKm);
  }

  const sort = filters.sort || (hasCoords ? 'distance' : 'expiry');
  if (sort === 'distance' && hasCoords) {
    results.sort((a, b) => a.distance_km - b.distance_km);
  } else if (sort === 'expiry') {
    results.sort((a, b) => a.expires_at - b.expires_at);
  } else {
    results.sort((a, b) => b.created_at - a.created_at);
  }

  return results;
}

/**
 * Fetch a single donation with its immutable status timeline.
 */
export async function getDonationById(id, nowMs = Date.now()) {
  await sweepExpiredListings(nowMs);

  const doc = await Donation.findById(id).lean();
  if (!doc) {
    throw new NotFoundError(`Donation '${id}' not found`);
  }

  const events = await StatusEvent.find({
    entity_type: 'donation',
    entity_id: id,
  })
    .sort({ created_at: 1 })
    .lean();

  return {
    ...serializeDonation(doc),
    events: events.map((e) => ({ ...e, id: e._id })),
  };
}

/**
 * Atomically claim an available donation (NGO role).
 * Prevents double reservations and expired claims via atomic findOneAndUpdate.
 */
export async function claimDonation(id, user, payload = {}, nowMs = Date.now()) {
  await sweepExpiredListings(nowMs);

  const existing = await Donation.findById(id).lean();
  if (!existing) {
    throw new NotFoundError(`Donation '${id}' not found`);
  }
  if (existing.expires_at <= nowMs || existing.status === 'expired') {
    throw new ConflictError('Expired food cannot be reserved');
  }
  if (existing.status !== 'available') {
    throw new ConflictError(
      `Donation is no longer available (current status: '${existing.status}')`
    );
  }

  const claimerName = String(
    payload.claimer_name ?? user?.organization_name ?? user?.name ?? ''
  ).trim();
  const deliveryAddress = String(
    payload.delivery_address ?? user?.address ?? ''
  ).trim();
  const claimerContact = String(
    payload.claimer_contact ?? user?.phone ?? ''
  ).trim();

  if (!claimerName) {
    throw new ValidationError('NGO / organization name is required');
  }
  if (!deliveryAddress) {
    throw new ValidationError('Delivery address is required for volunteer dispatch');
  }

  const pickupCode = generatePickupCode();

  const updated = await Donation.findOneAndUpdate(
    {
      _id: id,
      status: 'available',
      expires_at: { $gt: nowMs },
    },
    {
      $set: {
        status: 'claimed',
        claimed_by_id: user?.id || 'usr-ngo',
        claimed_by_name: claimerName,
        claimed_by_contact: claimerContact,
        delivery_address: deliveryAddress,
        pickup_code: pickupCode,
        claimed_at: nowMs,
        updated_at: nowMs,
      },
    },
    { new: true }
  );

  if (!updated) {
    throw new ConflictError('Donation was just claimed or expired by another request');
  }

  await StatusEvent.create({
    _id: randomUUID(),
    entity_type: 'donation',
    entity_id: id,
    from_status: 'available',
    to_status: 'claimed',
    actor: claimerName,
    note: `Claimed by ${claimerName} (Delivery to: ${deliveryAddress}, Code: ${pickupCode})`,
    created_at: nowMs,
  });

  return getDonationById(id, nowMs);
}

/**
 * Atomically assign a Volunteer to a claimed donation.
 */
export async function assignVolunteer(id, user, payload = {}, nowMs = Date.now()) {
  await sweepExpiredListings(nowMs);

  const existing = await Donation.findById(id).lean();
  if (!existing) {
    throw new NotFoundError(`Donation '${id}' not found`);
  }
  if (existing.expires_at <= nowMs || existing.status === 'expired') {
    throw new ConflictError('Cannot accept pickup for expired food');
  }
  if (existing.status !== 'claimed') {
    throw new ConflictError(
      `Donation must be in 'claimed' status to assign a volunteer (current: '${existing.status}')`
    );
  }

  const volunteerName = String(payload.volunteer_name ?? user?.name ?? '').trim();
  const volunteerContact = String(payload.volunteer_contact ?? user?.phone ?? '').trim();

  const updated = await Donation.findOneAndUpdate(
    {
      _id: id,
      status: 'claimed',
      expires_at: { $gt: nowMs },
    },
    {
      $set: {
        status: 'volunteer_assigned',
        volunteer_id: user?.id || 'usr-volunteer',
        volunteer_name: volunteerName || 'Volunteer',
        volunteer_contact: volunteerContact,
        assigned_at: nowMs,
        updated_at: nowMs,
      },
    },
    { new: true }
  );

  if (!updated) {
    throw new ConflictError('Pickup was already accepted by another volunteer or expired');
  }

  await StatusEvent.create({
    _id: randomUUID(),
    entity_type: 'donation',
    entity_id: id,
    from_status: 'claimed',
    to_status: 'volunteer_assigned',
    actor: volunteerName || 'Volunteer',
    note: `Volunteer ${volunteerName || 'Volunteer'} accepted pickup`,
    created_at: nowMs,
  });

  return getDonationById(id, nowMs);
}

/**
 * Transition a donation through its validated lifecycle:
 * available -> claimed -> volunteer_assigned -> picked_up -> delivered -> completed
 * plus cancelled / delivery_failed.
 */
export async function transitionDonationStatus(
  id,
  toStatus,
  user,
  payload = {},
  nowMs = Date.now()
) {
  await sweepExpiredListings(nowMs);

  const doc = await Donation.findById(id).lean();
  if (!doc) {
    throw new NotFoundError(`Donation '${id}' not found`);
  }

  assertDonationTransition(doc.status, toStatus);

  // Expiry guard: prevent expired food from being collected or delivered
  if (['picked_up', 'delivered'].includes(toStatus) && doc.expires_at <= nowMs) {
    throw new ConflictError('Expired food cannot be collected or delivered');
  }

  // Role & ownership checks when user is provided
  if (user) {
    if (toStatus === 'cancelled' && doc.donor_id !== user.id) {
      throw new ForbiddenError('Only the donor who posted this food can cancel it');
    }
    if (
      ['picked_up', 'delivered', 'delivery_failed'].includes(toStatus) &&
      doc.volunteer_id &&
      doc.volunteer_id !== user.id
    ) {
      throw new ForbiddenError('Only the assigned volunteer can update pickup/delivery');
    }
    if (toStatus === 'completed' && doc.claimed_by_id && doc.claimed_by_id !== user.id) {
      throw new ForbiddenError('Only the claiming NGO can confirm receipt');
    }
  }

  if (
    toStatus === 'picked_up' &&
    payload?.pickup_code &&
    doc.pickup_code &&
    String(payload.pickup_code).trim().toUpperCase() !== doc.pickup_code
  ) {
    throw new ConflictError('Invalid pickup verification code');
  }

  const updateFields = {
    status: toStatus,
    updated_at: nowMs,
  };

  if (toStatus === 'picked_up') updateFields.picked_up_at = nowMs;
  if (toStatus === 'delivered') updateFields.delivered_at = nowMs;
  if (toStatus === 'completed') updateFields.completed_at = nowMs;
  if (toStatus === 'delivery_failed') {
    updateFields.failure_reason = String(payload?.note || payload?.reason || 'Delivery failed').trim();
  }
  if (toStatus === 'available') {
    // Released from claimed back to available
    updateFields.claimed_by_id = null;
    updateFields.claimed_by_name = '';
    updateFields.claimed_by_contact = '';
    updateFields.delivery_address = '';
    updateFields.pickup_code = '';
    updateFields.claimed_at = null;
  }

  const updated = await Donation.findOneAndUpdate(
    { _id: id, status: doc.status },
    { $set: updateFields },
    { new: true }
  );

  if (!updated) {
    throw new ConflictError('Donation status changed concurrently');
  }

  const actor = String(payload?.actor ?? user?.organization_name ?? user?.name ?? 'system').trim();
  const note = String(payload?.note ?? '').trim() || `Status updated to ${toStatus.replace('_', ' ')}`;

  await StatusEvent.create({
    _id: randomUUID(),
    entity_type: 'donation',
    entity_id: id,
    from_status: doc.status,
    to_status: toStatus,
    actor,
    note,
    created_at: nowMs,
  });

  return getDonationById(id, nowMs);
}
