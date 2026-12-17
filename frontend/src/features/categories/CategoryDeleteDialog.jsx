// WF-10 카테고리 삭제 경고 대화상자
// kind: 'warn'(경고 A: '기본'이 공유 중이라 일정이 노출됨), 'shared'·'last'(안내 B: 공유 중인 카테고리는 삭제 불가, Q-12)
import Dialog from '../../components/Dialog.jsx';

export default function CategoryDeleteDialog({ kind, name, count = null, busy = false, error = '', onConfirm, onCancel }) {
  const open = Boolean(kind);
  if (kind === 'shared' || kind === 'last') {
    return (
      <Dialog open={open} title="공유 중인 카테고리는 삭제할 수 없습니다" onClose={onCancel}
        actions={<button type="button" className="btn btn--primary btn--small" onClick={onCancel}>확인</button>}>
        <p>'{name}'는 공유 중입니다.</p>
        <p>{kind === 'last'
          ? '공유의 마지막 카테고리입니다. 공유 관리에서 공유를 중단한 뒤 삭제하세요.'
          : '먼저 공유 관리에서 공유 카테고리에서 제외한 뒤 삭제하세요.'}</p>
      </Dialog>
    );
  }
  return (
    <Dialog open={open} title="카테고리 삭제" onClose={busy ? undefined : onCancel}
      actions={(
        <>
          <button type="button" className="btn" onClick={onCancel} disabled={busy}>취소</button>
          <button type="button" className="btn btn--danger" onClick={onConfirm} disabled={busy}>삭제</button>
        </>
      )}>
      <p>{typeof count === 'number' ? `'${name}'의 일정 ${count}개는` : `'${name}'의 일정은`} '기본'으로 이동합니다.</p>
      <p>'기본'이 공유 중이라 이동한 일정이 공유 대상에게 보이게 됩니다.</p>
      {error && <p className="category-error" role="alert">{error}</p>}
    </Dialog>
  );
}
