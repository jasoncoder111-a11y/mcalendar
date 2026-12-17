// API 통합 테스트 공용 호출 헬퍼 (PR-23, PR-24). 공유는 공유 요청·승인 API(BE-20, BE-21)로 만든다
export const PASSWORD = 's3cret-pass';

export function createApi(app) {
  const call = (method, path, user, body) => app.request(method, path, { token: user?.token, body });

  async function user(email) {
    const s = await app.request('POST', '/api/v1/auth/signup', { body: { email, password: PASSWORD } });
    const l = await app.request('POST', '/api/v1/auth/login', { body: { email, password: PASSWORD } });
    return { id: s.body.id, email, token: l.body.accessToken, refreshToken: l.body.refreshToken };
  }

  const category = async (u, name) => (await call('POST', '/api/v1/categories', u, { name })).body.id;
  const defaultCategoryId = async (u) => (await call('GET', '/api/v1/categories', u)).body.find((c) => c.isDefault).id;
  const schedule = async (u, body) => (await call('POST', '/api/v1/schedules', u,
    { title: '일정', startDate: '2026-12-16', endDate: '2026-12-16', ...body })).body;

  const requestShare = (requester, owner, reason = '일정 공유 부탁드립니다') =>
    call('POST', '/api/v1/share-requests', requester, { ownerEmail: owner.email, reason });

  // requester가 owner의 categoryIds를 공유받는다(요청 → 승인). 공유 응답을 돌려준다
  async function share(requester, owner, categoryIds) {
    const r = await requestShare(requester, owner);
    if (r.status !== 201) throw new Error(`공유 요청 실패: ${r.status} ${r.text}`);
    const a = await call('POST', `/api/v1/share-requests/${r.body.id}/approve`, owner, { categoryIds });
    if (a.status !== 201) throw new Error(`승인 실패: ${a.status} ${a.text}`);
    return a.body;
  }

  return { call, user, category, defaultCategoryId, schedule, requestShare, share };
}

// DB 불변 확인용 스냅샷 (PR-24: 거부는 응답과 DB 불변을 함께 확인한다)
export async function snapshotTables(pool, tables = ['schedules', 'occurrence_completions', 'categories', 'share_requests', 'shares', 'shared_categories']) {
  const out = {};
  for (const t of tables) out[t] = (await pool.query(`SELECT * FROM ${t} ORDER BY id`)).rows;
  return JSON.stringify(out);
}
