// 개발 모드에서만 콘솔에 남긴다. 운영 빌드에서는 아무것도 출력하지 않는다. 민감 값은 마스킹한다
const SECRET_KEYS = /password|token|authorization|secret/i;

export function maskEmail(email) {
  if (typeof email !== 'string' || !email.includes('@')) return '***';
  const [local, domain] = email.split('@');
  return `${local.slice(0, 1)}***@${domain}`;
}

export function maskFields(fields = {}) {
  const out = {};
  for (const [key, value] of Object.entries(fields)) {
    if (SECRET_KEYS.test(key)) out[key] = '***';
    else if (/email/i.test(key)) out[key] = maskEmail(value);
    else out[key] = value;
  }
  return out;
}

export function createLogger({ enabled = import.meta.env.DEV, sink = console } = {}) {
  const log = (level) => (message, fields) => {
    if (!enabled) return;
    sink[level](`[TCalendar] ${message}`, maskFields(fields));
  };
  return { info: log('info'), warn: log('warn'), error: log('error') };
}

export const logger = createLogger();
