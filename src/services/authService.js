import { randomUUID } from 'node:crypto';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { User } from '../models/User.js';
import {
  ConflictError,
  UnauthorizedError,
  ValidationError,
} from '../domain/stateMachine.js';

export const VALID_ROLES = ['donor', 'ngo', 'volunteer'];
const JWT_SECRET = process.env.JWT_SECRET || 'foodbridge-dev-secret-key';
const JWT_EXPIRES_IN = '7d';

function signUserToken(user) {
  return jwt.sign(
    {
      sub: user._id || user.id,
      role: user.role,
      name: user.name,
      email: user.email,
    },
    JWT_SECRET,
    { expiresIn: JWT_EXPIRES_IN }
  );
}

export function verifyAuthToken(token) {
  try {
    return jwt.verify(token, JWT_SECRET);
  } catch {
    throw new UnauthorizedError('Invalid or expired authentication token');
  }
}

export function serializeUser(doc) {
  return {
    id: doc._id || doc.id,
    name: doc.name,
    email: doc.email,
    role: doc.role,
    organization_name: doc.organization_name || '',
    phone: doc.phone || '',
    address: doc.address || '',
    lat: doc.lat ?? 12.9716,
    lng: doc.lng ?? 77.5946,
    created_at: doc.created_at,
  };
}

/**
 * Register a new Donor, NGO, or Volunteer user.
 * @param {object} payload
 * @param {number} [nowMs]
 */
export async function registerUser(payload, nowMs = Date.now()) {
  if (!payload || typeof payload !== 'object') {
    throw new ValidationError('Request body must be a JSON object');
  }

  const name = String(payload.name ?? '').trim();
  const email = String(payload.email ?? '').trim().toLowerCase();
  const password = String(payload.password ?? '');
  const role = String(payload.role ?? '').trim().toLowerCase();
  const organizationName = String(payload.organization_name ?? '').trim();
  const phone = String(payload.phone ?? '').trim();
  const address = String(payload.address ?? '').trim();
  const lat = Number.isFinite(Number(payload.lat)) ? Number(payload.lat) : 12.9716;
  const lng = Number.isFinite(Number(payload.lng)) ? Number(payload.lng) : 77.5946;

  if (!name || name.length < 2) {
    throw new ValidationError('Name must be at least 2 characters');
  }
  if (!email || !email.includes('@')) {
    throw new ValidationError('A valid email address is required');
  }
  if (!password || password.length < 6) {
    throw new ValidationError('Password must be at least 6 characters');
  }
  if (!VALID_ROLES.includes(role)) {
    throw new ValidationError(`Role must be one of: ${VALID_ROLES.join(', ')}`);
  }

  const existing = await User.findOne({ email }).lean();
  if (existing) {
    throw new ConflictError('An account with this email already exists');
  }

  const passwordHash = await bcrypt.hash(password, 10);
  const id = `usr-${randomUUID().slice(0, 8)}`;

  const created = await User.create({
    _id: id,
    name,
    email,
    password_hash: passwordHash,
    role,
    organization_name: organizationName || name,
    phone,
    address,
    lat,
    lng,
    created_at: nowMs,
  });

  const user = serializeUser(created.toObject());
  const token = signUserToken(user);
  return { user, token };
}

/**
 * Authenticate a user by email and password and issue a JWT.
 * @param {object} payload
 */
export async function loginUser(payload) {
  if (!payload || typeof payload !== 'object') {
    throw new ValidationError('Request body must be a JSON object');
  }
  const email = String(payload.email ?? '').trim().toLowerCase();
  const password = String(payload.password ?? '');

  if (!email || !password) {
    throw new ValidationError('Email and password are required');
  }

  const doc = await User.findOne({ email }).lean();
  if (!doc) {
    throw new UnauthorizedError('Invalid email or password');
  }

  const valid = await bcrypt.compare(password, doc.password_hash);
  if (!valid) {
    throw new UnauthorizedError('Invalid email or password');
  }

  const user = serializeUser(doc);
  const token = signUserToken(user);
  return { user, token };
}

export async function getUserById(userId) {
  const doc = await User.findById(userId).lean();
  if (!doc) {
    throw new UnauthorizedError('User account not found');
  }
  return serializeUser(doc);
}
