import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import { randomUUID } from 'node:crypto';
import { Donation } from '../models/Donation.js';
import { StatusEvent } from '../models/StatusEvent.js';
import { User } from '../models/User.js';

let memoryServer = null;

/**
 * Connect to MongoDB via MONGODB_URI, or fall back to mongodb-memory-server
 * when no local mongod is reachable.
 * @param {string} [uri]
 */
export async function connectMongo(uri = process.env.MONGODB_URI) {
  if (mongoose.connection.readyState === 1) {
    return mongoose.connection;
  }

  if (uri) {
    await mongoose.connect(uri);
    await ensureIndexes();
    console.log('[mongo] Connected to configured MONGODB_URI');
    return mongoose.connection;
  }

  const defaultLocal = 'mongodb://127.0.0.1:27017/foodbridge';
  try {
    await mongoose.connect(defaultLocal, { serverSelectionTimeoutMS: 1500 });
    await ensureIndexes();
    return mongoose.connection;
  } catch {
    const { MongoMemoryServer } = await import('mongodb-memory-server');
    memoryServer = await MongoMemoryServer.create();
    const memUri = memoryServer.getUri();
    await mongoose.connect(memUri);
    await ensureIndexes();
    console.log('[mongo] Started embedded MongoDB instance');
    return mongoose.connection;
  }
}

async function ensureIndexes() {
  await Promise.all([
    User.syncIndexes(),
    Donation.syncIndexes(),
    StatusEvent.syncIndexes(),
  ]);
}

export async function disconnectMongo() {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
  if (memoryServer) {
    await memoryServer.stop();
    memoryServer = null;
  }
}

/**
 * Seed demo Donor, NGO, and Volunteer accounts + realistic donations across statuses & months.
 * @param {number} [nowMs]
 */
