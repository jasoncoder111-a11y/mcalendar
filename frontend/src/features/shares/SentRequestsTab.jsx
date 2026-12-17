// WF-06 공유 요청 보내기와 보낸 요청 목록
import { useCallback, useEffect, useRef, useState } from 'react';
import { listShareRequests, createShareRequest, withdrawShareRequest } from '../../api/shares.js';
import { logger, maskEmail } from '../../utils/logger.js';
import { REASON_MAX, shareErrorText, isStaleError, requestStatusLabel, validateRequestForm } from './errorText.js';

export default function SentRequestsTab() {
  const [email, setEmail] = useState('');
  const [reason, setReason] = useState('');
  const [formError, setFormError] = useState('');
  const [notice, setNotice] = useState('');
  const [sending, setSending] = useState(false);
  const [items, setItems] = useState([]);
  const [status, setStatus] = useState('loading');
  const [loadError, setLoadError] = useState('');
  const [rowError, setRowError] = useState({ id: null, text: '' });
  const [busyId, setBusyId] = useState(null);
  const alive = useRef(true);

  const load = useCallback(async () => {
    try {
      const data = await listShareRequests('sent');
      if (!alive.current) return;
      setItems(data); setStatus('ready');
    } catch (err) {
      if (!alive.current) return;
      logger.warn('shares.sent_load_failed', { code: err.code });
      setLoadError(shareErrorText(err)); setStatus('error');
    }
  }, []);

  useEffect(() => {
    alive.current = true;
    load();
    return () => { alive.current = false; };
  }, [load]);

  const reasonLen = [...reason].length;

  async function onSubmit(e) {
    e.preventDefault();
    setNotice('');
    const invalid = validateRequestForm(email, reason);
    if (invalid) { setFormError(invalid); return; }
    setFormError(''); setSending(true);
    try {
      await createShareRequest(email.trim(), reason.trim());
      logger.info('shares.request_sent', { ownerEmail: email.trim() });
      setEmail(''); setReason('');
      setNotice('요청을 보냈습니다');
      await load();
    } catch (err) {
      logger.warn('shares.request_failed', { code: err.code, ownerEmail: maskEmail(email.trim()) });
      setFormError(shareErrorText(err));
    } finally {
      setSending(false);
    }
  }

  async function onWithdraw(item) {
    setBusyId(item.id); setRowError({ id: null, text: '' });
    try {
      await withdrawShareRequest(item.id);
      logger.info('shares.request_withdrawn', { id: item.id });
      await load();
    } catch (err) {
      setRowError({ id: item.id, text: shareErrorText(err) });
      if (isStaleError(err)) load();
    } finally {
      setBusyId(null);
    }
  }

  return (
    <>
      <form className="share-card" onSubmit={onSubmit} noValidate>
        <h2 className="share-section-title">공유 요청 보내기</h2>
        <label className="field">
          <span className="field__label">상대 이메일</span>
          <input className="field__input" type="email" autoComplete="off" value={email}
            onChange={(e) => { setEmail(e.target.value); setFormError(''); setNotice(''); }} />
        </label>
        <label className="field">
          <span className="field__label">요청 이유</span>
          <textarea className="field__input share-textarea" value={reason}
            onChange={(e) => { setReason(e.target.value); setFormError(''); setNotice(''); }} />
          <span className={`share-counter${reasonLen > REASON_MAX ? ' share-counter--over' : ''}`}>{reasonLen}/{REASON_MAX}</span>
        </label>
        <p className="share-error" role="alert">{formError}</p>
        {notice && <p className="share-notice" role="status">{notice}</p>}
        <button type="submit" className="btn btn--primary" disabled={sending} style={{ marginTop: 12 }}>요청 보내기</button>
      </form>

      <section className="share-card" aria-label="보낸 요청">
        <h2 className="share-section-title">보낸 요청</h2>
        {status === 'loading' && <p className="share-state" role="status">불러오는 중입니다</p>}
        {status === 'error' && (
          <div className="share-state" role="alert">
            <p>{loadError}</p>
            <button type="button" className="btn" onClick={() => { setStatus('loading'); load(); }}>다시 시도</button>
          </div>
        )}
        {status === 'ready' && items.length === 0 && <p className="share-state">보낸 요청이 없습니다</p>}
        {status === 'ready' && items.length > 0 && (
          <ul className="share-list">
            {items.map((item) => (
              <li key={item.id} className="share-item">
                <div className="share-item__line">
                  <span className="share-item__email">{item.owner.email}</span>
                  <span className={`share-badge share-badge--${item.status}`}>{requestStatusLabel(item.status)}</span>
                  {item.status === 'pending' && (
                    <button type="button" className="btn share-item__actions--end" disabled={busyId === item.id}
                      onClick={() => onWithdraw(item)} aria-label={`${item.owner.email} 요청 철회`}>철회</button>
                  )}
                </div>
                {rowError.id === item.id && <p className="share-error" role="alert">{rowError.text}</p>}
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
