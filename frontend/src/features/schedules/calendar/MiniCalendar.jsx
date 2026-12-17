// WF-03 사이드바 미니 달력 (스타일 가이드 5.4). 날짜를 누르면 보고 있는 뷰는 그대로 두고 기준일만 옮긴다
import { useState } from 'react';
import { DAY_LABELS, addMonths, parseDate, startOfMonth, weekRange } from '../../../utils/date.js';
import { miniCalendarWeeks } from '../../../utils/calendarLayout.js';
import './MiniCalendar.css';

// props: date(현재 기준일), today, onPick(date)
export default function MiniCalendar({ date, today, onPick }) {
  const [shown, setShown] = useState(() => startOfMonth(date)); // 미니 달력이 보여 주는 달(기준일과 따로 넘긴다)
  const [open, setOpen] = useState(true);
  const view = parseDate(shown);
  const week = weekRange(date);
  const weeks = miniCalendarWeeks(view.year, view.month);
  const move = (n) => setShown(addMonths(shown, n));

  return (
    <section className="mini" aria-label="미니 달력">
      <div className="mini__head">
        <button type="button" className="mini__btn" aria-label="이전 달" onClick={() => move(-1)}>◀</button>
        <h2 className="mini__title">{view.year}.{String(view.month).padStart(2, '0')}</h2>
        <button type="button" className="mini__btn" aria-label="다음 달" onClick={() => move(1)}>▶</button>
        <button type="button" className="mini__btn mini__fold" aria-label={open ? '미니 달력 접기' : '미니 달력 펼치기'} aria-expanded={open} onClick={() => setOpen(!open)}>{open ? '^' : 'v'}</button>
      </div>
      {open && (
        <table className="mini__grid">
          <thead><tr>{DAY_LABELS.map((d, i) => <th key={d} scope="col" className={i === 0 ? 'is-sun' : ''}>{d}</th>)}</tr></thead>
          <tbody>
            {weeks.map((row) => (
              <tr key={row[0].date} className={row.some((c) => c.date >= week.from && c.date <= week.to) ? 'is-week' : ''}>
                {row.map((c, i) => (
                  <td key={c.date}>
                    <button type="button" aria-label={c.date}
                      className={['mini__day', !c.inMonth && 'is-out', i === 0 && c.inMonth && 'is-sun', c.date === today && 'is-today', c.date === date && 'is-current'].filter(Boolean).join(' ')}
                      onClick={() => onPick(c.date)}>{parseDate(c.date).day}</button>
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}