export async function seedSampleData(nowMs = Date.now()) {
  const passwordHash = await bcrypt.hash('password123', 8);
  const demoUsers = [
    {
      _id: 'usr-donor-01',
      name: 'Arjun Menon',
      email: 'donor@foodbridge.org',
      password_hash: passwordHash,
      role: 'donor',
      organization_name: 'Hearth & Crumb Bakery',
      phone: '+91-98450-11223',
      address: '14 Church Street, Shanthala Nagar, Bengaluru',
      lat: 12.9752,
      lng: 77.6041,
      created_at: nowMs - 60 * 86400 * 1000,
    },
    {
      _id: 'usr-ngo-01',
      name: 'Meera Nair',
      email: 'ngo@foodbridge.org',
      password_hash: passwordHash,
      role: 'ngo',
      organization_name: 'Akshaya Outreach Trust',
      phone: '+91-99001-44556',
      address: '42 Jayanagar 3rd Block Shelter, Bengaluru',
      lat: 12.9299,
      lng: 77.5824,
      created_at: nowMs - 60 * 86400 * 1000,
    },
    {
      _id: 'usr-vol-01',
      name: 'Ravi Kumar',
      email: 'volunteer@foodbridge.org',
      password_hash: passwordHash,
      role: 'volunteer',
      organization_name: 'FoodBridge Fleet',
      phone: '+91-99001-77889',
      address: '101 MG Road, Bengaluru',
      lat: 12.9716,
      lng: 77.5946,
      created_at: nowMs - 45 * 86400 * 1000,
    },
  ];

  for (const u of demoUsers) {
    await User.updateOne(
      { email: u.email },
      { $setOnInsert: u },
      { upsert: true }
    );
  }

  const count = await Donation.countDocuments();
  if (count > 0) return;

  const MIN = 60 * 1000;
  const HOUR = 60 * MIN;
  const DAY = 24 * HOUR;

  const sampleDonations = [
    {
      _id: 'don-sourdough-01',
      title: 'Artisan Sourdough & Multigrain Loaves',
      description: 'Freshly baked today, unsold end-of-day loaves packed in paper bags.',
      category: 'baked_goods',
      dietary_tags: ['vegetarian', 'vegan'],
      quantity: 24,
      unit: 'loaves',
      estimated_kg_per_unit: 0.65,
      estimated_meals_per_unit: 3,
      preparation_time: nowMs - 3 * HOUR,
      expires_at: nowMs + 95 * MIN,
      storage_instructions: 'Keep dry at room temperature; consume within 24h.',
      donor_id: 'usr-donor-01',
      donor_name: 'Hearth & Crumb Bakery',
      donor_type: 'bakery',
      donor_contact: '+91-98450-11223',
      pickup_address: '14 Church Street, Shanthala Nagar',
      pickup_instructions: 'Ring service bell at rear alley door.',
      lat: 12.9752,
      lng: 77.6041,
      location: { type: 'Point', coordinates: [77.6041, 12.9752] },
      status: 'available',
      created_at: nowMs - 25 * MIN,
      updated_at: nowMs - 25 * MIN,
    },
    {
      _id: 'don-biryani-02',
      title: 'Vegetable Dum Biryani & Raita Trays',
      description: '4 sealed gastronorm trays from a corporate lunch buffet, untouched and kept hot.',
      category: 'prepared_meals',
      dietary_tags: ['vegetarian', 'halal'],
      quantity: 40,
      unit: 'meals',
      estimated_kg_per_unit: 0.45,
      estimated_meals_per_unit: 1,
      preparation_time: nowMs - 2 * HOUR,
      expires_at: nowMs + 2.5 * HOUR,
      storage_instructions: 'Keep hot above 60°C or refrigerate within 90 mins.',
      donor_id: 'usr-donor-01',
      donor_name: 'Spice Route Kitchen',
      donor_type: 'restaurant',
      donor_contact: '+91-98450-33445',
      pickup_address: '88 Indiranagar 100 Feet Rd',
      pickup_instructions: 'Ask for Chef Arjun at the main counter.',
      lat: 12.9784,
      lng: 77.6408,
      location: { type: 'Point', coordinates: [77.6408, 12.9784] },
      status: 'available',
      created_at: nowMs - 40 * MIN,
      updated_at: nowMs - 40 * MIN,
    },
    {
      _id: 'don-produce-03',
      title: 'Organic Tomatoes, Spinach & Bananas',
      description: 'Surplus ripe produce crates from morning market delivery.',
      category: 'produce',
      dietary_tags: ['vegetarian', 'vegan', 'gluten_free'],
      quantity: 18,
      unit: 'kg',
      estimated_kg_per_unit: 1.0,
      estimated_meals_per_unit: 2.5,
      preparation_time: nowMs - 4 * HOUR,
      expires_at: nowMs + 8 * HOUR,
      storage_instructions: 'Store in cool, ventilated crates.',
      donor_id: 'usr-donor-01',
      donor_name: 'GreenBasket Co-op',
      donor_type: 'grocery',
      donor_contact: '+91-98450-55667',
      pickup_address: '22 Koramangala 4th Block',
      pickup_instructions: 'Loading bay B, bring reusable crates if possible.',
      lat: 12.9352,
      lng: 77.6245,
      location: { type: 'Point', coordinates: [77.6245, 12.9352] },
      status: 'available',
      created_at: nowMs - 1 * HOUR,
      updated_at: nowMs - 1 * HOUR,
    },
    {
      _id: 'don-dairy-04',
      title: 'Chilled Paneer & Curd Packs',
      description: 'Sealed 500g packs, refrigerated at 4°C, best before tonight.',
      category: 'dairy_chilled',
      dietary_tags: ['vegetarian', 'gluten_free'],
      quantity: 16,
      unit: 'packs',
      estimated_kg_per_unit: 0.5,
      estimated_meals_per_unit: 2,
      preparation_time: nowMs - 5 * HOUR,
      expires_at: nowMs + 4 * HOUR,
      storage_instructions: 'Requires insulated bag or cold box (4°C).',
      donor_id: 'usr-donor-01',
      donor_name: 'Nandi Fresh Mart',
      donor_type: 'grocery',
      donor_contact: '+91-98450-77889',
      pickup_address: '5 Malleswaram 8th Cross',
      pickup_instructions: 'Ask at chilled dairy counter.',
      lat: 13.0031,
      lng: 77.5643,
      location: { type: 'Point', coordinates: [77.5643, 13.0031] },
      status: 'available',
      created_at: nowMs - 50 * MIN,
      updated_at: nowMs - 50 * MIN,
    },
    {
      _id: 'don-claimed-05',
      title: 'Assorted Cafe Sandwiches & Fruit Cups',
      description: 'Individually wrapped, ready for immediate shelter distribution.',
      category: 'prepared_meals',
      dietary_tags: ['vegetarian'],
      quantity: 20,
      unit: 'boxes',
      estimated_kg_per_unit: 0.4,
      estimated_meals_per_unit: 1,
      preparation_time: nowMs - 2 * HOUR,
      expires_at: nowMs + 3 * HOUR,
      storage_instructions: 'Keep chilled below 8°C.',
      donor_id: 'usr-donor-01',
      donor_name: 'Third Wave Roasters MG Rd',
      donor_type: 'restaurant',
      donor_contact: '+91-98450-99001',
      pickup_address: '101 MG Road, Bengaluru',
      pickup_instructions: 'Pickup at side takeaway window.',
      lat: 12.9746,
      lng: 77.6095,
      location: { type: 'Point', coordinates: [77.6095, 12.9746] },
      claimed_by_id: 'usr-ngo-01',
      claimed_by_name: 'Akshaya Outreach Trust',
      claimed_by_contact: '+91-99001-44556',
      delivery_address: '42 Jayanagar 3rd Block Shelter, Bengaluru',
      pickup_code: 'FB-4821',
      claimed_at: nowMs - 25 * MIN,
      status: 'claimed',
      created_at: nowMs - 90 * MIN,
      updated_at: nowMs - 25 * MIN,
    },
    {
      _id: 'don-history-06',
      title: 'Community Event Rice & Dal Meals',
      description: 'Surplus sealed meal boxes from neighborhood festival.',
      category: 'prepared_meals',
      dietary_tags: ['vegetarian', 'vegan', 'gluten_free'],
      quantity: 65,
      unit: 'meals',
      estimated_kg_per_unit: 0.5,
      estimated_meals_per_unit: 1,
      preparation_time: nowMs - 10 * HOUR,
      expires_at: nowMs - 2 * HOUR,
      storage_instructions: 'Serve warm.',
      donor_id: 'usr-donor-01',
      donor_name: 'Hearth & Crumb Bakery',
      donor_type: 'individual',
      donor_contact: '+91-98450-22110',
      pickup_address: '42 Jayanagar 3rd Block',
      pickup_instructions: 'Gate #2 security desk.',
      lat: 12.9299,
      lng: 77.5824,
      location: { type: 'Point', coordinates: [77.5824, 12.9299] },
      claimed_by_id: 'usr-ngo-01',
      claimed_by_name: 'Akshaya Outreach Trust',
      delivery_address: '42 Jayanagar 3rd Block Shelter, Bengaluru',
      pickup_code: 'FB-1904',
      claimed_at: nowMs - 7 * HOUR,
      volunteer_id: 'usr-vol-01',
      volunteer_name: 'Ravi Kumar',
      assigned_at: nowMs - 6 * HOUR,
      picked_up_at: nowMs - 5.5 * HOUR,
      delivered_at: nowMs - 4.5 * HOUR,
      completed_at: nowMs - 4 * HOUR,
      status: 'completed',
      created_at: nowMs - 8 * HOUR,
      updated_at: nowMs - 4 * HOUR,
    },
    {
      _id: 'don-history-07',
      title: 'Whole Wheat Buns & Croissants (Last Month)',
      description: 'Morning batch surplus donated to youth shelter.',
      category: 'baked_goods',
      dietary_tags: ['vegetarian'],
      quantity: 30,
      unit: 'loaves',
      estimated_kg_per_unit: 0.35,
      estimated_meals_per_unit: 2,
      preparation_time: nowMs - 32 * DAY,
      expires_at: nowMs - 32 * DAY + 4 * HOUR,
      storage_instructions: 'Dry storage.',
      donor_id: 'usr-donor-01',
      donor_name: 'Hearth & Crumb Bakery',
      donor_type: 'bakery',
      pickup_address: '19 Ulsoor Lake Rd',
      lat: 12.9817,
      lng: 77.6285,
      location: { type: 'Point', coordinates: [77.6285, 12.9817] },
      claimed_by_id: 'usr-ngo-01',
      claimed_by_name: 'Akshaya Outreach Trust',
      delivery_address: '42 Jayanagar 3rd Block Shelter, Bengaluru',
      pickup_code: 'FB-7312',
      claimed_at: nowMs - 32 * DAY + HOUR,
      volunteer_id: 'usr-vol-01',
      volunteer_name: 'Ravi Kumar',
      completed_at: nowMs - 32 * DAY + 3 * HOUR,
      status: 'completed',
      created_at: nowMs - 32 * DAY,
      updated_at: nowMs - 32 * DAY + 3 * HOUR,
    },
    {
      _id: 'don-history-08',
      title: 'Festival Fruit & Millet Boxes (2 Months Ago)',
      description: 'Community surplus distributed to elder care home.',
      category: 'produce',
      dietary_tags: ['vegetarian', 'vegan'],
      quantity: 22,
      unit: 'kg',
      estimated_kg_per_unit: 1.0,
      estimated_meals_per_unit: 2.5,
      preparation_time: nowMs - 62 * DAY,
      expires_at: nowMs - 62 * DAY + 6 * HOUR,
      storage_instructions: 'Cool place.',
      donor_id: 'usr-donor-01',
      donor_name: 'Hearth & Crumb Bakery',
      donor_type: 'grocery',
      pickup_address: '22 Koramangala 4th Block',
      lat: 12.9352,
      lng: 77.6245,
      location: { type: 'Point', coordinates: [77.6245, 12.9352] },
      claimed_by_id: 'usr-ngo-01',
      claimed_by_name: 'Akshaya Outreach Trust',
      delivery_address: '42 Jayanagar 3rd Block Shelter, Bengaluru',
      pickup_code: 'FB-8820',
      completed_at: nowMs - 62 * DAY + 4 * HOUR,
      status: 'completed',
      created_at: nowMs - 62 * DAY,
      updated_at: nowMs - 62 * DAY + 4 * HOUR,
    },
  ];

  await Donation.insertMany(sampleDonations);

  await StatusEvent.insertMany(
    sampleDonations.map((d) => ({
      _id: randomUUID(),
      entity_type: 'donation',
      entity_id: d._id,
      from_status: null,
      to_status: d.status,
      actor: d.donor_name,
      note: 'Seeded historical/active listing',
      created_at: d.created_at,
    }))
  );
}
