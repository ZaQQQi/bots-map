import assert from 'node:assert/strict';
import test from 'node:test';
import { lastDueDeadline, shouldRunSchedule } from '../src/lib/backupSchedule.mjs';

const friday = Date.parse('2026-12-11T22:30:00+03:00');

test('finds Friday deadline after opening on Saturday or Monday', () => {
  const saturday = Date.parse('2026-12-12T10:00:00+03:00');
  const monday = Date.parse('2026-12-14T10:00:00+03:00');
  const saturdayDue = lastDueDeadline(['fri'], '22:30', saturday);
  const mondayDue = lastDueDeadline(['fri'], '22:30', monday);
  assert.equal(saturdayDue, friday);
  assert.equal(mondayDue, friday);
  assert.equal(shouldRunSchedule(null, saturdayDue), true);
  assert.equal(shouldRunSchedule(new Date(saturday).toISOString(), mondayDue), false);
});

test('returns only the latest deadline after multiple schedule misses', () => {
  const saturday = Date.parse('2026-12-19T10:00:00+03:00');
  const priorScheduled = Date.parse('2026-11-27T22:30:00+03:00');
  const latestFriday = Date.parse('2026-12-18T22:30:00+03:00');
  const due = lastDueDeadline(['fri'], '22:30', saturday);
  assert.equal(due, latestFriday);
  assert.ok(due > priorScheduled);
  assert.equal(shouldRunSchedule(new Date(priorScheduled).toISOString(), due), true);
  assert.equal(shouldRunSchedule(new Date(saturday).toISOString(), due), false);
});

test('uses the previous weekly deadline before today’s scheduled time', () => {
  const fridayBefore = Date.parse('2026-12-11T22:29:00+03:00');
  assert.equal(lastDueDeadline(['fri'], '22:30', fridayBefore), Date.parse('2026-12-04T22:30:00+03:00'));
});
