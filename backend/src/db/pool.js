// 커넥션 풀은 이 파일 하나에서만 만든다 (PR-35)
import pg from 'pg';

// bigint(id)를 숫자로 받는다. 이 서비스의 id는 Number 안전 범위 안이다
pg.types.setTypeParser(pg.types.builtins.INT8, (v) => Number(v));
// 일자는 시간대 변환 없이 'YYYY-MM-DD', 시간은 'HH:mm' 문자열로 받는다 (PR-20)
pg.types.setTypeParser(pg.types.builtins.DATE, (v) => v);
pg.types.setTypeParser(pg.types.builtins.TIME, (v) => v.slice(0, 5));

export function createPool(config) {
  return new pg.Pool({ connectionString: config.databaseUrl });
}

export async function checkConnection(pool) {
  const result = await pool.query('SELECT 1 AS ok');
  return result.rows[0].ok === 1;
}
