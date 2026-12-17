// users 저장소. SQL은 바인딩으로만 만든다 (PR-31)
export async function insertUser(db, { email, passwordHash }) {
  const { rows } = await db.query(
    'INSERT INTO users (email, password_hash) VALUES ($1, $2) RETURNING id, email',
    [email, passwordHash],
  );
  return rows[0];
}

export async function findUserByEmail(db, email) {
  const { rows } = await db.query('SELECT id, email, password_hash FROM users WHERE email = $1', [email]);
  return rows[0] ?? null;
}

export async function findUserById(db, id) {
  const { rows } = await db.query('SELECT id, email FROM users WHERE id = $1', [id]);
  return rows[0] ?? null;
}

// 공유 요청 생성 시 소유자 행을 잠가 같은 상대에 대한 동시 요청·승인을 순서대로 처리한다 (Q-06, 7-erd.md 3.5 (제안))
export async function lockUserById(db, id) {
  const { rows } = await db.query('SELECT id, email FROM users WHERE id = $1 FOR UPDATE', [id]);
  return rows[0] ?? null;
}
