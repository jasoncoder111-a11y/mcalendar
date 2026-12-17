import { describe, expect, it } from 'vitest';
import {
  allCategoryIds, buildIdsQuery, ownerCheckState, periodProblem, periodQuery, selectAll, statusesQuery, toggleCategory, toggleOwner,
} from '../src/features/schedules/filter/filterTree.js';
import { categoryLabel, ownerLabel } from '../src/features/schedules/scheduleMeta.js';

// 같은 이름 '업무'가 소유자별로 따로 있다 (VR-02)
const owners = [
  { owner: { id: 1, email: 'a@x.com' }, isOwn: true, categories: [{ id: 10, name: '기본' }, { id: 11, name: '업무' }] },
  { owner: { id: 2, email: 'b@x.com' }, isOwn: false, categories: [{ id: 21, name: '업무' }] },
  { owner: { id: 3, email: 'c@x.com' }, isOwn: false, categories: [] },
];

describe('선택 상태', () => {
  it('처음에는 모두 선택', () => {
    const sel = selectAll(owners);
    expect([...sel].sort()).toEqual([10, 11, 21]);
    expect(allCategoryIds(owners).size).toBe(3);
    expect(owners.map((o) => ownerCheckState(o, sel))).toEqual(['all', 'all', 'none']);
  });
  it('일부 선택은 some', () => {
    expect(ownerCheckState(owners[0], new Set([10]))).toBe('some');
    expect(ownerCheckState(owners[0], new Set())).toBe('none');
  });
  it('사용자 클릭: 전체 해제, 일부·없음이면 전체 선택', () => {
    const all = selectAll(owners);
    const off = toggleOwner(owners, all, 1);
    expect([...off]).toEqual([21]);
    const on = toggleOwner(owners, new Set([10]), 1); // [~] → 전체 선택
    expect([...on].sort()).toEqual([10, 11]);
    expect(toggleOwner(owners, off, 1).has(11)).toBe(true);
  });
  it('없는 사용자·카테고리 없는 사용자는 그대로', () => {
    const all = selectAll(owners);
    expect(toggleOwner(owners, all, 99)).toBe(all);
    expect(toggleOwner(owners, all, 3)).toEqual(all);
  });
  it('카테고리 토글은 원본을 바꾸지 않는다', () => {
    const base = new Set([10]);
    expect([...toggleCategory(base, 11)].sort()).toEqual([10, 11]);
    expect([...toggleCategory(base, 10)]).toEqual([]);
    expect([...base]).toEqual([10]);
  });
});

describe('서버 쿼리용 ids', () => {
  it('모두 선택이면 생략', () => {
    expect(buildIdsQuery(owners, selectAll(owners))).toEqual({ ownerIds: undefined, categoryIds: undefined });
  });
  it('사용자 하나 해제: 그 사용자의 카테고리가 빠진다 (FR-07의 1번)', () => {
    expect(buildIdsQuery(owners, new Set([10, 11]))).toEqual({ ownerIds: [1], categoryIds: [10, 11] });
  });
  it('카테고리 하나 해제: 사용자는 남고 같은 이름 카테고리는 소유자별로 구분 (FR-07의 4번)', () => {
    expect(buildIdsQuery(owners, new Set([10, 21]))).toEqual({ ownerIds: [1, 2], categoryIds: [10, 21] });
  });
  it('모두 해제하면 빈 배열 (FR-07의 3번)', () => {
    expect(buildIdsQuery(owners, new Set())).toEqual({ ownerIds: [], categoryIds: [] });
  });
  it('목록이 비어 있으면(불러오기 실패 등) 생략', () => {
    expect(buildIdsQuery([], new Set())).toEqual({ ownerIds: undefined, categoryIds: undefined });
  });
  it('트리에 없는 id는 무시', () => {
    expect(buildIdsQuery(owners, new Set([10, 11, 21, 999]))).toEqual({ ownerIds: undefined, categoryIds: undefined });
  });
});

describe('기간·상태', () => {
  it('기간 검사', () => {
    expect(periodProblem('', '')).toBeNull();
    expect(periodProblem('2026-12-01', '')).toBe('incomplete');
    expect(periodProblem('', '2026-12-01')).toBe('incomplete');
    expect(periodProblem('2026-02-30', '2026-03-01')).toBe('invalid');
    expect(periodProblem('2026-12-05', '2026-12-01')).toBe('reversed');
    expect(periodProblem('2026-12-01', '2026-12-01')).toBeNull();
  });
  it('문제가 있으면 기간을 보내지 않는다', () => {
    expect(periodQuery('2026-12-01', '2026-12-31')).toEqual({ from: '2026-12-01', to: '2026-12-31' });
    expect(periodQuery('2026-12-01', '')).toEqual({ from: undefined, to: undefined });
    expect(periodQuery('', '')).toEqual({ from: undefined, to: undefined });
    expect(periodQuery('2026-12-09', '2026-12-01')).toEqual({ from: undefined, to: undefined });
  });
  it('상태가 없으면 생략', () => {
    expect(statusesQuery([])).toBeUndefined();
    expect(statusesQuery(['overdue'])).toEqual(['overdue']);
  });
});

describe('표시 이름', () => {
  it('소유자 라벨', () => {
    expect(ownerLabel({ email: 'a@x.com' }, true)).toBe('나');
    expect(ownerLabel({ email: 'bob@x.com' }, false)).toBe('bob');
    expect(ownerLabel({ email: 'noat' }, false)).toBe('noat');
    expect(ownerLabel(undefined, false)).toBe('?');
  });
  it('카테고리 열', () => {
    expect(categoryLabel({ owner: { email: 'a@x.com' }, isOwn: true, category: { name: '업무' } })).toBe('나/업무');
    expect(categoryLabel({ owner: { email: 'b@x.com' }, isOwn: false, category: { name: '업무' } })).toBe('b/업무');
  });
});
