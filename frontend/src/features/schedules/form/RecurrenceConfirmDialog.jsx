// WF-09 반복 일정 변경 확인 대화상자. "이 회차만" 선택지는 Q-03이 이후 검토로 남겨 두어 만들지 않는다
import Dialog from '../../../components/Dialog.jsx';

// 호출 종류별 안내 문구 (WF-09 표)
export const CONFIRM_TEXT = {
  save: { body: '수정 내용을 모든 회차에 적용합니다.', confirm: '저장' },
  delete: { body: '모든 회차를 삭제합니다.', confirm: '삭제' },
  drag: { body: '이동을 모든 회차에 적용합니다.', confirm: '확인' },
};

export default function RecurrenceConfirmDialog({ kind, open, onConfirm, onCancel }) {
  const text = CONFIRM_TEXT[kind] ?? CONFIRM_TEXT.save;
  return (
    <Dialog
      open={open}
      title="반복 일정 전체에 적용됩니다"
      onClose={onCancel}
      actions={(
        <>
          <button type="button" className="btn" onClick={onCancel}>취소</button>
          <button type="button" className={kind === 'delete' ? 'btn btn--danger' : 'btn btn--primary btn--small'} onClick={onConfirm}>확인</button>
        </>
      )}
    >
      <p>이 일정은 반복 일정입니다. 변경은 모든 회차에 적용됩니다.</p>
      <p>{text.body}</p>
    </Dialog>
  );
}
