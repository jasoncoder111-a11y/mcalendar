import { describe, expect, it } from 'vitest';
import { THEME_KEY, nextChoice, readChoice, resolveTheme, writeChoice, applyTheme } from '../src/utils/theme.js';

const memory = () => { const m = new Map(); return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)) }; };

describe('화면 모드 (docs/9-style-guide.md 2.5)', () => {
  it('저장된 값이 없거나 잘못되면 system이다', () => {
    expect(readChoice(memory())).toBe('system');
    const s = memory(); s.setItem(THEME_KEY, 'neon');
    expect(readChoice(s)).toBe('system');
  });
  it('선택을 저장하고 다시 읽는다. 잘못된 값은 저장하지 않는다', () => {
    const s = memory();
    writeChoice('dark', s); expect(readChoice(s)).toBe('dark');
    writeChoice('neon', s); expect(readChoice(s)).toBe('dark');
  });
  it('저장소를 쓸 수 없어도 오류 없이 system으로 동작한다', () => {
    const broken = { getItem() { throw new Error('denied'); }, setItem() { throw new Error('denied'); } };
    expect(readChoice(broken)).toBe('system');
    expect(() => writeChoice('dark', broken)).not.toThrow();
  });
  it('system은 시스템 설정을 따르고 light·dark는 고정이다', () => {
    expect(resolveTheme('system', true)).toBe('dark');
    expect(resolveTheme('system', false)).toBe('light');
    expect(resolveTheme('dark', false)).toBe('dark');
    expect(resolveTheme('light', true)).toBe('light');
  });
  it('전환 순서는 라이트 → 다크 → 시스템 → 라이트다', () => {
    expect(['light', 'dark', 'system'].map(nextChoice)).toEqual(['dark', 'system', 'light']);
  });
  it('html의 data-theme 속성에 적용한다', () => {
    const attrs = {}; const root = { setAttribute: (k, v) => { attrs[k] = v; } };
    expect(applyTheme('dark', root)).toBe('dark');
    expect(attrs['data-theme']).toBe('dark');
  });
});
