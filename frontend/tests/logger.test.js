import { describe, expect, it, vi } from 'vitest';
import { createLogger, maskEmail, maskFields } from '../src/utils/logger.js';

describe('PR-33 로그 마스킹', () => {
  it('이메일은 첫 글자만 남기고 토큰·비밀번호는 가린다', () => {
    expect(maskEmail('abc@x.com')).toBe('a***@x.com');
    expect(maskFields({ email: 'abc@x.com', password: 'p', refreshToken: 't', accessToken: 'a', userId: 1 }))
      .toEqual({ email: 'a***@x.com', password: '***', refreshToken: '***', accessToken: '***', userId: 1 });
  });
  it('운영(enabled=false)에서는 아무것도 출력하지 않는다', () => {
    const sink = { info: vi.fn(), warn: vi.fn(), error: vi.fn() };
    createLogger({ enabled: false, sink }).info('x', { a: 1 });
    expect(sink.info).not.toHaveBeenCalled();
    createLogger({ enabled: true, sink }).warn('x', { token: 'secret' });
    expect(sink.warn).toHaveBeenCalledWith('[TCalendar] x', { token: '***' });
  });
});
