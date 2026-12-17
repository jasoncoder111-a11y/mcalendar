// 요청 형식 검증 (PR-31). 정의하지 않은 필드는 버리고 요청자·소유자 id는 받지 않는다 (PR-10)
import { badRequest, notFound } from '../../common/errors.js';

const invalid = (message) => badRequest('REQUEST_VALIDATION_FAILED', message);
const isObject = (body) => body !== null && typeof body === 'object' && !Array.isArray(body);
const EMAIL_MAX_LENGTH = 254;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const REASON_INPUT_MAX_LENGTH = 2000; // 형식 상한. 1~200자 규칙(BR-10)은 share.rules가 판정한다
const CATEGORY_IDS_MAX = 1000;
const ID = /^[1-9]\d{0,14}$/;

// Q-10, Q-18: 상대는 이메일 정확 일치로만 찾는다. 앞뒤 공백 제거와 소문자 정규화 후 형식이 맞아야 한다(부분 이메일 거부)
export function validateShareRequestInput(body) {
  if (!isObject(body)) throw invalid('요청 본문이 올바르지 않습니다');
  if (typeof body.ownerEmail !== 'string') throw invalid('상대 이메일을 입력해 주세요');
  const ownerEmail = body.ownerEmail.trim().toLowerCase();
  if (ownerEmail.length > EMAIL_MAX_LENGTH || !EMAIL_PATTERN.test(ownerEmail)) throw invalid('이메일 형식이 올바르지 않습니다');
  if (body.reason !== undefined && body.reason !== null && typeof body.reason !== 'string') throw invalid('reason은 문자열이어야 합니다');
  const reason = body.reason ?? '';
  if (reason.length > REASON_INPUT_MAX_LENGTH) throw invalid('reason이 너무 깁니다');
  return { ownerEmail, reason };
}

// 승인과 공유 카테고리 변경의 카테고리 목록 (BR-11). 개수 조건은 share.rules가 판정한다
export function validateShareCategoriesInput(body) {
  if (!isObject(body) || !Array.isArray(body.categoryIds)) throw invalid('categoryIds 배열이 필요합니다');
  if (body.categoryIds.length > CATEGORY_IDS_MAX) throw invalid('categoryIds가 너무 많습니다');
  if (!body.categoryIds.every((id) => Number.isSafeInteger(id) && id > 0)) throw invalid('categoryIds는 양의 정수여야 합니다');
  return { categoryIds: [...new Set(body.categoryIds)] };
}

export function parseRole(raw, allowed) {
  if (typeof raw !== 'string' || !allowed.includes(raw)) throw invalid(`role은 ${allowed.join(' 또는 ')}이어야 합니다`);
  return raw;
}

// 숫자가 아닌 id는 존재하지 않는 리소스로 본다
export function parseShareRequestId(raw) {
  if (!ID.test(raw)) throw notFound('SHARE_REQUEST_NOT_FOUND', '공유 요청을 찾을 수 없습니다');
  return Number(raw);
}

export function parseShareId(raw) {
  if (!ID.test(raw)) throw notFound('SHARE_NOT_FOUND', '공유를 찾을 수 없습니다');
  return Number(raw);
}
