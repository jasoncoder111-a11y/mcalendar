// 테스트 DB에 직접 행을 넣는 픽스처 (공유 테이블은 아직 API가 없다)
export async function insertUser(db, email) {
  const { rows } = await db.query(
    "INSERT INTO users (email, password_hash) VALUES ($1, 'x') RETURNING id", [email]);
  const id = rows[0].id;
  await db.query("INSERT INTO categories (owner_id, name, is_default) VALUES ($1, '기본', true)", [id]);
  return id;
}

export async function insertCategory(db, ownerId, name) {
  const { rows } = await db.query(
    'INSERT INTO categories (owner_id, name) VALUES ($1, $2) RETURNING id', [ownerId, name]);
  return rows[0].id;
}

export async function categoryIdByName(db, ownerId, name) {
  const { rows } = await db.query('SELECT id FROM categories WHERE owner_id = $1 AND name = $2', [ownerId, name]);
  return rows[0].id;
}

// requester가 owner의 카테고리를 공유받는다. status가 'ended'이면 shared_categories를 비운다(D-6)
export async function insertShare(db, { requesterId, ownerId, categoryIds, status = 'active' }) {
  const { rows: req } = await db.query(
    "INSERT INTO share_requests (requester_id, owner_id, reason, status) VALUES ($1, $2, '공유 부탁', 'approved') RETURNING id",
    [requesterId, ownerId]);
  const { rows } = await db.query(
    `INSERT INTO shares (share_request_id, requester_id, owner_id, status, ended_at)
     VALUES ($1, $2, $3, $4, CASE WHEN $4 = 'ended' THEN now() END) RETURNING id`,
    [req[0].id, requesterId, ownerId, status]);
  const shareId = rows[0].id;
  if (status === 'active') {
    for (const categoryId of categoryIds) {
      await db.query('INSERT INTO shared_categories (share_id, category_id, owner_id) VALUES ($1, $2, $3)',
        [shareId, categoryId, ownerId]);
    }
  }
  return shareId;
}
