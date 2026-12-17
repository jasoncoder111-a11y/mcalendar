// WF-08 공유 관리: 내가 공유 중(소유자)과 공유받는 중(요청자)
import { useCallback, useEffect, useRef, useState } from 'react';
import Dialog from '../../components/Dialog.jsx';
import { listCategories } from '../../api/categories.js';
import { listShares, replaceSharedCategories, stopShare, cancelShare } from '../../api/shares.js';
import { logger, maskEmail } from '../../utils/logger.js';
import { shareErrorText, isStaleError } from './errorText.js';

const sameSet = (a, b) => a.size === b.size && [...a].every((x) => b.has(x));

function OwnerCard({ share, allCategories, onChanged, onAskStop, error, setError, busy }) {
  const initial = new Set(share.categories.map((c) => c.id));
  const [selected, setSelected] = useState(initial);
  const [saving, setSaving] = useState(false);
  const dirty = !sameSet(selected, initial);

  function toggle(id) {
    setSelected((prev) => { const next = new Set(prev); if (next.has(id)) next.delete(id); else next.add(id); return next; });
    setError(share.id, '');
  }

  async function save() {
    // 모두 제외하는 경우도 서버가 SHARE_LAST_CATEGORY로 거부하고 공유 중단을 안내한다(FR-17의 2번)
    setSaving(true); setError(share.id, '');
    try {
      const updated = await replaceSharedCategories(share.id, [...selected]);
      logger.info('shares.categories_replaced', { id: share.id, count: updated.categories.length });
      onChanged(updated);
    } catch (err) {
      setError(share.id, shareErrorText(err));
      if (isStaleError(err)) onChanged(null, true);
    } finally {
      setSaving(false);
    }
  }

  return (
    <li className="share-card">
      <div className="share-item__line"><span className="share-item__email">{share.requester.email}</span></div>
      <div className="share-checks" role="group" aria-label={`${share.requester.email}에게 공유할 카테고리`}>
        {allCategories.map((c) => (
          <label key={c.id} className="share-check">
            <input type="checkbox" checked={selected.has(c.id)} onChange={() => toggle(c.id)} />
            <span>{c.name}</span>
          </label>
        ))}
      </div>
      {error && <p className="share-error" role="alert">{error}</p>}
      <div className="share-item__actions">
        <button type="button" className="btn btn--primary btn--small" onClick={save} disabled={!dirty || saving || busy }>변경 저장</button>
        <button type="button" className="btn btn--danger" onClick={() => onAskStop(share)} disabled={busy}>공유 중단</button>
      </div>
    </li>
  );
}

