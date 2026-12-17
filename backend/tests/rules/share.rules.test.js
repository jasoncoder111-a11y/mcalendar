import { test } from 'node:test';
import assert from 'node:assert/strict';
import { narrowToVisible, selectVisibleCategoryIds } from '../../src/modules/schedules/schedule.rules.js';

test('PR-11 범위 밖 id는 오류 없이 빠진다', () => {
  assert.deepEqual(narrowToVisible([1, 2, 3], [2, 9, 3]), [2, 3]);
  assert.deepEqual(narrowToVisible([1, 2, 3], [9]), []);
});

test('VR-03 선택이 없으면 범위 전체, 빈 선택이면 결과 없음, 중복은 하나로', () => {
  assert.deepEqual(narrowToVisible([1, 2], undefined), [1, 2]);
  assert.deepEqual(narrowToVisible([1, 2], []), []);
  assert.deepEqual(narrowToVisible([1, 2], [2, 2, 1]), [2, 1]);
});

test('PR-11 교집합은 입력을 바꾸지 않는다', () => {
  const visible = [1, 2];
  narrowToVisible(visible, [1]).push(99);
  narrowToVisible(visible, undefined).push(99);
  assert.deepEqual(visible, [1, 2]);
});

import {
  isReasonValid, findShareRequestBlocker, canTransitionRequest, judgeShareRequestAction,
  judgeShareAction, hasAnyCategory, diffSharedCategories, REASON_MAX_LENGTH,
} from '../../src/modules/shares/share.rules.js';

const visible = [{ id: 10, ownerId: 1 }, { id: 11, ownerId: 1 }, { id: 21, ownerId: 2 }, { id: 31, ownerId: 3 }];

test('VR-01~VR-03 FR-07-1~3 사용자·카테고리 선택과 범위의 교집합은 둘 다 만족하는 카테고리다', () => {
  assert.deepEqual(selectVisibleCategoryIds(visible), [10, 11, 21, 31]); // 처음에는 모두 선택
  assert.deepEqual(selectVisibleCategoryIds(visible, { ownerIds: [1, 2] }), [10, 11, 21]); // C 해제
  assert.deepEqual(selectVisibleCategoryIds(visible, { categoryIds: [10, 11, 31] }), [10, 11, 31]); // B의 카테고리 해제
  assert.deepEqual(selectVisibleCategoryIds(visible, { ownerIds: [2], categoryIds: [10] }), []); // AND
  assert.deepEqual(selectVisibleCategoryIds(visible, { ownerIds: [] }), []); // FR-07-3
  assert.deepEqual(selectVisibleCategoryIds(visible, { categoryIds: [] }), []);
  assert.deepEqual(selectVisibleCategoryIds(visible, { ownerIds: [9], categoryIds: [99] }), []); // PR-11 범위 밖
  assert.deepEqual(selectVisibleCategoryIds([], {}), []);
});

test('BR-10 FR-13-2 이유는 앞뒤 공백을 뺀 1~200자', () => {
  assert.equal(REASON_MAX_LENGTH, 200);
  assert.equal(isReasonValid('가'.repeat(200)), true);
  assert.equal(isReasonValid(` ${'가'.repeat(200)} `), true);
  assert.equal(isReasonValid('가'.repeat(201)), false);
  assert.equal(isReasonValid('😀'.repeat(200)), true); // 문자 단위
  assert.equal(isReasonValid(''), false);
  assert.equal(isReasonValid('   '), false);
  assert.equal(isReasonValid(undefined), false);
});

test('Q-19 Q-05 Q-06 새 요청을 막는 사유는 자기 자신, 대기 요청, 공유 중 순서다', () => {
  const base = { requesterId: 1, ownerId: 2, hasPendingRequest: false, hasActiveShare: false };
  assert.equal(findShareRequestBlocker(base), null);
  assert.equal(findShareRequestBlocker({ ...base, ownerId: 1 }), 'SHARE_REQUEST_SELF');
  assert.equal(findShareRequestBlocker({ ...base, hasPendingRequest: true, hasActiveShare: true }), 'SHARE_REQUEST_ALREADY_PENDING');
  assert.equal(findShareRequestBlocker({ ...base, hasActiveShare: true }), 'SHARE_ALREADY_ACTIVE');
});

test('SH-03 6절 상태도: 요청은 pending에서만 승인·거절·철회로 바뀐다', () => {
  for (const to of ['approved', 'rejected', 'withdrawn']) assert.equal(canTransitionRequest('pending', to), true);
  assert.equal(canTransitionRequest('pending', 'pending'), false);
  for (const from of ['approved', 'rejected', 'withdrawn']) assert.equal(canTransitionRequest(from, 'approved'), false);
  assert.equal(canTransitionRequest('unknown', 'approved'), false);
});

test('FR-14-4 FR-13-6 요청 처리: 당사자 아님 404, 역할 다름 403, 처리됨 409', () => {
  const req = { requesterId: 1, ownerId: 2, status: 'pending' };
  assert.equal(judgeShareRequestAction(req, 2, 'approve'), null);
  assert.equal(judgeShareRequestAction(req, 2, 'reject'), null);
  assert.equal(judgeShareRequestAction(req, 1, 'withdraw'), null);
  assert.equal(judgeShareRequestAction(null, 2, 'approve'), 'SHARE_REQUEST_NOT_FOUND');
  assert.equal(judgeShareRequestAction(req, 3, 'approve'), 'SHARE_REQUEST_NOT_FOUND');
  assert.equal(judgeShareRequestAction(req, 1, 'approve'), 'SHARE_REQUEST_FORBIDDEN');
  assert.equal(judgeShareRequestAction(req, 2, 'withdraw'), 'SHARE_REQUEST_FORBIDDEN');
  assert.equal(judgeShareRequestAction({ ...req, status: 'rejected' }, 2, 'approve'), 'SHARE_REQUEST_ALREADY_PROCESSED');
  assert.equal(judgeShareRequestAction({ ...req, status: 'withdrawn' }, 1, 'withdraw'), 'SHARE_REQUEST_ALREADY_PROCESSED');
});

test('FR-16-3~4 FR-17 공유 처리: 당사자 아님 404, 역할 다름 403, 종료됨 409', () => {
  const share = { requesterId: 1, ownerId: 2, status: 'active' };
  assert.equal(judgeShareAction(share, 1, 'cancel'), null);
  assert.equal(judgeShareAction(share, 2, 'stop'), null);
  assert.equal(judgeShareAction(share, 2, 'changeCategories'), null);
  assert.equal(judgeShareAction(null, 1, 'cancel'), 'SHARE_NOT_FOUND');
  assert.equal(judgeShareAction(share, 3, 'stop'), 'SHARE_NOT_FOUND');
  assert.equal(judgeShareAction(share, 2, 'cancel'), 'SHARE_FORBIDDEN');
  assert.equal(judgeShareAction(share, 1, 'stop'), 'SHARE_FORBIDDEN');
  assert.equal(judgeShareAction(share, 1, 'changeCategories'), 'SHARE_FORBIDDEN');
  assert.equal(judgeShareAction({ ...share, status: 'ended' }, 1, 'cancel'), 'SHARE_ALREADY_ENDED');
});

test('BR-11 Q-06 카테고리는 하나 이상이어야 하고 변경은 추가·제외 목록으로 나뉜다', () => {
  assert.equal(hasAnyCategory([]), false);
  assert.equal(hasAnyCategory([1]), true);
  assert.deepEqual(diffSharedCategories([1, 2], [2, 3]), { added: [3], removed: [1] });
  assert.deepEqual(diffSharedCategories([1], [1]), { added: [], removed: [] });
});
