import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getBoundingBox,
  haversineDistanceKm,
  isValidCoordinates,
} from '../src/domain/geo.js';

test('isValidCoordinates validates bounds and types', () => {
  assert.equal(isValidCoordinates(12.9716, 77.5946), true);
  assert.equal(isValidCoordinates(-90, 180), true);
  assert.equal(isValidCoordinates(91, 0), false);
  assert.equal(isValidCoordinates(0, -181), false);
  assert.equal(isValidCoordinates(NaN, 77), false);
});

test('haversineDistanceKm returns 0 for identical points', () => {
  assert.equal(haversineDistanceKm(12.9716, 77.5946, 12.9716, 77.5946), 0);
});

test('haversineDistanceKm computes realistic city distances', () => {
  // MG Road (12.9716, 77.5946) to Indiranagar (12.9784, 77.6408) ~ 5.06 km
  const dist = haversineDistanceKm(12.9716, 77.5946, 12.9784, 77.6408);
  assert.ok(dist > 4.8 && dist < 5.3, `Expected ~5.06 km, got ${dist}`);
});

test('getBoundingBox contains points within radiusKm', () => {
  const centerLat = 12.9716;
  const centerLng = 77.5946;
  const box = getBoundingBox(centerLat, centerLng, 6);
  // Indiranagar is ~5.06 km away, must be inside 6 km bounding box
  assert.ok(12.9784 >= box.minLat && 12.9784 <= box.maxLat);
  assert.ok(77.6408 >= box.minLng && 77.6408 <= box.maxLng);
});
