// 로그용 마스킹 (PR-33). 이메일은 앞 한 글자만 남긴다
export function maskEmail(email) {
  if (typeof email !== 'string') return '***';
  const at = email.indexOf('@');
  if (at < 1) return '***';
  return `${email[0]}***${email.slice(at)}`;
}
