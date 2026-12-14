import test from 'node:test';
import assert from 'node:assert/strict';
import { connectMongo, disconnectMongo } from '../src/db/mongo.js';
import { Donation } from '../src/models/Donation.js';
import { StatusEvent } from '../src/models/StatusEvent.js';
import { User } from '../src/models/User.js';
import { createApp } from '../src/server/app.js';

async function startTestServer() {
  let fakeNow = 1_700_000_000_000;
  await connectMongo();
  await Promise.all([
    Donation.deleteMany({}),
    StatusEvent.deleteMany({}),
    User.deleteMany({}),
  ]);

  const { app } = createApp({ nowFn: () => fakeNow });
  const server = await new Promise((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  return {
    baseUrl,
    advanceTime(ms) {
      fakeNow += ms;
    },
    getNow() {
      return fakeNow;
    },
    async close() {
      await new Promise((resolve) => server.close(resolve));
      await disconnectMongo();
    },
  };
}

async function reqJson(baseUrl, path, options = {}) {
  const res = await fetch(`${baseUrl}${path}`, {
    ...options,
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
  });
  const body = await res.json();
  return { status: res.status, body };
}

test('FoodBridge MERN lifecycle: JWT auth, roles, post/edit, geo+expiry discovery, atomic NGO claim, volunteer pickup, completion, trends', async () => {
  const ctx = await startTestServer();
  try {
    // 1. Register Donor, NGO, Volunteer
    const donorReg = await reqJson(ctx.baseUrl, '/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        name: 'Chef Arjun',
        email: 'chef@bakery.org',
        password: 'password123',
        role: 'donor',
        organization_name: 'Annapurna Kitchen',
        address: '10 MG Road',
      }),
    });
    assert.equal(donorReg.status, 201);
    const donorToken = donorReg.body.token;

    const ngoReg = await reqJson(ctx.baseUrl, '/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        name: 'Meera',
        email: 'meera@ngo.org',
        password: 'password123',
        role: 'ngo',
        organization_name: 'Hope Shelter',
        address: '42 Jayanagar Shelter',
      }),
    });
    assert.equal(ngoReg.status, 201);
    const ngoToken = ngoReg.body.token;

    const volReg = await reqJson(ctx.baseUrl, '/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        name: 'Ravi',
        email: 'ravi@vol.org',
        password: 'password123',
        role: 'volunteer',
      }),
    });
    assert.equal(volReg.status, 201);
    const volToken = volReg.body.token;

    // 2. Role enforcement: NGO cannot post food (403)
    const forbiddenPost = await reqJson(ctx.baseUrl, '/api/donations', {
      method: 'POST',
      headers: { Authorization: `Bearer ${ngoToken}` },
      body: JSON.stringify({ title: 'Unauthorized', quantity: 5, unit: 'meals' }),
    });
    assert.equal(forbiddenPost.status, 403);

    // 3. Donor posts donation + edits it
    const nearRes = await reqJson(ctx.baseUrl, '/api/donations', {
      method: 'POST',
      headers: { Authorization: `Bearer ${donorToken}` },
      body: JSON.stringify({
        title: 'Fresh Dal & Roti Boxes',
        category: 'prepared_meals',
        quantity: 20,
        unit: 'meals',
        storage_instructions: 'Keep hot above 60C',
        pickup_address: '10 MG Road',
        lat: 12.974,
        lng: 77.596,
        expires_at: ctx.getNow() + 3600_000,
      }),
    });
    assert.equal(nearRes.status, 201);
    const nearId = nearRes.body.donation.id;

    const editRes = await reqJson(ctx.baseUrl, `/api/donations/${nearId}`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${donorToken}` },
      body: JSON.stringify({ quantity: 25 }),
    });
    assert.equal(editRes.status, 200);
    assert.equal(editRes.body.donation.quantity, 25);

    // 4. Nearby discovery with radius + maxExpiryHours
    const nearby = await reqJson(
      ctx.baseUrl,
      '/api/donations?lat=12.9716&lng=77.5946&radiusKm=5&maxExpiryHours=2&status=available'
    );
    assert.equal(nearby.status, 200);
    assert.equal(nearby.body.count, 1);

    // 5. NGO claims donation atomically; second claim fails with 409
    const claimRes = await reqJson(ctx.baseUrl, `/api/donations/${nearId}/claim`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${ngoToken}` },
      body: JSON.stringify({}),
    });
    assert.equal(claimRes.status, 200);
    assert.equal(claimRes.body.donation.status, 'claimed');
    assert.match(claimRes.body.donation.pickup_code, /^FB-\d{4}$/);

    const doubleClaim = await reqJson(ctx.baseUrl, `/api/donations/${nearId}/claim`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${ngoToken}` },
      body: JSON.stringify({}),
    });
    assert.equal(doubleClaim.status, 409);

    // 6. Volunteer accepts pickup -> picked_up -> delivered -> NGO confirms completed
    const assignRes = await reqJson(
      ctx.baseUrl,
      `/api/donations/${nearId}/assign-volunteer`,
      {
        method: 'POST',
        headers: { Authorization: `Bearer ${volToken}` },
        body: JSON.stringify({}),
      }
    );
    assert.equal(assignRes.status, 200);
    assert.equal(assignRes.body.donation.status, 'volunteer_assigned');

    const pickedUp = await reqJson(
      ctx.baseUrl,
      `/api/donations/${nearId}/transition`,
      {
        method: 'POST',
        headers: { Authorization: `Bearer ${volToken}` },
        body: JSON.stringify({
          status: 'picked_up',
          pickup_code: claimRes.body.donation.pickup_code,
        }),
      }
    );
    assert.equal(pickedUp.status, 200);
    assert.equal(pickedUp.body.donation.status, 'picked_up');

    const delivered = await reqJson(
      ctx.baseUrl,
      `/api/donations/${nearId}/transition`,
      {
        method: 'POST',
        headers: { Authorization: `Bearer ${volToken}` },
        body: JSON.stringify({ status: 'delivered' }),
      }
    );
    assert.equal(delivered.status, 200);
    assert.equal(delivered.body.donation.status, 'delivered');

    const completed = await reqJson(
      ctx.baseUrl,
      `/api/donations/${nearId}/transition`,
      {
        method: 'POST',
        headers: { Authorization: `Bearer ${ngoToken}` },
        body: JSON.stringify({ status: 'completed' }),
      }
    );
    assert.equal(completed.status, 200);
    assert.equal(completed.body.donation.status, 'completed');

    // 7. Impact & Monthly Trends
    const impact = await reqJson(ctx.baseUrl, '/api/impact');
    assert.equal(impact.status, 200);
    assert.equal(impact.body.meals_rescued, 25);
    assert.equal(impact.body.delivered_count, 1);
    assert.equal(impact.body.participating_users.total, 3);
    assert.equal(impact.body.monthly_trends.length, 6);
  } finally {
    await ctx.close();
  }
});
