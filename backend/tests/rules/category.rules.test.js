import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hasDuplicateName, isProtectedCategory } from '../../src/modules/categories/category.rules.js';

const list = [{ id: 1, name: '기본', isDefault: true }, { id: 2, name: '업무', isDefault: false }];

test('BR-02 같은 이름은 중복이고 수정 대상 자신은 제외한다', () => {
  assert.equal(hasDuplicateName(list, '업무'), true);
  assert.equal(hasDuplicateName(list, '업무', 2), false);
  assert.equal(hasDuplicateName(list, '업무', 1), true);
  assert.equal(hasDuplicateName(list, '개인'), false);
  assert.equal(hasDuplicateName([], '업무'), false);
});

test('BR-03 \'기본\'만 보호 대상이다', () => {
  assert.equal(isProtectedCategory(list[0]), true);
  assert.equal(isProtectedCategory(list[1]), false);
});

import { judgeCategoryDeletion } from '../../src/modules/categories/category.rules.js';

test('FR-03-3~5 Q-12 카테고리 삭제 판정: 기본, 공유의 마지막, 공유 중 순', () => {
  const work = list[1];
  const j = (o) => judgeCategoryDeletion({ category: work, sharedCategoryCounts: [], ...o });
  assert.equal(j({}), null);
  assert.equal(j({ category: list[0] }), 'CATEGORY_DEFAULT_IMMUTABLE');
  assert.equal(j({ sharedCategoryCounts: [3, 1] }), 'CATEGORY_SHARED_LAST');
  assert.equal(j({ sharedCategoryCounts: [2] }), 'CATEGORY_SHARED');
  assert.equal(j({ category: list[0], sharedCategoryCounts: [1] }), 'CATEGORY_DEFAULT_IMMUTABLE');
});
