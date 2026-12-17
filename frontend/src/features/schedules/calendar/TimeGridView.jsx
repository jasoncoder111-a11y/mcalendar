// WF-03 주뷰·일뷰 시간 격자 (스타일 가이드 5.7). 날짜 머리글, 종일 영역(28px 이상), 시간 눈금 1시간 60px, 오늘 열 배경, 현재 시각선
// 모바일: 일뷰는 제목 포함, 주뷰는 아이콘 블록만(compact) (제안)
import { useEffect, useRef, useState } from 'react';
import { HOUR_HEIGHT, dayBlocks, isAllDay, minutesOfDay, occurrenceKey } from '../../../utils/calendarLayout.js';
import { DAY_LABELS, dayOfWeek, parseDate } from '../../../utils/date.js';
import { ScheduleBlock, ScheduleChip } from './ScheduleChip.jsx';

const HOURS = Array.from({ length: 24 }, (_, h) => h);
const INITIAL_SCROLL_HOUR = 8; // 처음에는 오전 8시 근처가 보이게 한다

// 현재 시각선용 시계. 1분마다 갱신(표시 전용, 상태 판단은 서버)
function useNowMinutes() {
  const [now, setNow] = useState(() => minutesOfDay());
  useEffect(() => {
    const id = setInterval(() => setNow(minutesOfDay()), 60000);
    return () => clearInterval(id);
  }, []);
  return now;
}

// props: days, byDay, today, compact(아이콘만), drag(useCalendarDrag), onOpen
export default function TimeGridView({ days, byDay, today, compact, drag, onOpen }) {
  const scrollRef = useRef(null);
  const nowMin = useNowMinutes();

  useEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = INITIAL_SCROLL_HOUR * HOUR_HEIGHT;
  }, []);

  const dayHead = (date) => {
    const p = parseDate(date);
    const dow = dayOfWeek(date);
    return (
      <div key={date} className={`tg__dayhead${date === today ? ' is-today' : ''}${dow === 0 ? ' is-sun' : ''}`}>
        <span className="tg__daynum">{p.day}</span> <span>{DAY_LABELS[dow]}</span>
      </div>
    );
  };

  const colClass = (date) => `tg__col${date === today ? ' is-today' : ''}${drag.overDate === date ? ' is-over' : ''}`;

  return (
    <div className="tg" style={{ '--tg-cols': days.length, '--tg-hour': `${HOUR_HEIGHT}px` }}>
      <div className="tg__head">
        <div className="tg__gutter" />
        {days.map(dayHead)}
      </div>

      <div className="tg__allday" {...drag.leaveProps}>
        <div className="tg__gutter tg__gutter--label">종일</div>
        {days.map((date) => (
          <div
            key={date}
            className={`tg__allcell${date === today ? ' is-today' : ''}${drag.overDate === date ? ' is-over' : ''}`}
            {...drag.cellProps(date, { accept: (d) => !d.timed })}
          >
            {(byDay[date] ?? []).filter(isAllDay).map((o) => (
              <ScheduleChip
                key={occurrenceKey(o)}
                occ={o}
                day={date}
                compact={compact}
                dragging={drag.draggingKey === occurrenceKey(o)}
                dragProps={drag.itemProps(o, date)}
                onOpen={onOpen}
              />
            ))}
          </div>
        ))}
      </div>

      <div className="tg__scroll" ref={scrollRef}>
        <div className="tg__body">
          <div className="tg__hours" aria-hidden="true">
            {HOURS.map((h) => <div key={h} className="tg__hour">{h > 0 && <span>{String(h).padStart(2, '0')}:00</span>}</div>)}
          </div>
          <div className="tg__cols" {...drag.gridProps(days)}>
            {days.map((date) => (
              <div key={date} className={colClass(date)} data-date={date}>
                {dayBlocks(byDay[date] ?? [], date).map((block) => (
                  <ScheduleBlock
                    key={occurrenceKey(block.occ)}
                    block={block}
                    day={date}
                    compact={compact}
                    dragging={drag.draggingKey === occurrenceKey(block.occ)}
                    dragProps={drag.itemProps(block.occ, date, { timed: date === block.occ.occurrenceStartDate })}
                    onOpen={onOpen}
                  />
                ))}
                {date === today && <div className="tg__now" style={{ top: (nowMin * HOUR_HEIGHT) / 60 }} aria-hidden="true" />}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
