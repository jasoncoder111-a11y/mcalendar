// WF-05 카테고리 관리
import { useCallback, useEffect, useRef, useState } from 'react';
import { listCategories, createCategory, renameCategory, deleteCategory } from '../../api/categories.js';
import { listShares } from '../../api/shares.js';
import { listSchedules } from '../../api/schedules.js';
import { logger } from '../../utils/logger.js';
import CategoryDeleteDialog from './CategoryDeleteDialog.jsx';
import { CATEGORY_NAME_MAX, categoryErrorText, validateCategoryName, sharedBlockKind, isDefaultShared } from './errorText.js';
import './CategoryPage.css';

export default function CategoryPage() {
  const [items, setItems] = useState([]);
  const [status, setStatus] = useState('loading'); // loading | ready | error
  const [loadError, setLoadError] = useState('');
  const [newName, setNewName] = useState('');
  const [addError, setAddError] = useState('');
  const [adding, setAdding] = useState(false);
  const [editId, setEditId] = useState(null);
  const [editName, setEditName] = useState('');
  const [rowError, setRowError] = useState({ id: null, text: '' });
  const [pageError, setPageError] = useState(''); // 삭제 전 확인 실패 등
  const [del, setDel] = useState(null); // { cat, kind: 'warn'|'shared'|'last', busy, error }
  const [busyId, setBusyId] = useState(null);
  const alive = useRef(true);

  const load = useCallback(async () => {
    setStatus('loading');
    try {
      const data = await listCategories();
      if (!alive.current) return;
      setItems(data);
      setStatus('ready');
    } catch (err) {
      if (!alive.current) return;
      logger.warn('categories.load_failed', { code: err.code });
      setLoadError(categoryErrorText(err));
      setStatus('error');
    }
  }, []);

  useEffect(() => {
    alive.current = true;
    load();
    return () => { alive.current = false; };
  }, [load]);

  async function onAdd(e) {
    e.preventDefault();
    const invalid = validateCategoryName(newName);
    if (invalid) { setAddError(invalid); return; }
    setAddError(''); setAdding(true);
    try {
      const created = await createCategory(newName.trim());
      logger.info('categories.created', { id: created.id });
      setItems((prev) => [...prev, created]);
      setNewName('');
    } catch (err) {
      setAddError(categoryErrorText(err));
    } finally {
      setAdding(false);
    }
  }

  function startEdit(cat) { setEditId(cat.id); setEditName(cat.name); setRowError({ id: null, text: '' }); }
  function cancelEdit() { setEditId(null); setRowError({ id: null, text: '' }); }

  async function saveEdit(cat) {
    const invalid = validateCategoryName(editName);
    if (invalid) { setRowError({ id: cat.id, text: invalid }); return; }
    setBusyId(cat.id);
    try {
      const updated = await renameCategory(cat.id, editName.trim());
      logger.info('categories.renamed', { id: cat.id });
      setItems((prev) => prev.map((c) => (c.id === cat.id ? updated : c)));
      setEditId(null); setRowError({ id: null, text: '' });
    } catch (err) {
      setRowError({ id: cat.id, text: categoryErrorText(err) });
      if (err.code === 'CATEGORY_NOT_FOUND') load();
    } finally {
      setBusyId(null);
    }
  }

  // 삭제 요청. '기본'이 공유 중이고 이 카테고리는 공유 중이 아니면 먼저 경고 A를 보여 준다
  // 서버에는 확인 플래그가 없으므로(swagger U-09) 경고에서 확인한 뒤에 DELETE를 보낸다
  async function onDelete(cat) {
    setPageError(''); setBusyId(cat.id);
    try {
      const shares = await listShares('owner');
      const inShare = shares.some((s) => (s.categories ?? []).some((c) => c.id === cat.id));
      if (!inShare && isDefaultShared(shares)) {
        // WF-10: 옮겨질 일정 개수. 개수 전용 API가 없어 이 카테고리의 일정 목록 길이를 쓴다. 실패해도 경고는 연다
        const count = await listSchedules({ categoryIds: [cat.id] }).then((list) => list.length, () => null);
        setDel({ cat, kind: 'warn', busy: false, error: '', count });
      } else {
        await runDelete(cat); // 공유 중인 카테고리면 서버가 409로 안내 B를 열게 한다
      }
    } catch (err) {
      setPageError(categoryErrorText(err));
    } finally {
      setBusyId(null);
    }
  }

  async function runDelete(cat, fromWarn = false) {
    try {
      await deleteCategory(cat.id);
      logger.info('categories.deleted', { id: cat.id });
      setItems((prev) => prev.filter((c) => c.id !== cat.id));
      setDel(null);
      if (editId === cat.id) cancelEdit();
    } catch (err) {
      const kind = sharedBlockKind(err);
      if (kind) { setDel({ cat, kind, busy: false, error: '' }); return; }
      if (fromWarn) setDel((d) => ({ cat, kind: 'warn', busy: false, error: categoryErrorText(err), count: d?.count }));
      else setPageError(categoryErrorText(err));
      if (err.code === 'CATEGORY_NOT_FOUND') load();
    }
  }

  async function confirmWarn() {
    const { cat } = del;
    setDel({ ...del, busy: true, error: '' });
    await runDelete(cat, true);
  }

  return (
    <main className="category-page">
      <h1 className="category-page__title">카테고리 관리</h1>
      <form onSubmit={onAdd} noValidate aria-label="카테고리 추가">
        <div className="category-add">
          <input className={`field__input category-add__input${addError ? ' field__input--error' : ''}`} aria-label="새 카테고리 이름" placeholder="새 카테고리 이름"
            value={newName} maxLength={CATEGORY_NAME_MAX} aria-invalid={Boolean(addError)}
            onChange={(e) => { setNewName(e.target.value); setAddError(''); }} />
          <button type="submit" className="btn btn--primary" disabled={adding}>추가</button>
        </div>
        {addError && <p className="category-error" role="alert">{addError}</p>}
      </form>

      {pageError && <p className="category-error" role="alert">{pageError}</p>}

      {status === 'loading' && <p className="category-state" role="status">불러오는 중입니다</p>}
      {status === 'error' && (
        <div className="category-state" role="alert">
          <p>{loadError}</p>
          <button type="button" className="btn" onClick={load}>다시 시도</button>
        </div>
      )}
      {status === 'ready' && items.length === 0 && <p className="category-state">카테고리가 없습니다</p>}
      {status === 'ready' && items.length > 0 && (
        <ul className="category-list">
          {items.map((cat) => (
            <li key={cat.id} className="category-row">
              <div className="category-row__line">
                {editId === cat.id ? (
                  <>
                    <input className={`field__input category-row__input${rowError.id === cat.id ? ' field__input--error' : ''}`} aria-label={`${cat.name} 새 이름`}
                      value={editName} maxLength={CATEGORY_NAME_MAX} autoFocus
                      onChange={(e) => { setEditName(e.target.value); setRowError({ id: null, text: '' }); }}
                      onKeyDown={(e) => { if (e.key === 'Enter') saveEdit(cat); if (e.key === 'Escape') cancelEdit(); }} />
                    <span className="category-row__buttons">
                      <button type="button" className="btn btn--primary btn--small" onClick={() => saveEdit(cat)} disabled={busyId === cat.id}>저장</button>
                      <button type="button" className="btn" onClick={cancelEdit}>취소</button>
                    </span>
                  </>
                ) : (
                  <>
                    <span className="category-row__name">{cat.name}</span>
                    {cat.isDefault ? (
                      <span className="category-row__note">(수정, 삭제 불가)</span>
                    ) : (
                      <span className="category-row__buttons">
                        <button type="button" className="btn" onClick={() => startEdit(cat)} aria-label={`${cat.name} 수정`}>수정</button>
                        <button type="button" className="btn btn--danger" onClick={() => onDelete(cat)} disabled={busyId === cat.id} aria-label={`${cat.name} 삭제`}>삭제</button>
                      </span>
                    )}
                  </>
                )}
              </div>
              {rowError.id === cat.id && <p className="category-error" role="alert">{rowError.text}</p>}
            </li>
          ))}
        </ul>
      )}

      <CategoryDeleteDialog kind={del?.kind} name={del?.cat.name} count={del?.count} busy={del?.busy} error={del?.error}
        onConfirm={confirmWarn} onCancel={() => setDel(null)} />
    </main>
  );
}
