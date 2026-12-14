import { sweepExpiredListings } from '../domain/expiry.js';
import { Donation } from '../models/Donation.js';
import { StatusEvent } from '../models/StatusEvent.js';
import { User } from '../models/User.js';

const CO2E_KG_PER_KG_FOOD = 2.5;

function getMonthKey(ts) {
  const d = new Date(ts);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

function getMonthLabel(key) {
  const [y, m] = key.split('-').map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString('en-US', {
    month: 'short',
    year: '2-digit',
  });
}

/**
 * Compute aggregated food rescue impact metrics, participating user counts,
 * and monthly donation trends dynamically from MongoDB.
 * @param {number} [nowMs]
 */
export async function getImpactSummary(nowMs = Date.now()) {
  await sweepExpiredListings(nowMs);

  const [donations, userRoleCounts, recentEvents] = await Promise.all([
    Donation.find().lean(),
    User.aggregate([{ $group: { _id: '$role', count: { $sum: 1 } } }]),
    StatusEvent.find().sort({ created_at: -1 }).limit(20).lean(),
  ]);

  const participatingUsers = { donor: 0, ngo: 0, volunteer: 0, total: 0 };
  for (const row of userRoleCounts) {
    if (participatingUsers[row._id] !== undefined) {
      participatingUsers[row._id] = row.count;
      participatingUsers.total += row.count;
    }
  }

  let mealsRescuedRaw = 0;
  let kgRescuedRaw = 0;
  let completedCount = 0;
  const categoryStats = new Map();

  const countsByStatus = {
    available: 0,
    claimed: 0,
    volunteer_assigned: 0,
    picked_up: 0,
    delivered: 0,
    completed: 0,
    expired: 0,
    cancelled: 0,
    delivery_failed: 0,
  };

  // Build 6-month bucket map
  const monthMap = new Map();
  const baseDate = new Date(nowMs);
  for (let i = 5; i >= 0; i--) {
    const d = new Date(baseDate.getFullYear(), baseDate.getMonth() - i, 1);
    const key = getMonthKey(d.getTime());
    monthMap.set(key, {
      month: key,
      label: getMonthLabel(key),
      total_donations: 0,
      completed_donations: 0,
      meals_rescued: 0,
    });
  }

  for (const d of donations) {
    if (countsByStatus[d.status] !== undefined) {
      countsByStatus[d.status] += 1;
    }

    if (!categoryStats.has(d.category)) {
      categoryStats.set(d.category, {
        category: d.category,
        listing_count: 0,
        delivered_meals: 0,
        delivered_kg: 0,
      });
    }
    const catStat = categoryStats.get(d.category);
    catStat.listing_count += 1;

    const mKey = getMonthKey(d.created_at);
    const mBucket = monthMap.get(mKey);
    if (mBucket) {
      mBucket.total_donations += 1;
    }

    const isRescued = d.status === 'completed' || d.status === 'delivered';
    if (isRescued) {
      completedCount += 1;
      const meals = d.quantity * (d.estimated_meals_per_unit || 1);
      const kg = d.quantity * (d.estimated_kg_per_unit || 0.5);
      mealsRescuedRaw += meals;
      kgRescuedRaw += kg;
      catStat.delivered_meals += meals;
      catStat.delivered_kg += kg;

      if (mBucket) {
        mBucket.completed_donations += 1;
        mBucket.meals_rescued += Math.round(meals);
      }
    }
  }

  const totalCompletedOrExpired = completedCount + countsByStatus.expired;
  const rescueRatePct =
    totalCompletedOrExpired > 0
      ? Math.round((completedCount / totalCompletedOrExpired) * 100)
      : 100;

  const kgRescued = Math.round(kgRescuedRaw * 10) / 10;
  const mealsRescued = Math.round(mealsRescuedRaw);
  const co2eAvoidedKg = Math.round(kgRescued * CO2E_KG_PER_KG_FOOD * 10) / 10;

  const categoryBreakdown = [...categoryStats.values()].sort(
    (a, b) =>
      b.delivered_meals - a.delivered_meals || b.listing_count - a.listing_count
  );

  const activePickupsCount =
    countsByStatus.claimed +
    countsByStatus.volunteer_assigned +
    countsByStatus.picked_up +
    countsByStatus.delivered;

  return {
    meals_rescued: mealsRescued,
    kg_rescued: kgRescued,
    co2e_avoided_kg: co2eAvoidedKg,
    delivered_count: completedCount,
    active_available_count: countsByStatus.available,
    active_pickups_count: activePickupsCount,
    expired_count: countsByStatus.expired,
    rescue_rate_pct: rescueRatePct,
    participating_users: participatingUsers,
    monthly_trends: [...monthMap.values()],
    counts_by_status: countsByStatus,
    category_breakdown: categoryBreakdown,
    recent_events: recentEvents.map((e) => ({ ...e, id: e._id })),
  };
}
