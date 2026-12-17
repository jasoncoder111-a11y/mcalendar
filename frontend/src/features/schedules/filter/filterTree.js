// 사용자·카테고리 선택 트리의 순수 계산 (WF 3.2, FR-07, VR-01~VR-03). React를 모르므로 단위 테스트한다
// owners: GET /visible-categories 응답 [{ owner: { id, email }, isOwn, categories: [{ id, name, isDefault }] }]
// selected: 선택된 카테고리 id의 Set. 카테고리 id는 소유자와 무관하게 유일하므로 이것만으로 트리 전체를 나타낸다
import { compareDates, isValidDateString } from '../../../utils/date.js';

export const allCategoryIds = (owners) => new Set(owners.flatMap((o) => o.categories.map((c) => c.id)));

// 처음에는 모두 선택 (VR-03, FR-07의 1번)
export const selectAll = (owners) => allCategoryIds(owners);

// 사용자 체크 상태: 'all' 모두 선택, 'some' 일부 선택 [~], 'none' 선택 없음. 카테고리가 없으면 'none'
export function ownerCheckState(entry, selected) {
  const total = entry.categories.length;
  if (total === 0) return 'none';
  const count = entry.categories.filter((c) => selected.has(c.id)).length;
  if (count === 0) return 'none';
  return count === total ? 'all' : 'some';
}

// 사용자 클릭: 모두 선택 상태면 전체 해제, 아니면(없음·일부) 그 사용자의 카테고리 전체 선택 (FR-07의 2번)
export function toggleOwner(owners, selected, ownerId) {
  const entry = owners.find((o) => o.owner.id === ownerId);
  if (!entry) return selected;
  const next = new Set(selected);
  const select = ownerCheckState(entry, selected) !== 'all';
  for (const c of entry.categories) {
    if (select) next.add(c.id);
    else next.delete(c.id);
  }
  return next;
}

export function toggleCategory(selected, categoryId) {
  const next = new Set(selected);
  if (next.has(categoryId)) next.delete(categoryId);
  else next.add(categoryId);
  return next;
}

// 서버 쿼리용 ids. 모두 선택이면 생략(undefined: 조회 범위 전체). 일부·없음이면 배열을 준다
// 아무것도 선택하지 않으면 빈 배열 두 개(서버가 'ownerIds=&categoryIds='를 결과 없음으로 처리, FR-07의 3번)
export function buildIdsQuery(owners, selected) {
  const all = allCategoryIds(owners);
  const chosen = [...all].filter((id) => selected.has(id));
  if (chosen.length === all.size) return { ownerIds: undefined, categoryIds: undefined };
  const ownerIds = owners.filter((o) => o.categories.some((c) => selected.has(c.id))).map((o) => o.owner.id);
  return { ownerIds, categoryIds: chosen };
}

// 기간 입력 검사. from·to는 함께 주거나 둘 다 비워야 한다(swagger). 문제가 있으면 사유 코드, 없으면 null
export function periodProblem(from, to) {
  if (!from && !to) return null;
  if (!from || !to) return 'incomplete';
  if (!isValidDateString(from) || !isValidDateString(to)) return 'invalid';
  return compareDates(from, to) > 0 ? 'reversed' : null;
}

export const PERIOD_MESSAGES = {
  incomplete: '기간은 시작일과 종료일을 모두 입력하세요.',
  invalid: '날짜 형식을 확인하세요.',
  reversed: '종료일이 시작일보다 빠릅니다.',
};

// 서버로 보낼 기간. 문제가 있으면 보내지 않는다(조건 없음)
export function periodQuery(from, to) {
  return periodProblem(from, to) === null && from && to ? { from, to } : { from: undefined, to: undefined };
}

// 상태 선택 → 서버 statuses. 선택이 없으면 생략(상태 조건 없음, G-05)
export const statusesQuery = (statuses) => (statuses.length ? statuses : undefined);
