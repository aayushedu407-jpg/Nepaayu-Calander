import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  buildAlertsSnapshotKey,
  isAlertsBadgeVisible,
} from './alertsBadge';

test('buildAlertsSnapshotKey is deterministic regardless of ID order', () => {
  const a = buildAlertsSnapshotKey('2083-09-10', ['b2', 'b1'], ['r3', 'r1']);
  const b = buildAlertsSnapshotKey('2083-09-10', ['b1', 'b2'], ['r1', 'r3']);
  assert.equal(a, b);
});

test('isAlertsBadgeVisible hides badge when count is zero or snapshot already seen', () => {
  const key = buildAlertsSnapshotKey('2083-09-10', ['b1'], ['r1']);
  assert.equal(isAlertsBadgeVisible(0, key, null), false);
  assert.equal(isAlertsBadgeVisible(2, key, null), true);
  assert.equal(isAlertsBadgeVisible(2, key, key), false);
});

test('isAlertsBadgeVisible re-appears when a new due alert arrives or the date advances', () => {
  const morningKey = buildAlertsSnapshotKey('2083-09-10', ['b1'], ['r1']);
  const afternoonKey = buildAlertsSnapshotKey('2083-09-10', ['b1'], ['r1', 'r2']);
  const nextDayKey = buildAlertsSnapshotKey('2083-09-11', ['b1'], ['r1']);

  assert.equal(isAlertsBadgeVisible(3, afternoonKey, morningKey), true);
  assert.equal(isAlertsBadgeVisible(2, nextDayKey, morningKey), true);
});
