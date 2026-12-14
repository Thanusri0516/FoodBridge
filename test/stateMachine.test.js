import test from 'node:test';
import assert from 'node:assert/strict';
import {
  assertDonationTransition,
  canTransitionDonation,
  ConflictError,
  ValidationError,
} from '../src/domain/stateMachine.js';

test('donation state machine allows full FoodBridge lifecycle transitions', () => {
  assert.equal(canTransitionDonation('available', 'claimed'), true);
  assert.equal(canTransitionDonation('claimed', 'volunteer_assigned'), true);
  assert.equal(canTransitionDonation('volunteer_assigned', 'picked_up'), true);
  assert.equal(canTransitionDonation('picked_up', 'delivered'), true);
  assert.equal(canTransitionDonation('delivered', 'completed'), true);
  assert.equal(canTransitionDonation('picked_up', 'delivery_failed'), true);
  assert.equal(canTransitionDonation('available', 'expired'), true);
  assert.equal(canTransitionDonation('available', 'cancelled'), true);
});

test('donation state machine blocks invalid transitions and terminal states', () => {
  assert.throws(
    () => assertDonationTransition('available', 'picked_up'),
    ConflictError
  );
  assert.throws(
    () => assertDonationTransition('claimed', 'delivered'),
    ConflictError
  );
  assert.throws(
    () => assertDonationTransition('expired', 'available'),
    ConflictError
  );
  assert.throws(
    () => assertDonationTransition('completed', 'cancelled'),
    ConflictError
  );
  assert.throws(
    () => assertDonationTransition('available', 'unknown_state'),
    ValidationError
  );
});
