// WF-03 월뷰 (스타일 가이드 5.6). 7열 격자, 칸당 칩 3개 + `+N`, 오늘 칸 강조, 드롭 칸 표시
// 모바일(767px 이하): 칩을 아이콘/점으로 줄이고 날짜를 누르면 아래 AgendaList에 그날 일정이 나온다 (제안)
import { limitChips, occurrenceKey } from '../../../utils/calendarLayout.js';
import { DAY_LABELS, dayOfWeek, formatTimeSpan, parseDate } from '../../../utils/date.js';
import { STATUS_LABELS, categoryLabel } from '../scheduleMeta.js';
import { ScheduleChip } from './ScheduleChip.jsx';

// props: days(격자 전체 날짜), byDay, baseMonth(보고 있는 달 1~12), today, mobile, selectedDate, drag(useCalendarDrag), onOpen, onSelectDate, onOpenDay
export default function MonthView({ days, byDay, baseMonth, today, mobile, selectedDate, drag, onOpen, onSelectDate, onOpenDay }) {
  return (
    <div className="mv" {...drag.leaveProps}>
      <div className="mv__head" aria-hidden="true">
        {DAY_LABELS.map((label, i) => <div key={label} className={`mv__dow${i === 0 ? ' is-sun' : ''}`}>{label}</div>)}
      </div>
      <div className="mv__grid">
        {days.map((date) => {
          const p = parseDate(date);
          const { visible, hidden } = limitChips(byDay[date] ?? []);
          const cls = ['mv__cell', date === today && 'is-today', p.month !== baseMonth && 'is-out', drag.overDate === date && 'is-over', mobile && date === selectedDate && 'is-selected']
            .filter(Boolean).join(' ');
          const openDay = () => (mobile ? onSelectDate(date) : onOpenDay(date));
          return (
            <div key={date} className={cls} data-date={date} onClick={mobile ? () => onSelectDate(date) : undefined} {...drag.cellProps(date)}>
              <button
                type="button"
                className={`mv__num${dayOfWeek(date) === 0 ? ' is-sun' : ''}`}
                aria-label={`${p.month}월 ${p.day}일`}
                onClick={(e) => { e.stopPropagation(); openDay(); }}
              >
                {p.day === 1 ? `${p.month}/${p.day}` : p.day}
              </button>
              <div className="mv__chips">
                {visible.map((o) => (
                  <ScheduleChip
                    key={occurrenceKey(o)}
                    occ={o}
                    day={date}
                    compact={mobile}
                    dragging={drag.draggingKey === occurrenceKey(o)}
                    dragProps={drag.itemProps(o, date)}
                    onOpen={mobile ? () => onSelectDate(date) : onOpen}
                  />
                ))}
              </div>
              {hidden > 0 && (
                <button type="button" className="mv__more" onClick={(e) => { e.stopPropagation(); openDay(); }} aria-label={`${hidden}개 더 보기`}>+{hidden}</button>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

// 모바일 월뷰: 선택한 날짜의 일정 목록 (시간·제목·카테고리). 행을 누르면 WF-04(수정)로 연다. 터치 환경이라 드래그 대신 수정 안내를 둔다
export function AgendaList({ date, items, coarse, onOpen }) {
  if (!date) return <p className="agenda__hint">날짜를 누르면 그날의 일정이 표시됩니다.</p>;
  const p = parseDate(date);
  return (
    <section className="agenda" aria-label={`${p.month}월 ${p.day}일 일정`}>
      <h2 className="agenda__title">{p.month}/{p.day}({DAY_LABELS[dayOfWeek(date)]}) 일정</h2>
      {coarse && items.length > 0 && <p className="agenda__hint">날짜·시간을 바꾸려면 일정을 눌러 [수정] 화면에서 변경하세요.</p>}
      {items.length === 0 && <p className="agenda__hint">이 날은 일정이 없습니다.</p>}
      <ul className="agenda__list">
        {items.map((o) => (
          <li key={occurrenceKey(o)}>
            <button type="button" className={`agenda__row ${o.isOwn ? 'is-own' : 'is-shared'}${o.isCompleted ? ' is-done' : ''}`} onClick={() => onOpen(o)}>
              <span className="agenda__time">{o.startTime ? formatTimeSpan(o.startTime, o.endTime) : '종일'}</span>
              <span className="agenda__body">
                <span className="agenda__name">{o.title}</span>
                <span className="agenda__meta">{categoryLabel(o)} · {STATUS_LABELS[o.status] ?? o.status}</span>
              </span>
              {o.isCompleted && <span className="agenda__done">✓ 완료</span>}
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
