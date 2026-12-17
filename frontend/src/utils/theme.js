// 화면 모드(라이트·다크·시스템). docs/9-style-guide.md 2.5. 선택은 이 브라우저에만 저장한다
export const THEME_KEY = 'tcalendar.theme';
export const THEME_CHOICES = ['light', 'dark', 'system'];
export const THEME_LABELS = { light: '라이트', dark: '다크', system: '시스템' };

export function readChoice(storage = globalThis.localStorage) {
  try {
    const value = storage?.getItem(THEME_KEY);
    return THEME_CHOICES.includes(value) ? value : 'system';
  } catch { return 'system'; } // 저장소를 못 쓰는 환경(개인정보 보호 모드 등)
}

export function writeChoice(choice, storage = globalThis.localStorage) {
  if (!THEME_CHOICES.includes(choice)) return;
  try { storage?.setItem(THEME_KEY, choice); } catch { /* 저장하지 못해도 이번 화면에는 적용한다 */ }
}

// 'system'이면 브라우저의 prefers-color-scheme을 따른다
export function resolveTheme(choice, prefersDark) {
  if (choice === 'dark') return 'dark';
  if (choice === 'light') return 'light';
  return prefersDark ? 'dark' : 'light';
}

export function nextChoice(choice) {
  return THEME_CHOICES[(THEME_CHOICES.indexOf(choice) + 1) % THEME_CHOICES.length];
}

const darkQuery = () => (typeof matchMedia === 'function' ? matchMedia('(prefers-color-scheme: dark)') : null);

export function applyTheme(choice, root = globalThis.document?.documentElement) {
  if (!root) return 'light';
  const resolved = resolveTheme(choice, Boolean(darkQuery()?.matches));
  root.setAttribute('data-theme', resolved);
  return resolved;
}

// 시스템 설정이 바뀌면 '시스템' 선택일 때만 따라간다. 해제 함수를 돌려준다
export function watchSystemTheme(getChoice) {
  const query = darkQuery();
  if (!query?.addEventListener) return () => {};
  const onChange = () => { if (getChoice() === 'system') applyTheme('system'); };
  query.addEventListener('change', onChange);
  return () => query.removeEventListener('change', onChange);
}
