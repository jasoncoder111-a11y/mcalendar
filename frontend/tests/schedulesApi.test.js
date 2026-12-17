import { beforeEach, describe, expect, it, vi } from 'vitest';

const store = new Map();
globalThis.localStorage = {
  getItem: (k) => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => store.set(k, String(v)),
  removeItem: (k) => store.delete(k),
};

const api = await import('../src/api/schedules.js');
const { listVisibleCategories } = await import('../src/api/visibleCategories.js');

const json = (status, body) => new Response(body === null ? null : JSON.stringify(body), { status });
let fetchMock;
const last = () => {
  const [url, init] = fetchMock.mock.calls.at(-1);
  const u = new URL(url);
  return { method: init.method, path: u.pathname, search: decodeURIComponent(u.search), body: init.body ? JSON.parse(init.body) : undefined };
};

beforeEach(() => {
  fetchMock = vi.fn().mockImplementation(async () => json(200, []));
  globalThis.fetch = fetchMock;
});

describe('쿼리 변환', () => {
  it('idsParam: 생략·빈 배열·값', () => {
    expect(api.idsParam('ownerIds', undefined)).toBe('');
    expect(api.idsParam('ownerIds', null)).toBe('');
    expect(api.idsParam('ownerIds', [])).toBe('ownerIds=');
    expect(api.idsParam('ownerIds', [1, 2])).toBe('ownerIds=1,2');
  });
  it('withIdParams', () => {
    expect(api.withIdParams('/occurrences')).toBe('/occurrences');
    expect(api.withIdParams('/schedules', { ownerIds: [1], categoryIds: [] })).toBe('/schedules?ownerIds=1&categoryIds=');
  });
  it('buildListRequest: 빈 값은 생략하고 상태는 쉼표로', () => {
    expect(api.buildListRequest({})).toEqual({ path: '/schedules', query: { statuses: undefined, from: undefined, to: undefined, sort: undefined } });
    const r = api.buildListRequest({ ownerIds: [1, 2], categoryIds: [10], statuses: ['in_progress', 'overdue'], from: '2026-12-01', to: '2026-12-31', sort: 'end' });
    expect(r.path).toBe('/schedules?ownerIds=1,2&categoryIds=10');
    expect(r.query).toEqual({ statuses: 'in_progress,overdue', from: '2026-12-01', to: '2026-12-31', sort: 'end' });
  });
});

describe('요청 경로', () => {
  it('listSchedules: 빈 선택은 빈 값을 실제로 전송한다', async () => {
    await api.listSchedules({ ownerIds: [], categoryIds: [], statuses: ['overdue'], sort: 'start' });
    expect(last()).toMatchObject({ method: 'GET', path: '/api/v1/schedules' });
    expect(last().search).toBe('?ownerIds=&categoryIds=&statuses=overdue&sort=start');
  });
  it('listSchedules: 모두 선택이면 ids 없음', async () => {
    await api.listSchedules({});
    expect(last().search).toBe('');
  });
  it('조회·등록·수정·삭제', async () => {
    await api.getSchedule(5);
    expect(last()).toMatchObject({ method: 'GET', path: '/api/v1/schedules/5' });
    await api.createSchedule({ title: 'a' });
    expect(last()).toMatchObject({ method: 'POST', path: '/api/v1/schedules', body: { title: 'a' } });
    await api.updateSchedule(5, { title: 'b' });
    expect(last()).toMatchObject({ method: 'PUT', path: '/api/v1/schedules/5', search: '' });
    await api.updateSchedule(5, { title: 'b' }, { confirmRecurrence: true });
    expect(last().search).toBe('?confirmRecurrence=true');
    fetchMock.mockResolvedValueOnce(json(204, null));
    await api.deleteSchedule(5, { confirmRecurrence: true });
    expect(last()).toMatchObject({ method: 'DELETE', path: '/api/v1/schedules/5', search: '?confirmRecurrence=true' });
  });
  it('완료·회차 완료·이동·회차 조회', async () => {
    await api.completeSchedule(5);
    expect(last()).toMatchObject({ method: 'PUT', path: '/api/v1/schedules/5/completion' });
    await api.uncompleteSchedule(5);
    expect(last()).toMatchObject({ method: 'DELETE', path: '/api/v1/schedules/5/completion' });
    await api.completeOccurrence(5, '2026-12-09');
    expect(last()).toMatchObject({ method: 'PUT', path: '/api/v1/schedules/5/occurrences/2026-12-09/completion' });
    await api.uncompleteOccurrence(5, '2026-12-09');
    expect(last()).toMatchObject({ method: 'DELETE', path: '/api/v1/schedules/5/occurrences/2026-12-09/completion' });
    await api.moveSchedule(5, { toStartDate: '2026-12-20' }, { confirmRecurrence: true });
    expect(last()).toMatchObject({ method: 'POST', path: '/api/v1/schedules/5/move', body: { toStartDate: '2026-12-20' }, search: '?confirmRecurrence=true' });
    await api.listOccurrences({ from: '2026-12-01', to: '2026-12-31', ownerIds: [1], categoryIds: undefined });
    expect(last()).toMatchObject({ method: 'GET', path: '/api/v1/occurrences' });
    expect(last().search).toBe('?ownerIds=1&from=2026-12-01&to=2026-12-31');
  });
  it('visible-categories', async () => {
    await listVisibleCategories();
    expect(last()).toMatchObject({ method: 'GET', path: '/api/v1/visible-categories' });
  });
});

// 보안 점검 #11: 경로 파라미터는 인코딩해서 다른 API 경로로 바뀌지 않게 한다
import { getSchedule as getScheduleForPath } from '../src/api/schedules.js';
import { vi as viPath, it as itPath, expect as expectPath } from 'vitest';
itPath('scheduleId에 경로 문자가 있어도 /schedules/ 아래 한 칸으로만 붙는다', async () => {
  const calls = [];
  viPath.stubGlobal('fetch', async (url) => { calls.push(String(url)); return new Response('{}', { status: 200, headers: { 'Content-Type': 'application/json' } }); });
  await getScheduleForPath('../share-requests?role=received').catch(() => {});
  expectPath(calls[0]).toContain('/schedules/..%2Fshare-requests%3Frole%3Dreceived');
  viPath.unstubAllGlobals();
});
