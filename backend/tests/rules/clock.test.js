import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createClock } from '../../src/common/clock.js';

test('FR-06-4 한국 시간 23:59에는 전날, 00:00에는 다음 날', () => {
  const at = (iso) => createClock('Asia/Seoul', () => new Date(iso)).today();
  assert.equal(at('2026-12-15T14:59:00Z'), '2026-12-15');
  assert.equal(at('2026-12-15T15:00:00Z'), '2026-12-16');
});
