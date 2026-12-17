import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { startTestApp } from '../helpers/test-app.js';
import { insertUser, insertCategory, categoryIdByName, insertShare } from '../helpers/fixtures.js';
import * as shares from '../../src/modules/shares/share.repository.js';
import { narrowToVisible } from '../../src/modules/schedules/schedule.rules.js';

let app; let a; let b; let c; let bWork; let bPrivate; let bDefault; let aWork;
before(async () => { app = await startTestApp(); });
after(() => app.close());
// SC-17 사전 조건: 사용자 A, B, C. B에서 A로 '업무'만 공유
beforeEach(async () => {
  await app.pool.query('TRUNCATE users RESTART IDENTITY CASCADE');
  a = await insertUser(app.pool, 'a@x.com');
  b = await insertUser(app.pool, 'b@x.com');
  c = await insertUser(app.pool, 'c@x.com');
  aWork = await insertCategory(app.pool, a, '업무');
  bWork = await insertCategory(app.pool, b, '업무');
  bPrivate = await insertCategory(app.pool, b, '개인');
  bDefault = await categoryIdByName(app.pool, b, '기본');
});
const scope = (userId) => shares.findVisibleCategoryIds(app.pool, userId);

test('FR-15-1 승인되지 않은 카테고리 id는 범위에 없다', async () => {
  const shareId = await insertShare(app.pool, { requesterId: a, ownerId: b, categoryIds: [bWork] });
  const visible = await scope(a);
  assert.ok(visible.includes(bWork));
  assert.ok(!visible.includes(bPrivate));
  assert.ok(!visible.includes(bDefault));
  assert.equal(await shares.countSharedCategories(app.pool, shareId), 1);
});

test('SH-01 자신의 카테고리는 항상 포함되고 공유받지 않은 사용자 것은 없다', async () => {
  const own = (await app.pool.query('SELECT id FROM categories WHERE owner_id = $1', [a])).rows.map((r) => r.id);
  assert.deepEqual(await scope(a), own.sort((x, y) => x - y));
  assert.deepEqual(await scope(c), (await app.pool.query('SELECT id FROM categories WHERE owner_id = $1 ORDER BY id', [c])).rows.map((r) => r.id));
  await insertShare(app.pool, { requesterId: a, ownerId: b, categoryIds: [bWork] });
  assert.ok(!(await scope(c)).includes(bWork)); // 제3자는 볼 수 없다
  assert.ok(!(await scope(b)).includes(aWork)); // 공유는 단방향이다
});

test('SH-01 ended 공유와 그 카테고리는 범위에서 빠진다', async () => {
  await insertShare(app.pool, { requesterId: a, ownerId: b, categoryIds: [bWork], status: 'ended' });
  const visible = await scope(a);
  assert.ok(!visible.includes(bWork));
  assert.ok(visible.includes(aWork));
  // shared_categories가 남아 있어도 ended 공유는 제외한다
  const shareId = await insertShare(app.pool, { requesterId: a, ownerId: b, categoryIds: [bWork] });
  await app.pool.query("UPDATE shares SET status = 'ended', ended_at = now() WHERE id = $1", [shareId]);
  assert.ok(!(await scope(a)).includes(bWork));
});

test('PR-11 교집합 함수가 범위 밖 id를 오류 없이 제외한다', async () => {
  await insertShare(app.pool, { requesterId: a, ownerId: b, categoryIds: [bWork] });
  const visible = await scope(a);
  assert.deepEqual(narrowToVisible(visible, [bWork, bPrivate, bDefault, 99999]), [bWork]);
});

test('FR-03-5 카테고리·\'기본\'의 공유 여부와 공유 중인 공유 id', async () => {
  const shareId = await insertShare(app.pool, { requesterId: a, ownerId: b, categoryIds: [bWork] });
  assert.equal(await shares.isCategorySharedOut(app.pool, bWork), true);
  assert.equal(await shares.isCategorySharedOut(app.pool, bPrivate), false);
  assert.equal(await shares.isDefaultCategorySharedOut(app.pool, b), false);
  assert.deepEqual(await shares.findActiveShareIdsByCategory(app.pool, bWork), [shareId]);
  await insertShare(app.pool, { requesterId: c, ownerId: b, categoryIds: [bDefault, bWork] });
  assert.equal(await shares.isDefaultCategorySharedOut(app.pool, b), true);
  assert.equal((await shares.findActiveShareIdsByCategory(app.pool, bWork)).length, 2);
});

test('Q-12 ended 공유의 카테고리는 공유 중이 아니다. 공유 수를 센다', async () => {
  await insertShare(app.pool, { requesterId: a, ownerId: b, categoryIds: [bWork], status: 'ended' });
  assert.equal(await shares.isCategorySharedOut(app.pool, bWork), false);
  const shareId = await insertShare(app.pool, { requesterId: c, ownerId: b, categoryIds: [bWork, bPrivate] });
  assert.equal(await shares.countSharedCategories(app.pool, shareId), 2);
  assert.equal(await shares.countSharedCategories(app.pool, 99999), 0);
});

test('Q-07 여러 공유를 받는 사용자의 범위는 합집합이다', async () => {
  const cWork = await insertCategory(app.pool, c, '업무');
  await insertShare(app.pool, { requesterId: a, ownerId: b, categoryIds: [bWork] });
  await insertShare(app.pool, { requesterId: a, ownerId: c, categoryIds: [cWork] });
  const visible = await scope(a);
  assert.ok(visible.includes(bWork) && visible.includes(cWork) && visible.includes(aWork));
  assert.equal(new Set(visible).size, visible.length);
});
