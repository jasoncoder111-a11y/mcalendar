import { describe, it, expect } from 'vitest';
import { categoryErrorText, validateCategoryName, sharedBlockKind, isDefaultShared } from '../src/features/categories/errorText.js';
import { shareErrorText, isStaleError, requestStatusLabel, validateRequestForm, validateCategorySelection } from '../src/features/shares/errorText.js';

describe('카테고리 오류 문구', () => {
  it('알려진 코드는 매핑하고 모르는 코드는 서버 메시지를 쓴다', () => {
    expect(categoryErrorText({ code: 'CATEGORY_NAME_DUPLICATE' })).toBe('이미 있는 이름입니다');
    expect(categoryErrorText({ code: 'X', message: '서버 문구' })).toBe('서버 문구');
  });
  it('이름 길이 검사', () => {
    expect(validateCategoryName('  ')).not.toBe('');
    expect(validateCategoryName('a'.repeat(31))).not.toBe('');
    expect(validateCategoryName('업무')).toBe('');
  });
  it('삭제 409 종류와 기본 공유 여부', () => {
    expect(sharedBlockKind({ code: 'CATEGORY_SHARED_LAST' })).toBe('last');
    expect(sharedBlockKind({ code: 'CATEGORY_SHARED' })).toBe('shared');
    expect(sharedBlockKind({ code: 'OTHER' })).toBeNull();
    expect(isDefaultShared([{ categories: [{ id: 1, isDefault: true }] }])).toBe(true);
    expect(isDefaultShared([{ categories: [{ id: 2, isDefault: false }] }])).toBe(false);
    expect(isDefaultShared(undefined)).toBe(false);
  });
});

describe('공유 오류 문구와 검사', () => {
  it('코드별 문구', () => {
    expect(shareErrorText({ code: 'SHARE_REQUEST_SELF' })).toContain('자신');
    expect(shareErrorText({ code: 'SHARE_LAST_CATEGORY' })).toContain('공유 중단');
    expect(shareErrorText({ code: 'Z', message: 'm' })).toBe('m');
  });
  it('낡은 목록 코드와 상태 라벨', () => {
    expect(isStaleError({ code: 'SHARE_REQUEST_ALREADY_PROCESSED' })).toBe(true);
    expect(isStaleError({ code: 'SHARE_CATEGORY_REQUIRED' })).toBe(false);
    expect(requestStatusLabel('pending')).toBe('대기');
    expect(requestStatusLabel('rejected')).toBe('거절됨');
    expect(requestStatusLabel('withdrawn')).toBe('철회됨');
  });
  it('요청 폼과 카테고리 선택 검사', () => {
    expect(validateRequestForm('', 'a')).not.toBe('');
    expect(validateRequestForm('b@x.com', '')).not.toBe('');
    expect(validateRequestForm('b@x.com', 'a'.repeat(201))).not.toBe('');
    expect(validateRequestForm('b@x.com', 'a'.repeat(200))).toBe('');
    expect(validateCategorySelection([])).not.toBe('');
    expect(validateCategorySelection([1])).toBe('');
  });
});
