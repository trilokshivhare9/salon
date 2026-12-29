import assert from 'node:assert/strict';
import test from 'node:test';
import {
  computeEndTime12h,
  formatCategoryEmoji,
  formatFirstName,
  formatSalonDisplayName,
  getCategoryColorTone,
  isSlotWithinMinutes,
  splitQuickAndStandardSlots,
} from '../js/modules/whatsapp-web-flow/utils/booking-helpers.js';

test('formatFirstName and computeEndTime12h format stylist and booking window cleanly', () => {
  assert.equal(formatFirstName('Aarav Sharma'), 'Aarav');
  assert.equal(formatFirstName('  Trilok  '), 'Trilok');
  assert.equal(computeEndTime12h('09:30', 45), '10:15 AM');
  assert.equal(getCategoryColorTone('Beard & Shave'), 'sky');
  assert.equal(getCategoryColorTone('Hair Color'), 'rose');
});

test('formatCategoryEmoji preserves custom emojis and guesses fallback emojis cleanly', () => {
  assert.equal(formatCategoryEmoji('🧔', 'Beard & Shave'), '🧔');
  assert.equal(formatCategoryEmoji(null, 'Beard & Shave'), '🧔');
  assert.equal(formatCategoryEmoji('palette', 'Hair Color'), '🎨');
});

test('formatSalonDisplayName normalizes lowercase names cleanly', () => {
  assert.equal(formatSalonDisplayName('trilok'), 'Trilok');
  assert.equal(formatSalonDisplayName('Luxe Studio'), 'Luxe Studio');
});

test('splitQuickAndStandardSlots separates <=15m quick slots from standard slots', () => {
  const now = new Date('2026-12-30T03:30:00Z'); // 09:00 AM IST
  const slots = [
    { startTime: '09:05', endTime: '09:35' }, // +5m -> Quick
    { startTime: '09:15', endTime: '09:45' }, // +15m -> Quick
    { startTime: '09:30', endTime: '10:00' }, // +30m -> Standard
    { startTime: '14:00', endTime: '14:30' }, // Standard
  ];

  const { quickSlots, standardSlots } = splitQuickAndStandardSlots(
    slots,
    '2026-12-30',
    'Asia/Kolkata',
    15,
    now,
  );

  assert.deepEqual(
    quickSlots.map((s) => [s.startTime, s.minsLeft]),
    [
      ['09:05', 5],
      ['09:15', 15],
    ],
  );
  assert.deepEqual(
    standardSlots.map((s) => s.startTime),
    ['09:30', '14:00'],
  );

  // Tomorrow has zero quick slots
  const tmrw = splitQuickAndStandardSlots(
    slots,
    '2026-12-31',
    'Asia/Kolkata',
    15,
    now,
  );
  assert.equal(tmrw.quickSlots.length, 0);
  assert.equal(tmrw.standardSlots.length, 4);

  assert.equal(
    isSlotWithinMinutes('2026-12-30', '09:15', 'Asia/Kolkata', 15, now),
    true,
  );
  assert.equal(
    isSlotWithinMinutes('2026-12-30', '09:30', 'Asia/Kolkata', 15, now),
    false,
  );
});
