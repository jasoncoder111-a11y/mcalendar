// 카테고리 저장소 (BR-02, BR-03, A-04). SQL은 바인딩으로만 만든다 (PR-31)
export const DEFAULT_CATEGORY_NAME = '기본';

const COLUMNS = 'id, name, is_default AS "isDefault"';

export async function insertDefaultCategory(db, ownerId) {
  const { rows } = await db.query(
    `INSERT INTO categories (owner_id, name, is_default) VALUES ($1, $2, true) RETURNING ${COLUMNS}`,
    [ownerId, DEFAULT_CATEGORY_NAME],
  );
  return rows[0];
}

export async function insertCategory(db, ownerId, name) {
  const { rows } = await db.query(
    `INSERT INTO categories (owner_id, name) VALUES ($1, $2) RETURNING ${COLUMNS}`,
    [ownerId, name],
  );
  return rows[0];
}

// '기본'이 먼저, 나머지는 생성순 (제안)
export async function listCategoriesByOwner(db, ownerId) {
  const { rows } = await db.query(
    `SELECT ${COLUMNS} FROM categories WHERE owner_id = $1 ORDER BY is_default DESC, id`,
    [ownerId],
  );
  return rows;
}

// 소유자 조건을 함께 걸어 다른 사용자의 카테고리는 없는 것처럼 다룬다 (PR-10, PR-32)
export async function findCategoryOwnedBy(db, ownerId, id) {
  const { rows } = await db.query(
    `SELECT ${COLUMNS} FROM categories WHERE id = $1 AND owner_id = $2`,
    [id, ownerId],
  );
  return rows[0] ?? null;
}

export async function updateCategoryName(db, ownerId, id, name) {
  const { rows } = await db.query(
    `UPDATE categories SET name = $3, updated_at = now() WHERE id = $1 AND owner_id = $2 RETURNING ${COLUMNS}`,
    [id, ownerId, name],
  );
  return rows[0] ?? null;
}

export async function findDefaultCategory(db, ownerId) {
  const { rows } = await db.query(
    `SELECT ${COLUMNS} FROM categories WHERE owner_id = $1 AND is_default`,
    [ownerId],
  );
  return rows[0] ?? null;
}

// 조회 가능 범위(findVisibleCategoryIds, PR-11)로 얻은 id의 카테고리와 소유자. 범위 결정은 이 함수가 하지 않는다
export async function listCategoriesWithOwnerByIds(db, ids) {
  if (ids.length === 0) return [];
  const { rows } = await db.query(
    `SELECT c.id, c.name, c.is_default AS "isDefault", c.owner_id AS "ownerId", u.email AS "ownerEmail"
       FROM categories c JOIN users u ON u.id = c.owner_id
      WHERE c.id = ANY($1::bigint[])
      ORDER BY c.is_default DESC, c.id`,
    [ids],
  );
  return rows;
}

// 승인·공유 카테고리 변경에서 고른 id 중 소유자의 것만 (BR-11, PR-10)
export async function findCategoriesOwnedBy(db, ownerId, ids) {
  if (ids.length === 0) return [];
  const { rows } = await db.query(
    `SELECT ${COLUMNS} FROM categories WHERE owner_id = $1 AND id = ANY($2::bigint[]) ORDER BY is_default DESC, id`,
    [ownerId, ids],
  );
  return rows;
}

// 삭제 트랜잭션에서 대상 행을 잠근다. 동시에 들어오는 일정·공유 카테고리 저장은 이 잠금을 기다린다 (PR-13)
export async function lockCategoryOwnedBy(db, ownerId, id) {
  const { rows } = await db.query(
    `SELECT ${COLUMNS} FROM categories WHERE id = $1 AND owner_id = $2 FOR UPDATE`,
    [id, ownerId],
  );
  return rows[0] ?? null;
}

export async function deleteCategory(db, ownerId, id) {
  const { rowCount } = await db.query('DELETE FROM categories WHERE id = $1 AND owner_id = $2', [id, ownerId]);
  return rowCount > 0;
}
