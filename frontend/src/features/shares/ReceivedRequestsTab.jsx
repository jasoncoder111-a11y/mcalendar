// WF-07 받은 요청 처리 (승인 시 카테고리 선택 패널: 데스크톱 Dialog, 모바일 BottomSheet)
import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import Dialog from '../../components/Dialog.jsx';
import BottomSheet from '../../components/BottomSheet.jsx';
import { listCategories } from '../../api/categories.js';
import { listShareRequests, approveShareRequest, rejectShareRequest } from '../../api/shares.js';
import { logger, maskEmail } from '../../utils/logger.js';
import { shareErrorText, isStaleError, validateCategorySelection } from './errorText.js';
import { useIsMobile } from './useIsMobile.js';

function ApprovePanel({ request, categories, catStatus, selected, error, busy, onToggle, onApprove, onCancel, onRetry }) {
  return (
    <div>
      <p>요청자 <strong>{request.requester.email}</strong></p>
      <h3 className="share-section-title">공유할 카테고리 (하나 이상)</h3>
      {catStatus === 'loading' && <p className="share-state" role="status">카테고리를 불러오는 중입니다</p>}
      {catStatus === 'error' && (
        <div className="share-state"><p>카테고리를 불러오지 못했습니다</p><button type="button" className="btn" onClick={onRetry}>다시 시도</button></div>
      )}
      {catStatus === 'ready' && (
        <div className="share-checks" role="group" aria-label="공유할 카테고리">
          {categories.map((c) => (
            <label key={c.id} className="share-check">
              <input type="checkbox" checked={selected.has(c.id)} onChange={() => onToggle(c.id)} />
              <span>{c.name}</span>
            </label>
          ))}
        </div>
      )}
      <p className="share-hint">앞으로 추가되는 일정도 보입니다.</p>
      <p className="share-error" role="alert">{error}</p>
      <div className="share-item__actions">
        <button type="button" className="btn btn--primary" onClick={onApprove} disabled={busy || catStatus !== 'ready'}>승인</button>
        <button type="button" className="btn" onClick={onCancel} disabled={busy}>취소</button>
      </div>
    </div>
  );
}

export default function ReceivedRequestsTab() {
  const navigate = useNavigate();
  const mobile = useIsMobile();
  const [items, setItems] = useState([]);
  const [status, setStatus] = useState('loading');
  const [loadError, setLoadError] = useState('');
  const [rowError, setRowError] = useState({ id: null, text: '' });
  const [busyId, setBusyId] = useState(null);
  const [panel, setPanel] = useState(null); // { request, error, busy }
  const [categories, setCategories] = useState([]);
  const [catStatus, setCatStatus] = useState('loading');
  const [selected, setSelected] = useState(new Set());
  const alive = useRef(true);

  const load = useCallback(async () => {
    try {
      const data = await listShareRequests('received');
      if (!alive.current) return;
      setItems(data); setStatus('ready');
    } catch (err) {
      if (!alive.current) return;
      logger.warn('shares.received_load_failed', { code: err.code });
      setLoadError(shareErrorText(err)); setStatus('error');
    }
  }, []);

  useEffect(() => {
    alive.current = true;
    load();
    return () => { alive.current = false; };
  }, [load]);

  const loadCategories = useCallback(async () => {
    setCatStatus('loading');
    try {
      const data = await listCategories();
      if (!alive.current) return;
      setCategories(data); setCatStatus('ready');
    } catch (err) {
      if (!alive.current) return;
      logger.warn('shares.categories_load_failed', { code: err.code });
      setCatStatus('error');
    }
  }, []);

  function openApprove(request) {
    setRowError({ id: null, text: '' });
    setSelected(new Set()); // 처음에는 하나도 고르지 않는다(제안): 미선택 오류를 확인할 수 있다
    setPanel({ request, error: '', busy: false });
    loadCategories();
  }

  const closePanel = () => setPanel((p) => (p?.busy ? p : null));
  const toggle = (id) => {
    setSelected((prev) => { const next = new Set(prev); if (next.has(id)) next.delete(id); else next.add(id); return next; });
    setPanel((p) => (p ? { ...p, error: '' } : p));
  };

  async function onApprove() {
    const invalid = validateCategorySelection([...selected]);
    if (invalid) { setPanel({ ...panel, error: invalid }); return; }
    const { request } = panel;
    setPanel({ ...panel, busy: true, error: '' });
    try {
      await approveShareRequest(request.id, [...selected]);
      logger.info('shares.approved', { id: request.id, requesterEmail: maskEmail(request.requester.email) });
      navigate('/share/manage'); // 승인 뒤 공유 관리로 이동(G-09, 제안)
    } catch (err) {
      setPanel({ request, busy: false, error: shareErrorText(err) });
      if (isStaleError(err)) load();
    }
  }

  async function onReject(request) {
    setBusyId(request.id); setRowError({ id: null, text: '' });
    try {
      await rejectShareRequest(request.id);
      logger.info('shares.rejected', { id: request.id });
      await load();
    } catch (err) {
      setRowError({ id: request.id, text: shareErrorText(err) });
      if (isStaleError(err)) load();
    } finally {
      setBusyId(null);
    }
  }

  const panelProps = panel && {
    request: panel.request, categories, catStatus, selected, error: panel.error, busy: panel.busy,
    onToggle: toggle, onApprove, onCancel: closePanel, onRetry: loadCategories,
  };

  return (
    <section className="share-card" aria-label="받은 요청">
      <h2 className="share-section-title">받은 요청</h2>
      {status === 'loading' && <p className="share-state" role="status">불러오는 중입니다</p>}
      {status === 'error' && (
        <div className="share-state" role="alert">
          <p>{loadError}</p>
          <button type="button" className="btn" onClick={() => { setStatus('loading'); load(); }}>다시 시도</button>
        </div>
      )}
      {status === 'ready' && items.length === 0 && <p className="share-state">받은 요청이 없습니다</p>}
      {status === 'ready' && items.length > 0 && (
        <ul className="share-list">
          {items.map((r) => (
            <li key={r.id} className="share-item">
              <div className="share-item__line">
                <span className="share-item__email">{r.requester.email}</span>
              </div>
              <p className="share-item__reason">{r.reason}</p>
              <div className="share-item__actions">
                <button type="button" className="btn btn--primary btn--small" onClick={() => openApprove(r)} disabled={busyId === r.id}>승인</button>
                <button type="button" className="btn" onClick={() => onReject(r)} disabled={busyId === r.id}>거절</button>
              </div>
              {rowError.id === r.id && <p className="share-error" role="alert">{rowError.text}</p>}
            </li>
          ))}
        </ul>
      )}

      {panel && !mobile && (
        <Dialog open title="공유 요청 승인" onClose={closePanel} width={480}><ApprovePanel {...panelProps} /></Dialog>
      )}
      {panel && mobile && (
        <BottomSheet open title="공유 요청 승인" onClose={closePanel}><ApprovePanel {...panelProps} /></BottomSheet>
      )}
    </section>
  );
}