export default function SharedManageTab() {
  const [owned, setOwned] = useState([]);
  const [received, setReceived] = useState([]);
  const [categories, setCategories] = useState([]);
  const [status, setStatus] = useState('loading');
  const [loadError, setLoadError] = useState('');
  const [errors, setErrors] = useState({}); // shareId → 문구
  const [confirm, setConfirm] = useState(null); // { kind: 'stop'|'cancel', share, busy, error }
  const alive = useRef(true);

  const load = useCallback(async () => {
    try {
      const [o, r, c] = await Promise.all([listShares('owner'), listShares('requester'), listCategories()]);
      if (!alive.current) return;
      setOwned(o); setReceived(r); setCategories(c); setStatus('ready');
    } catch (err) {
      if (!alive.current) return;
      logger.warn('shares.manage_load_failed', { code: err.code });
      setLoadError(shareErrorText(err)); setStatus('error');
    }
  }, []);

  useEffect(() => {
    alive.current = true;
    load();
    return () => { alive.current = false; };
  }, [load]);

  const setError = (id, text) => setErrors((prev) => ({ ...prev, [id]: text }));

  function onChanged(updated, reload) {
    if (reload) { load(); return; }
    setOwned((prev) => prev.map((s) => (s.id === updated.id ? updated : s)));
  }

  async function runConfirm() {
    const { kind, share } = confirm;
    setConfirm({ ...confirm, busy: true, error: '' });
    try {
      if (kind === 'stop') await stopShare(share.id); else await cancelShare(share.id);
      logger.info(kind === 'stop' ? 'shares.stopped' : 'shares.cancelled', { id: share.id, peer: maskEmail((kind === 'stop' ? share.requester : share.owner).email) });
      if (kind === 'stop') setOwned((prev) => prev.filter((s) => s.id !== share.id));
      else setReceived((prev) => prev.filter((s) => s.id !== share.id));
      setConfirm(null);
    } catch (err) {
      setConfirm({ ...confirm, busy: false, error: shareErrorText(err) });
      if (isStaleError(err)) load();
    }
  }

  if (status === 'loading') return <p className="share-state" role="status">불러오는 중입니다</p>;
  if (status === 'error') {
    return (
      <div className="share-state" role="alert">
        <p>{loadError}</p>
        <button type="button" className="btn" onClick={() => { setStatus('loading'); load(); }}>다시 시도</button>
      </div>
    );
  }
  if (owned.length === 0 && received.length === 0) return <p className="share-state">공유 중인 항목이 없습니다</p>;

  const peer = confirm && (confirm.kind === 'stop' ? confirm.share.requester.email : confirm.share.owner.email);

  return (
    <>
      <h2 className="share-heading">내가 공유 중 <span className="share-hint">(이 사람들이 내 일정을 봄)</span></h2>
      {owned.length === 0 && <p className="share-state">공유 중인 항목이 없습니다</p>}
      <ul className="share-list">
        {owned.map((s) => (
          <OwnerCard key={`${s.id}:${s.categories.map((c) => c.id).join(',')}`} share={s} allCategories={categories}
            onChanged={onChanged} onAskStop={(share) => setConfirm({ kind: 'stop', share, busy: false, error: '' })}
            error={errors[s.id] ?? ''} setError={setError} busy={Boolean(confirm)} />
        ))}
      </ul>

      <h2 className="share-heading">공유받는 중 <span className="share-hint">(내가 이 사람들의 일정을 봄)</span></h2>
      {received.length === 0 && <p className="share-state">공유받는 항목이 없습니다</p>}
      <ul className="share-list">
        {received.map((s) => (
          <li key={s.id} className="share-card">
            <div className="share-item__line">
              <span className="share-item__email">{s.owner.email}</span>
            </div>
            <p className="share-item__reason">{s.categories.map((c) => c.name).join(', ')}</p>
            <div className="share-item__actions">
              <button type="button" className="btn btn--danger" disabled={Boolean(confirm)}
                onClick={() => setConfirm({ kind: 'cancel', share: s, busy: false, error: '' })}>공유 취소</button>
            </div>
          </li>
        ))}
      </ul>

      <Dialog open={Boolean(confirm)} title={confirm?.kind === 'stop' ? '공유 중단' : '공유 취소'} onClose={confirm?.busy ? undefined : () => setConfirm(null)}
        actions={(
          <>
            <button type="button" className="btn" onClick={() => setConfirm(null)} disabled={confirm?.busy}>돌아가기</button>
            <button type="button" className="btn btn--danger" onClick={runConfirm} disabled={confirm?.busy}>
              {confirm?.kind === 'stop' ? '공유 중단' : '공유 취소'}
            </button>
          </>
        )}>
        <p>{confirm?.kind === 'stop'
          ? `${peer}에게 공유 중인 모든 카테고리를 중단합니다. 상대에게 내 일정이 더 보이지 않습니다.`
          : `${peer}의 일정을 더 이상 볼 수 없게 됩니다. 다시 보려면 새로 요청해야 합니다.`}</p>
        {confirm?.error && <p className="share-error" role="alert">{confirm.error}</p>}
      </Dialog>
    </>
  );
}
