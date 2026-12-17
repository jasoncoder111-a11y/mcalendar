// 요청 형식 검증 (PR-31)
import { badRequest, notFound } from '../../common/errors.js';
import { CATEGORY_NAME_MAX_LENGTH } from './category.rules.js';

export function validateCategoryInput(body) {
  if (body === null || typeof body !== 'object' || Array.isArray(body) || typeof body.name !== 'string') {
    throw badRequest('REQUEST_VALIDATION_FAILED', '카테고리 이름을 입력해 주세요');
  }
  const name = body.name.trim();
  if (name.length < 1 || [...name].length > CATEGORY_NAME_MAX_LENGTH) {
    throw badRequest('REQUEST_VALIDATION_FAILED', `카테고리 이름은 1~${CATEGORY_NAME_MAX_LENGTH}자여야 합니다`);
  }
  return { name };
}

// 숫자가 아닌 id는 존재하지 않는 카테고리로 본다
export function parseCategoryId(raw) {
  if (!/^[1-9]\d{0,14}$/.test(raw)) throw notFound('CATEGORY_NOT_FOUND', '카테고리를 찾을 수 없습니다');
  return Number(raw);
}
