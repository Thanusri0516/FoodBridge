import test from 'node:test';
import assert from 'node:assert/strict';
import { connectMongo, disconnectMongo } from '../src/db/mongo.js';
import { sweepExpiredListings } from '../src/domain/expiry.js';
import { Donation } from '../src/models/Donation.js';
import { StatusEvent } from '../src/models/StatusEvent.js';
import { User } from '../src/models/User.js';
import {
  assignVolunteer,
  claimDonation,
  createDonation,
  getDonationById,
  transitionDonationStatus,
} from '../src/services/donationService.js';
import { ConflictError } from '../src/domain/stateMachine.js';

test('sweepExpiredListings expires outdated available/claimed/volunteer_assigned items, preserves picked_up items, and blocks late actions', async () => {
  await connectMongo();
  await Promise.all([
    Donation.deleteMany({}),
    StatusEvent.deleteMany({}),
    User.deleteMany({}),
  ]);

  try {
    const t0 = 1_700_000_000_000;
    const donor = { id: 'usr-d1', name: 'Bakery A', role: 'donor' };
    const ngo = { id: 'usr-n1', name: 'NGO 1', role: 'ngo', address: 'Shelter 1' };
    const vol = { id: 'usr-v1', name: 'Vol 1', role: 'volunteer' };

    const dAvail = await createDonation(
      {
        title: 'Pastries expiring soon',
        category: 'baked_goods',
        quantity: 10,
        unit: 'loaves',
        donor_name: 'Bakery A',
        donor_type: 'bakery',
        pickup_address: '1 Main St',
        lat: 12.97,
        lng: 77.59,
        expires_at: t0 + 1000,
      },
      donor,
      t0
    );

    const dClaimed = await createDonation(
      {
        title: 'Meals claimed but not picked up',
        category: 'prepared_meals',
        quantity: 5,
        unit: 'meals',
        donor_name: 'Cafe B',
        donor_type: 'restaurant',
        pickup_address: '2 Main St',
        lat: 12.97,
        lng: 77.59,
        expires_at: t0 + 1000,
      },
      donor,
      t0
    );
    await claimDonation(dClaimed.id, ngo, {}, t0 + 100);

    const dPickedUp = await createDonation(
      {
        title: 'Meals already picked up',
        category: 'prepared_meals',
        quantity: 8,
        unit: 'meals',
        donor_name: 'Cafe C',
        donor_type: 'restaurant',
        pickup_address: '3 Main St',
        lat: 12.97,
        lng: 77.59,
        expires_at: t0 + 1000,
      },
      donor,
      t0
    );
    await claimDonation(dPickedUp.id, ngo, {}, t0 + 100);
    await assignVolunteer(dPickedUp.id, vol, {}, t0 + 150);
    await transitionDonationStatus(dPickedUp.id, 'picked_up', vol, {}, t0 + 200);

    const tExpired = t0 + 2000;
    const result = await sweepExpiredListings(tExpired);

    assert.ok(result.expiredDonationIds.includes(dAvail.id));
    assert.ok(result.expiredDonationIds.includes(dClaimed.id));
    assert.ok(!result.expiredDonationIds.includes(dPickedUp.id));

    assert.equal((await getDonationById(dAvail.id, tExpired)).status, 'expired');
    assert.equal((await getDonationById(dClaimed.id, tExpired)).status, 'expired');
    assert.equal((await getDonationById(dPickedUp.id, tExpired)).status, 'picked_up');

    await assert.rejects(
      () => claimDonation(dAvail.id, ngo, {}, tExpired),
      ConflictError
    );
  } finally {
    await disconnectMongo();
  }
});
