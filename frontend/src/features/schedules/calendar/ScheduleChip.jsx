// WF-03 일정 칩(월뷰·종일 영역)과 시간 블록(주뷰·일뷰). 스타일 가이드 5.6, 5.7, WF 3.3
// 자신의 일정: 보라 계열 + 카테고리 첫 글자 아이콘 / 공유받은 일정: 주황 계열 + 아이콘 없음(소유자 표시) / 완료: 회색 + '완료' 글자
// 상태(status, isCompleted)는 서버 응답 그대로 표시한다 (PR-12). 색만으로 구분하지 않는다 (스타일 가이드 7절)
import { categoryInitial, spanPosition } from '../../../utils/calendarLayout.js';
import { formatTime, formatTimeSpan } from '../../../utils/date.js';
import { STATUS_LABELS, categoryLabel, ownerLabel } from '../scheduleMeta.js';

const tooltip = (occ) => {
  const time = occ.startTime ? `${formatTimeSpan(occ.startTime, occ.endTime)} ` : '';
  return `${time}${occ.title} (${categoryLabel(occ)}, ${STATUS_LABELS[occ.status] ?? occ.status})`;
};

const onEnter = (action) => (e) => {
  if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); action(); }
};

// 자신의 일정은 카테고리 첫 글자, 공유받은 일정은 아이콘 없이 작은 점(축소 표시에서만 보인다)
function Icon({ occ }) {
  return occ.isOwn
    ? <span className="chip__icon" aria-hidden="true">{categoryInitial(occ.category?.name)}</span>
    : <span className="chip__dot" aria-hidden="true" />;
}

// 완료는 체크와 '완료' 글자, 기한 경과는 '!' 표시. 축소 표시에서는 글자를 화면 밖(스크린 리더용)으로만 둔다
function StatusMark({ occ }) {
  if (occ.isCompleted) {
    return <span className="chip__done"><span aria-hidden="true">✓</span><span className="chip__done-text">완료</span></span>;
  }
  if (occ.status === 'overdue') return <span className="chip__flag" title={STATUS_LABELS.overdue} aria-label={STATUS_LABELS.overdue}>!</span>;
  return null;
}

const classes = (...names) => names.filter(Boolean).join(' ');

// props: occ(서버 Occurrence), day(칸의 날짜), compact(아이콘만), dragProps(useCalendarDrag.itemProps), dragging, onOpen
export function ScheduleChip({ occ, day, compact = false, dragProps = {}, dragging = false, onOpen }) {
  const pos = spanPosition(occ, day);
  const continued = pos === 'middle' || pos === 'end';
  return (
    <div
      className={classes('chip', occ.isOwn ? 'chip--own' : 'chip--shared', occ.isCompleted && 'chip--done', `chip--${pos}`, compact && 'chip--compact', dragProps.draggable && 'chip--draggable', dragging && 'is-dragging')}
      role="button"
      tabIndex={0}
      title={tooltip(occ)}
      onClick={() => onOpen(occ)}
      onKeyDown={onEnter(() => onOpen(occ))}
      {...dragProps}
    >
      <Icon occ={occ} />
      <StatusMark occ={occ} />
      {!continued && occ.startTime && <span className="chip__time">{formatTime(occ.startTime)}</span>}
      <span className="chip__title">{occ.title}</span>
      {!occ.isOwn && <span className="chip__owner">{ownerLabel(occ.owner, false)}</span>}
    </div>
  );
}

// 시간 블록. block: calendarLayout.dayBlocks의 항목 { occ, top, height, col, cols }
export function ScheduleBlock({ block, day, compact = false, dragProps = {}, dragging = false, onOpen }) {
  const { occ, top, height, col, cols } = block;
  const showStatus = occ.isCompleted || occ.status === 'overdue';
  return (
    <div
      className={classes('blk', occ.isOwn ? 'blk--own' : 'blk--shared', occ.isCompleted && 'blk--done', compact && 'blk--compact', dragProps.draggable && 'blk--draggable', dragging && 'is-dragging')}
      style={{ top, height, left: `calc(${(col / cols) * 100}% + 1px)`, width: `calc(${100 / cols}% - 2px)` }}
      role="button"
      tabIndex={0}
      title={tooltip(occ)}
      onClick={() => onOpen(occ)}
      onKeyDown={onEnter(() => onOpen(occ))}
      {...dragProps}
    >
      <span className="blk__head">
        <Icon occ={occ} />
        <span className="blk__title">{occ.title}</span>
      </span>
      <span className="blk__time">{spanPosition(occ, day) === 'single' || spanPosition(occ, day) === 'start' ? formatTimeSpan(occ.startTime, occ.endTime) : '이어짐'}</span>
      {!occ.isOwn && <span className="blk__owner">{ownerLabel(occ.owner, false)}</span>}
      {showStatus && (
        <span className={classes('blk__status', occ.isCompleted ? 'is-done' : 'is-overdue')}>{occ.isCompleted ? '✓ 완료' : STATUS_LABELS.overdue}</span>
      )}
    </div>
  );
}
