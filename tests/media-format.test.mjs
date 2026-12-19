import test from 'node:test';
import assert from 'node:assert';
import { formatTime, localDigits, totalMinutes, hoursMinutes } from '../js/services/media-format.js';
test('times', () => {
  assert.strictEqual(formatTime(0), '0:00');
  assert.strictEqual(formatTime(9), '0:09');
  assert.strictEqual(formatTime(75.9), '1:15');
  assert.strictEqual(formatTime(3725), '1:02:05');
  for (const bad of [NaN, -1, Infinity, null, undefined, 'x']) assert.strictEqual(formatTime(bad), '0:00');
});
test('Bangla digits only in Bangla', () => {
  assert.strictEqual(localDigits('bn', '12:05'), '১২:০৫');
  assert.strictEqual(localDigits('en', '12:05'), '12:05');
});
test('total length skips unknown durations', () => {
  assert.strictEqual(totalMinutes([{ duration: 90 }, { duration: null }, { duration: 30 }]), 2);
  assert.strictEqual(totalMinutes([{ duration: null }]), null);
  assert.strictEqual(totalMinutes([]), null);
  assert.deepStrictEqual(hoursMinutes(125), { h: 2, m: 5 });
});
