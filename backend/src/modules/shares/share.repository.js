// 공유 범위 저장소 (PR-11, BR-12, SH-01, Q-07). 조회 가능 범위는 이 파일의 함수 하나로만 정의한다

// 조회 가능한 카테고리 id: 자신의 카테고리 + 공유 중(active)인 공유의 승인 카테고리
// 일정 목록, 캘린더, 단건, 필터용 목록이 모두 이 함수를 쓴다
export async function findVisibleCategoryIds(db, userId) {
  const { rows } = await db.query(
    `SELECT id FROM categories WHERE owner_id = $1
     UNION
     SELECT sc.category_id AS id
       FROM shares s
       JOIN shared_categories sc ON sc.share_id = s.id
      WHERE s.requester_id = $1 AND s.status = 'active'
      ORDER BY id`,
    [userId],
  );
  return rows.map((r) => r.id);
}

// 카테고리가 공유 중인지 (active 공유의 승인 카테고리) (FR-03의 5번, Q-12)
export async function isCategorySharedOut(db, categoryId) {
  const { rows } = await db.query(
    `SELECT 1 FROM shared_categories sc JOIN shares s ON s.id = sc.share_id
      WHERE sc.category_id = $1 AND s.status = 'active' LIMIT 1`,
    [categoryId],
  );
  return rows.length === 1;
}

// 소유자의 '기본' 카테고리가 공유 중인지 (FR-03의 4번 경고)
export async function isDefaultCategorySharedOut(db, ownerId) {
  const { rows } = await db.query(
    `SELECT 1 FROM categories c
       JOIN shared_categories sc ON sc.category_id = c.id
       JOIN shares s ON s.id = sc.share_id
      WHERE c.owner_id = $1 AND c.is_default AND s.status = 'active' LIMIT 1`,
    [ownerId],
  );
  return rows.length === 1;
}

// 공유 하나가 승인한 카테고리 수 (Q-06: 마지막 카테고리는 제외할 수 없다)
export async function countSharedCategories(db, shareId) {
  const { rows } = await db.query(
    'SELECT count(*)::int AS n FROM shared_categories WHERE share_id = $1',
    [shareId],
  );
  return rows[0].n;
}

// 카테고리가 속한 active 공유 id 목록 (삭제 거부 사유 판단용)
export async function findActiveShareIdsByCategory(db, categoryId) {
  const { rows } = await db.query(
    `SELECT s.id FROM shared_categories sc JOIN shares s ON s.id = sc.share_id
      WHERE sc.category_id = $1 AND s.status = 'active' ORDER BY s.id`,
    [categoryId],
  );
  return rows.map((r) => r.id);
}

// ---------------------------------------------------------------- 공유 요청 (BE-20, BE-21)
const REQUEST_SELECT = `
  SELECT r.id, r.requester_id AS "requesterId", ru.email AS "requesterEmail",
         r.owner_id AS "ownerId", ou.email AS "ownerEmail", r.reason, r.status, r.created_at AS "createdAt"
    FROM share_requests r
    JOIN users ru ON ru.id = r.requester_id
    JOIN users ou ON ou.id = r.owner_id`;

export async function hasPendingRequest(db, requesterId, ownerId) {
  const { rows } = await db.query(
    "SELECT 1 FROM share_requests WHERE requester_id = $1 AND owner_id = $2 AND status = 'pending' LIMIT 1",
    [requesterId, ownerId]);
  return rows.length === 1;
}

export async function hasActiveShare(db, requesterId, ownerId) {
  const { rows } = await db.query(
    "SELECT 1 FROM shares WHERE requester_id = $1 AND owner_id = $2 AND status = 'active' LIMIT 1",
    [requesterId, ownerId]);
  return rows.length === 1;
}

export async function insertShareRequest(db, { requesterId, ownerId, reason }) {
  const { rows } = await db.query(
    'INSERT INTO share_requests (requester_id, owner_id, reason) VALUES ($1, $2, $3) RETURNING id',
    [requesterId, ownerId, reason]);
  return rows[0].id;
}

// 처리 트랜잭션은 lock=true로 요청 행을 잠근다. 잠금은 share_requests 행에만 건다
export async function findShareRequestById(db, id, { lock = false } = {}) {
  if (lock) {
    const locked = await db.query('SELECT id FROM share_requests WHERE id = $1 FOR UPDATE', [id]);
    if (locked.rows.length === 0) return null;
  }
  const { rows } = await db.query(`${REQUEST_SELECT} WHERE r.id = $1`, [id]);
  return rows[0] ?? null;
}

