// 도메인을 모르는 하단 시트: 항상 화면 아래에 폭을 채운다 (WF 5절 모바일 필터·승인 패널용)
import { useEffect, useId } from 'react';
import './BottomSheet.css';

export default function BottomSheet({ open, title, children, onClose }) {
  const titleId = useId();
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => { if (e.key === 'Escape') onClose?.(); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="sheet__backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose?.(); }}>
      <section className="sheet" role="dialog" aria-modal="true" aria-labelledby={titleId}>
        <header className="sheet__head">
          <h2 className="sheet__title" id={titleId}>{title}</h2>
          <button type="button" className="btn" onClick={onClose}>닫기</button>
        </header>
        <div className="sheet__body">{children}</div>
      </section>
    </div>
  );
}
