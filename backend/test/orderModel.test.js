/**
 * Unit tests: order status workflow and order payload calculation.
 * Run with: npm test   (Node.js built-in test runner)
 */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import {
  ORDER_STATUSES,
  isValidStatusTransition,
  formatOrderPayload,
} from '../src/models/orderModel.js';

describe('Order status transitions', () => {
  test('New order can be accepted or rejected', () => {
    assert.equal(isValidStatusTransition(ORDER_STATUSES.NEW, ORDER_STATUSES.ACCEPTED), true);
    assert.equal(isValidStatusTransition(ORDER_STATUSES.NEW, ORDER_STATUSES.REJECTED), true);
  });

  test('Order follows Accepted -> Preparing -> Ready -> Completed', () => {
    assert.equal(isValidStatusTransition('Accepted', 'Preparing'), true);
    assert.equal(isValidStatusTransition('Preparing', 'Ready'), true);
    assert.equal(isValidStatusTransition('Ready', 'Completed'), true);
  });

  test('Steps cannot be skipped', () => {
    assert.equal(isValidStatusTransition('New', 'Completed'), false);
    assert.equal(isValidStatusTransition('Accepted', 'Ready'), false);
  });

  test('Completed and Rejected orders are final', () => {
    assert.equal(isValidStatusTransition('Completed', 'New'), false);
    assert.equal(isValidStatusTransition('Rejected', 'Accepted'), false);
  });

  test('Missing or unknown statuses are rejected', () => {
    assert.equal(isValidStatusTransition(null, 'Accepted'), false);
    assert.equal(isValidStatusTransition('New', undefined), false);
    assert.equal(isValidStatusTransition('Unknown', 'Accepted'), false);
  });
});

describe('Order payload calculation', () => {
  test('Calculates item totals, subtotal, delivery fee and grand total', () => {
    const order = formatOrderPayload(
      {
        customerName: 'Ali',
        orderType: 'DELIVERY',
        items: [
          { name: 'Burger', quantity: 2, price: 500 },
          { productName: 'Fries', quantity: 1, unitPrice: 200 },
        ],
        discount: 100,
      },
      'ORD-1001'
    );

    assert.equal(order.items[0].total, 1000);
    assert.equal(order.subtotal, 1200);
    assert.equal(order.deliveryFee, 3.5);       // default delivery fee
    assert.equal(order.total, 1200 + 3.5 - 100);
    assert.equal(order.status, ORDER_STATUSES.NEW);
    assert.equal(order.orderNumber, '1001');
  });

  test('Pickup orders have no delivery fee', () => {
    const order = formatOrderPayload(
      { orderType: 'PICKUP', items: [{ name: 'Tea', quantity: 1, price: 150 }] },
      'ORD-2'
    );
    assert.equal(order.deliveryFee, 0);
    assert.equal(order.total, 150);
  });

  test('Fills safe defaults for missing fields', () => {
    const order = formatOrderPayload({}, 'ORD-3');
    assert.equal(order.customerName, 'Guest Customer');
    assert.equal(order.phone, 'N/A');
    assert.deepEqual(order.items, []);
    assert.equal(order.subtotal, 0);
  });
});
