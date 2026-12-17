// 요청 형식 검증 (PR-31). 정의하지 않은 필드는 서비스로 넘기지 않는다
import { badRequest } from '../../common/errors.js';

const EMAIL_MAX_LENGTH = 254;
const PASSWORD_MIN_LENGTH = 8;
const PASSWORD_MAX_BYTES = 72; // bcrypt 입력 한도
const REFRESH_TOKEN_MAX_LENGTH = 512;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const invalid = (message) => badRequest('REQUEST_VALIDATION_FAILED', message);

const isObject = (body) => body !== null && typeof body === 'object' && !Array.isArray(body);

// 이메일은 앞뒤 공백 제거 후 소문자로 정규화한다 (FR-01의 2번, Q-18)
export const normalizeEmail = (email) => email.trim().toLowerCase();

export function validateCredentials(body) {
  if (!isObject(body)) throw invalid('요청 본문이 올바르지 않습니다');
  const { email, password } = body;
  if (typeof email !== 'string') throw invalid('이메일을 입력해 주세요');
  const normalized = normalizeEmail(email);
  if (normalized.length > EMAIL_MAX_LENGTH || !EMAIL_PATTERN.test(normalized)) throw invalid('이메일 형식이 올바르지 않습니다');
  if (typeof password !== 'string' || password.length < PASSWORD_MIN_LENGTH
    || Buffer.byteLength(password) > PASSWORD_MAX_BYTES) {
    throw invalid(`비밀번호는 ${PASSWORD_MIN_LENGTH}자 이상 ${PASSWORD_MAX_BYTES}바이트 이하여야 합니다`);
  }
  return { email: normalized, password };
}

export function validateRefreshTokenBody(body) {
  if (!isObject(body)) throw invalid('요청 본문이 올바르지 않습니다');
  const { refreshToken } = body;
  if (typeof refreshToken !== 'string' || refreshToken === '' || refreshToken.length > REFRESH_TOKEN_MAX_LENGTH) {
    throw invalid('refreshToken이 올바르지 않습니다');
  }
  return { refreshToken };
}
