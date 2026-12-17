// 구조화 로그(JSON 한 줄) (PR-33). 비밀번호, 토큰, 요청 본문, 제목은 넘기지 않는다
function write(stream, level, message, fields) {
  stream.write(JSON.stringify({ time: new Date().toISOString(), level, message, ...fields }) + '\n');
}

export const logger = {
  info: (message, fields = {}) => write(process.stdout, 'info', message, fields),
  warn: (message, fields = {}) => write(process.stdout, 'warn', message, fields),
  error: (message, fields = {}) => write(process.stderr, 'error', message, fields),
};
