/**
 * Frontend unit tests: currency / date formatting helpers used across the UI.
 * Run with: npm test   (Node.js built-in test runner)
 */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { formatCurrency, formatTime, formatDate } from '../src/utils/formatters.js';

describe('formatCurrency', () => {
  test('formats amounts in Pakistani Rupees with thousands separator', () => {
    assert.equal(formatCurrency(1500), 'Rs. 1,500');
    assert.equal(formatCurrency(250), 'Rs. 250');
  });

  test('keeps up to 2 decimal places', () => {
    assert.equal(formatCurrency(99.5), 'Rs. 99.5');
    assert.equal(formatCurrency(10.256), 'Rs. 10.26');
  });

  test('handles missing or invalid values as Rs. 0', () => {
    assert.equal(formatCurrency(undefined), 'Rs. 0');
    assert.equal(formatCurrency(null), 'Rs. 0');
    assert.equal(formatCurrency('abc'), 'Rs. 0');
  });
});

describe('formatTime / formatDate', () => {
  test('return empty string for missing input', () => {
    assert.equal(formatTime(''), '');
    assert.equal(formatDate(null), '');
  });

  test('formatDate includes the year', () => {
    assert.match(formatDate('2026-12-22T10:30:00Z'), /2026/);
  });

  test('formatTime returns a non-empty time string', () => {
    assert.ok(formatTime('2026-12-22T10:30:00Z').length > 0);
  });
});
