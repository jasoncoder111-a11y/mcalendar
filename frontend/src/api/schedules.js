// 일정 API (FE-06). backend/swagger.yaml의 schedules 경로를 그대로 감싼다. 화면은 여기만 부른다 (PR-15)
// 상태(status)와 회차 판단은 서버 응답을 그대로 쓴다 (PR-12)
import { request } from './client.js';

// id 배열 → 쿼리 문자열 조각. undefined면 생략(조회 범위 전체), 빈 배열이면 'name='(결과 없음, FR-07의 3번)
// client.js의 query 객체는 빈 값을 버리므로 빈 값을 보내야 하는 ids만 경로에 직접 붙인다
export function idsParam(name, ids) {
  if (ids === undefined || ids === null) return '';
  return `${name}=${ids.map((id) => encodeURIComponent(String(id))).join(',')}`;
}

// 목록·회차 조회 공통: ownerIds/categoryIds를 붙인 경로 만들기. 예 '/schedules?ownerIds=1,2&categoryIds='
export function withIdParams(path, { ownerIds, categoryIds } = {}) {
  const parts = [idsParam('ownerIds', ownerIds), idsParam('categoryIds', categoryIds)].filter(Boolean);
  return parts.length ? `${path}?${parts.join('&')}` : path;
}

// 목록 조회 파라미터 → { path, query }. 순수 함수라 테스트한다
export function buildListRequest({ ownerIds, categoryIds, statuses, from, to, sort } = {}) {
  return {
    path: withIdParams('/schedules', { ownerIds, categoryIds }),
    query: {
      statuses: statuses?.length ? statuses.join(',') : undefined,
      from: from || undefined,
      to: to || undefined,
      sort: sort || undefined,
    },
  };
}

export function listSchedules(params) {
  const { path, query } = buildListRequest(params);
  return request('GET', path, { query });
}

export const getSchedule = (scheduleId) => request('GET', `/schedules/${encodeURIComponent(scheduleId)}`);

// input: { title, startDate, endDate, startTime, endTime, categoryId, recurrence, recurrenceEndDate }
export const createSchedule = (input) => request('POST', '/schedules', { body: input });

// 반복 일정은 confirmRecurrence=true여야 반복 전체에 적용된다(WF-09). 아니면 서버가 400으로 거부하고 바뀌지 않는다
export const updateSchedule = (scheduleId, input, { confirmRecurrence = false } = {}) =>
  request('PUT', `/schedules/${encodeURIComponent(scheduleId)}`, { body: input, query: { confirmRecurrence: confirmRecurrence ? 'true' : undefined } });

export const deleteSchedule = (scheduleId, { confirmRecurrence = false } = {}) =>
  request('DELETE', `/schedules/${encodeURIComponent(scheduleId)}`, { query: { confirmRecurrence: confirmRecurrence ? 'true' : undefined } });

// 비반복 일정의 완료·해제. 응답은 서버가 계산한 상태를 담은 Schedule
export const completeSchedule = (scheduleId) => request('PUT', `/schedules/${encodeURIComponent(scheduleId)}/completion`);
export const uncompleteSchedule = (scheduleId) => request('DELETE', `/schedules/${encodeURIComponent(scheduleId)}/completion`);

// 반복 일정의 회차 완료·해제. occurrenceStartDate는 회차의 시작일자. 응답은 OccurrenceCompletion
export const completeOccurrence = (scheduleId, occurrenceStartDate) =>
  request('PUT', `/schedules/${encodeURIComponent(scheduleId)}/occurrences/${encodeURIComponent(occurrenceStartDate)}/completion`);
export const uncompleteOccurrence = (scheduleId, occurrenceStartDate) =>
  request('DELETE', `/schedules/${encodeURIComponent(scheduleId)}/occurrences/${encodeURIComponent(occurrenceStartDate)}/completion`);

// 드래그 이동(FE-11). move: { fromOccurrenceStartDate?, toStartDate, toStartTime? }
export const moveSchedule = (scheduleId, move, { confirmRecurrence = false } = {}) =>
  request('POST', `/schedules/${encodeURIComponent(scheduleId)}/move`, { body: move, query: { confirmRecurrence: confirmRecurrence ? 'true' : undefined } });

// 캘린더 기간 조회(회차 전개, FE-09). from, to는 필수
export function listOccurrences({ from, to, ownerIds, categoryIds }) {
  return request('GET', withIdParams('/occurrences', { ownerIds, categoryIds }), { query: { from, to } });
}