// role=sent: 내가 보낸 모든 상태의 요청, role=received: 나에게 온 대기 요청만 (FR-13의 6번, FR-14의 3번). 최근 요청 먼저 (제안)
export async function listShareRequests(db, userId, role) {
  const where = role === 'sent' ? 'r.requester_id = $1' : "r.owner_id = $1 AND r.status = 'pending'";
  const { rows } = await db.query(`${REQUEST_SELECT} WHERE ${where} ORDER BY r.created_at DESC, r.id DESC`, [userId]);
  return rows;
}

// 조건부 전이. pending이 아니면 0행이다 (FR-14의 4번)
export async function updateShareRequestStatus(db, id, toStatus) {
  const { rowCount } = await db.query(
    "UPDATE share_requests SET status = $2, updated_at = now() WHERE id = $1 AND status = 'pending'", [id, toStatus]);
  return rowCount === 1;
}

// ---------------------------------------------------------------- 공유 (BE-21~BE-23)
const SHARE_SELECT = `
  SELECT s.id, s.share_request_id AS "shareRequestId", s.requester_id AS "requesterId", ru.email AS "requesterEmail",
         s.owner_id AS "ownerId", ou.email AS "ownerEmail", s.status, s.created_at AS "createdAt", s.ended_at AS "endedAt"
    FROM shares s
    JOIN users ru ON ru.id = s.requester_id
    JOIN users ou ON ou.id = s.owner_id`;

export async function insertShare(db, { shareRequestId, requesterId, ownerId }) {
  const { rows } = await db.query(
    'INSERT INTO shares (share_request_id, requester_id, owner_id) VALUES ($1, $2, $3) RETURNING id',
    [shareRequestId, requesterId, ownerId]);
  return rows[0].id;
}

export async function insertSharedCategories(db, shareId, ownerId, categoryIds) {
  if (categoryIds.length === 0) return;
  await db.query(
    `INSERT INTO shared_categories (share_id, category_id, owner_id)
     SELECT $1, c, $2 FROM unnest($3::bigint[]) AS c`,
    [shareId, ownerId, categoryIds]);
}

// categoryIds를 주지 않으면 공유의 모든 카테고리 행을 지운다 (D-6)
export async function deleteSharedCategories(db, shareId, categoryIds = null) {
  if (categoryIds === null) {
    await db.query('DELETE FROM shared_categories WHERE share_id = $1', [shareId]);
    return;
  }
  if (categoryIds.length === 0) return;
  await db.query('DELETE FROM shared_categories WHERE share_id = $1 AND category_id = ANY($2::bigint[])', [shareId, categoryIds]);
}

// 변경 트랜잭션은 lock=true로 shares 행을 잠근다 (7-erd.md 3.7 (제안))
export async function findShareById(db, id, { lock = false } = {}) {
  if (lock) {
    const locked = await db.query('SELECT id FROM shares WHERE id = $1 FOR UPDATE', [id]);
    if (locked.rows.length === 0) return null;
  }
  const { rows } = await db.query(`${SHARE_SELECT} WHERE s.id = $1`, [id]);
  return rows[0] ?? null;
}

// 공유 중(active)인 공유만 (WF-08). role=owner: 내가 공유 중, role=requester: 공유받는 중. 최근 공유 먼저 (제안)
export async function listActiveShares(db, userId, role) {
  const column = role === 'owner' ? 's.owner_id' : 's.requester_id';
  const { rows } = await db.query(
    `${SHARE_SELECT} WHERE ${column} = $1 AND s.status = 'active' ORDER BY s.created_at DESC, s.id DESC`, [userId]);
  return rows;
}

// 공유별 승인 카테고리. Map<shareId, Category[]> ('기본' 먼저, 나머지 id 순)
export async function listSharedCategoriesByShares(db, shareIds) {
  const map = new Map(shareIds.map((id) => [id, []]));
  if (shareIds.length === 0) return map;
  const { rows } = await db.query(
    `SELECT sc.share_id AS "shareId", c.id, c.name, c.is_default AS "isDefault"
       FROM shared_categories sc JOIN categories c ON c.id = sc.category_id
      WHERE sc.share_id = ANY($1::bigint[])
      ORDER BY c.is_default DESC, c.id`,
    [shareIds]);
  for (const { shareId, ...category } of rows) map.get(shareId).push(category);
  return map;
}

// SH-01, D-6: 공유를 종료하고 같은 트랜잭션에서 공유 카테고리 행을 지운다
export async function endShare(db, id) {
  const { rowCount } = await db.query(
    "UPDATE shares SET status = 'ended', ended_at = now() WHERE id = $1 AND status = 'active'", [id]);
  if (rowCount === 1) await db.query('DELETE FROM shared_categories WHERE share_id = $1', [id]);
  return rowCount === 1;
}
