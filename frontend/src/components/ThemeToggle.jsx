// 화면 모드 전환 버튼 (docs/9-style-guide.md 2.5). 라이트 → 다크 → 시스템 순으로 돈다. 현재 선택을 글자로 보여 준다
import { useEffect, useState } from 'react';
import { THEME_LABELS, applyTheme, nextChoice, readChoice, watchSystemTheme, writeChoice } from '../utils/theme.js';
import './ThemeToggle.css';

export default function ThemeToggle() {
  const [choice, setChoice] = useState(() => readChoice());

  useEffect(() => { applyTheme(choice); }, [choice]);
  useEffect(() => watchSystemTheme(() => readChoice()), []);

  function onClick() {
    const next = nextChoice(choice);
    writeChoice(next);
    setChoice(next);
  }

  return (
    <button type="button" className="btn theme-toggle" onClick={onClick}
      aria-label={`화면 모드: ${THEME_LABELS[choice]}. 누르면 ${THEME_LABELS[nextChoice(choice)]}로 바뀝니다`}>
      {THEME_LABELS[choice]}
    </button>
  );
}
