// sessions, refresh_tokens 저장소 (PR-36, D-9, D-10). 토큰은 SHA-256 해시만 저장한다
export async function createSession(db, userId) {
  const { rows } = await db.query('INSERT INTO sessions (user_id) VALUES ($1) RETURNING id', [userId]);
  return rows[0].id;
}

export async function insertRefreshToken(db, { sessionId, tokenHash, ttlSeconds }) {
  await db.query(
    `INSERT INTO refresh_tokens (session_id, token_hash, expires_at)
     VALUES ($1, $2, now() + make_interval(secs => $3))`,
    [sessionId, tokenHash, ttlSeconds],
  );
}

// 현재 토큰(replaced_at IS NULL)이고 만료 전이며 세션이 유효할 때만 교체한다. 동시 요청 중 하나만 성공한다(D-10)
export async function markRefreshTokenReplaced(db, tokenHash) {
  const { rows } = await db.query(
    `UPDATE refresh_tokens rt SET replaced_at = now()
       FROM sessions s
      WHERE rt.token_hash = $1 AND rt.replaced_at IS NULL AND rt.expires_at > now()
        AND s.id = rt.session_id AND s.revoked_at IS NULL
      RETURNING rt.session_id, s.user_id`,
    [tokenHash],
  );
  return rows[0] ?? null;
}

export async function findRefreshToken(db, tokenHash) {
  const { rows } = await db.query(
    'SELECT session_id, replaced_at FROM refresh_tokens WHERE token_hash = $1',
    [tokenHash],
  );
  return rows[0] ?? null;
}

export async function revokeSession(db, sessionId) {
  const { rowCount } = await db.query(
    'UPDATE sessions SET revoked_at = now() WHERE id = $1 AND revoked_at IS NULL',
    [sessionId],
  );
  return rowCount > 0;
}

// 세션 확인은 authenticate 한 곳에서만 쓴다 (PR-36, A-02)
export async function isSessionActive(db, sessionId, userId) {
  const { rows } = await db.query(
    'SELECT 1 FROM sessions WHERE id = $1 AND user_id = $2 AND revoked_at IS NULL',
    [sessionId, userId],
  );
  return rows.length === 1;
}
