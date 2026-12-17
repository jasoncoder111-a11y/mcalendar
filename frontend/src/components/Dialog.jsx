// 도메인을 모르는 공용 대화상자 (PR-15). 데스크톱은 화면 가운데, 모바일(360px)은 화면 아래에 폭을 채운다
import { useEffect, useId } from 'react';
import './Dialog.css';

export default function Dialog({ open, title, children, actions, onClose, width = 420 }) {
  const titleId = useId();
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => { if (e.key === 'Escape') onClose?.(); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="dialog__backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose?.(); }}>
      <div className="dialog" role="dialog" aria-modal="true" aria-labelledby={titleId} style={{ '--dialog-width': `${width}px` }}>
        <h2 className="dialog__title" id={titleId}>{title}</h2>
        <div className="dialog__body">{children}</div>
        {actions && <div className="dialog__actions">{actions}</div>}
      </div>
    </div>
  );
}
