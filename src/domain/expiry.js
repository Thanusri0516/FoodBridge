import { randomUUID } from 'node:crypto';
import cron from 'node-cron';
import { Donation } from '../models/Donation.js';
import { StatusEvent } from '../models/StatusEvent.js';

/**
 * Automatically expire outdated donations ('available', 'claimed', 'volunteer_assigned')
 * whose expires_at <= nowMs. Preserves expired donations for historical records.
 * Already picked_up, delivered, or completed donations are NOT expired.
 *
 * @param {number} [nowMs]
 * @returns {Promise<{ expiredDonationIds: string[] }>}
 */
export async function sweepExpiredListings(nowMs = Date.now()) {
  const staleDonations = await Donation.find({
    status: { $in: ['available', 'claimed', 'volunteer_assigned'] },
    expires_at: { $lte: nowMs },
  })
    .select('_id status')
    .lean();

  if (staleDonations.length === 0) {
    return { expiredDonationIds: [] };
  }

  const expiredDonationIds = staleDonations.map((d) => d._id);

  await Donation.updateMany(
    {
      _id: { $in: expiredDonationIds },
      status: { $in: ['available', 'claimed', 'volunteer_assigned'] },
    },
    { $set: { status: 'expired', updated_at: nowMs } }
  );

  await StatusEvent.insertMany(
    staleDonations.map((d) => ({
      _id: randomUUID(),
      entity_type: 'donation',
      entity_id: d._id,
      from_status: d.status,
      to_status: 'expired',
      actor: 'system:node-cron',
      note: 'Automatically marked expired after passing expiry timestamp',
      created_at: nowMs,
    }))
  );

  return { expiredDonationIds };
}

/**
 * Start a Node-cron job to automatically expire outdated donations.
 * Defaults to running every 15 seconds.
 *
 * @param {{ cronExpression?: string, onExpired?: (result: { expiredDonationIds: string[] }) => void }} [options]
 */
export function startExpirySweeper(options = {}) {
  const expression = options.cronExpression ?? '*/15 * * * * *';
  const task = cron.schedule(expression, async () => {
    try {
      const result = await sweepExpiredListings(Date.now());
      if (
        result.expiredDonationIds.length > 0 &&
        typeof options.onExpired === 'function'
      ) {
        options.onExpired(result);
      }
    } catch (err) {
      console.error('[node-cron:expiry] Error during sweep:', err);
    }
  });

  return {
    stop() {
      task.stop();
    },
  };
}
