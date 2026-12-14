export const DONATION_STATUSES = [
  'available',
  'claimed',
  'volunteer_assigned',
  'picked_up',
  'delivered',
  'completed',
  'expired',
  'cancelled',
  'delivery_failed',
];

export const DONATION_TRANSITIONS = Object.freeze({
  available: ['claimed', 'expired', 'cancelled'],
  claimed: ['volunteer_assigned', 'available', 'expired', 'cancelled'],
  volunteer_assigned: ['picked_up', 'claimed', 'expired', 'delivery_failed'],
  picked_up: ['delivered', 'delivery_failed'],
  delivered: ['completed', 'delivery_failed'],
  completed: [],
  expired: [],
  cancelled: [],
  delivery_failed: [],
});

export class AppError extends Error {
  constructor(message, statusCode = 400, code = 'BAD_REQUEST') {
    super(message);
    this.name = this.constructor.name;
    this.statusCode = statusCode;
    this.code = code;
  }
}

export class ValidationError extends AppError {
  constructor(message) {
    super(message, 400, 'VALIDATION_ERROR');
  }
}

export class UnauthorizedError extends AppError {
  constructor(message = 'Authentication required') {
    super(message, 401, 'UNAUTHORIZED');
  }
}

export class ForbiddenError extends AppError {
  constructor(message = 'Insufficient permissions for this action') {
    super(message, 403, 'FORBIDDEN');
  }
}

export class NotFoundError extends AppError {
  constructor(message) {
    super(message, 404, 'NOT_FOUND');
  }
}

export class ConflictError extends AppError {
  constructor(message) {
    super(message, 409, 'CONFLICT');
  }
}

/**
 * Validate whether a donation status transition is permitted.
 * @param {string} fromStatus
 * @param {string} toStatus
 * @returns {boolean}
 */
export function canTransitionDonation(fromStatus, toStatus) {
  const allowed = DONATION_TRANSITIONS[fromStatus];
  return Array.isArray(allowed) && allowed.includes(toStatus);
}

/**
 * Assert that a donation status transition is valid, or throw ConflictError.
 * @param {string} fromStatus
 * @param {string} toStatus
 */
export function assertDonationTransition(fromStatus, toStatus) {
  if (!DONATION_STATUSES.includes(toStatus)) {
    throw new ValidationError(`Unknown donation status: ${toStatus}`);
  }
  if (!canTransitionDonation(fromStatus, toStatus)) {
    throw new ConflictError(
      `Invalid status transition from '${fromStatus}' to '${toStatus}'`
    );
  }
}
