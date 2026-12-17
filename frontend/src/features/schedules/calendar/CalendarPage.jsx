// WF-03 캘린더 (월·주·일 통합 컨테이너)
// 보기와 기준일은 URL 쿼리(?view=month|week|day&date=YYYY-MM-DD)로 유지한다. 필터(WF 3.2) 선택은 보기를 바꿔도 그대로다
// 회차 전개와 상태는 서버 /occurrences 응답만 쓴다 (PR-12). 드래그 이동은 낙관적으로 표시하고 실패하면 되돌린다 (FR-12)
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { moveSchedule } from '../../../api/schedules.js';
import {
  VIEWS, VIEW_LABELS, applyOptimisticMove, buildMoveRequest, groupByDay, isNoopMove, isRecurringOccurrence, occurrenceKey, occurrencePath,
  parseCalendarQuery, shiftDate, viewRange, viewTitle,
} from '../../../utils/calendarLayout.js';
import { eachDay, parseDate, todayString } from '../../../utils/date.js';
import { logger } from '../../../utils/logger.js';
import OwnerCategoryFilter, { FilterButton } from '../filter/OwnerCategoryFilter.jsx';
import useScheduleFilter from '../filter/useScheduleFilter.js';
import { describeScheduleError } from '../form/scheduleForm.js';
import RecurrenceConfirmDialog from '../form/RecurrenceConfirmDialog.jsx';
import MiniCalendar from './MiniCalendar.jsx';
import MonthView, { AgendaList } from './MonthView.jsx';
import TimeGridView from './TimeGridView.jsx';
import useCalendarDrag from './useCalendarDrag.js';
import useMediaQuery, { COARSE_QUERY, MOBILE_QUERY } from './useMediaQuery.js';
import useOccurrences from './useOccurrences.js';
import './CalendarPage.css';

const TOAST_MS = 5000;

export default function CalendarPage() {
  const navigate = useNavigate();
  const [search, setSearch] = useSearchParams();
  const today = todayString();
  const viewParam = search.get('view');
  const dateParam = search.get('date');
  const { view, date } = useMemo(() => parseCalendarQuery(viewParam, dateParam, today), [viewParam, dateParam, today]);

  const mobile = useMediaQuery(MOBILE_QUERY);
  const coarse = useMediaQuery(COARSE_QUERY); // 터치 환경: 드래그를 끄고 [수정]으로 안내한다
  const filter = useScheduleFilter();
  const { from, to } = useMemo(() => viewRange(view, date), [view, date]);
  const days = useMemo(() => eachDay(from, to), [from, to]);
  const { status, items, error, reload } = useOccurrences({
    ready: filter.ready, from, to, ownerIds: filter.idsQuery.ownerIds, categoryIds: filter.idsQuery.categoryIds,
  });

  const [pending, setPending] = useState(null); // 저장 응답을 기다리는 이동 { key, toDate, toTime? }
  const [confirmMove, setConfirmMove] = useState(null); // 반복 일정 이동 확인(WF-09) { occ, move }
  const [toast, setToast] = useState(null);
  const [selectedDate, setSelectedDate] = useState(null); // 모바일 월뷰에서 누른 날짜
  const [selectedOcc, setSelectedOcc] = useState(null); // 터치 환경에서 고른 일정([수정] 안내)

  useEffect(() => { setSelectedDate(null); setSelectedOcc(null); }, [view, date]);

  useEffect(() => {
    if (!toast) return undefined;
    const id = setTimeout(() => setToast(null), TOAST_MS);
    return () => clearTimeout(id);
  }, [toast]);

  const displayed = useMemo(() => applyOptimisticMove(items, pending), [items, pending]);
  const byDay = useMemo(() => groupByDay(displayed, from, to), [displayed, from, to]);

  const go = useCallback((nextView, nextDate) => setSearch({ view: nextView, date: nextDate }, { replace: true }), [setSearch]);

  async function commitMove(occ, move, confirmRecurrence) {
    setPending({ key: occurrenceKey(occ), ...move });
    try {
      await moveSchedule(occ.scheduleId, buildMoveRequest(occ, move), { confirmRecurrence });
      logger.info('calendar.moved', { recurring: isRecurringOccurrence(occ), withTime: !!move.toTime });
      await reload(true); // 서버가 계산한 결과로 다시 그린다
    } catch (err) {
      logger.warn('calendar.move_failed', { code: err.code });
      setToast({ id: Date.now(), message: `일정을 옮기지 못해 원래 위치로 되돌렸습니다. ${describeScheduleError(err).message}` });
      reload(true); // 다른 곳에서 바뀐 경우를 대비해 조용히 다시 불러온다
    } finally {
      setPending(null);
    }
  }

  const handleMove = (occ, move) => {
    if (isNoopMove(occ, move)) return;
    if (isRecurringOccurrence(occ)) setConfirmMove({ occ, move }); // 확인해야만 저장한다(Q-03). 확인 전에는 원래 위치 그대로
    else commitMove(occ, move, false);
  };

  const drag = useCalendarDrag({ enabled: !coarse && pending === null && confirmMove === null, onMove: handleMove });

  const openOcc = (occ) => navigate(occurrencePath(occ)); // 반복 일정은 ?occurrence=회차 시작일자 (FE-12)
  const selectOcc = (occ) => (coarse ? setSelectedOcc(occ) : openOcc(occ));

  const onConfirm = () => {
    const target = confirmMove;
    setConfirmMove(null);
    if (target) commitMove(target.occ, target.move, true);
  };

  const baseMonth = parseDate(date).month;
  const showAgenda = mobile && view === 'month';
  const noItems = status === 'done' && items.length === 0;

  return (
    <main className="cal">
      <div className="cal__layout">
        <div className="cal__side">
          {!mobile && <MiniCalendar date={date} today={today} onPick={(d) => go(view, d)} />}
          <OwnerCategoryFilter filter={filter} />
        </div>
        <section className="cal__main" aria-label="캘린더">
          <div className="cal__toolbar">
            <div className="cal__nav">
              <button type="button" className="btn cal__arrow" aria-label="이전" onClick={() => go(view, shiftDate(view, date, -1))}>‹</button>
              <button type="button" className="btn cal__arrow" aria-label="다음" onClick={() => go(view, shiftDate(view, date, 1))}>›</button>
              <button type="button" className="btn cal__today" onClick={() => go(view, today)}>오늘</button>
            </div>
            <h1 className="cal__title">{viewTitle(view, date)}</h1>
            <span className="cal__spacer" />
            <FilterButton filter={filter} />
            <div className="cal__tabs" role="group" aria-label="보기 전환">
              {VIEWS.map((v) => (
                <button key={v} type="button" className={`cal__tab${v === view ? ' is-active' : ''}`} aria-pressed={v === view} onClick={() => go(v, date)}>{VIEW_LABELS[v]}</button>
              ))}
            </div>
            <Link to={`/schedules/new?date=${today}`} className="btn btn--primary cal__new">+ 일정 등록</Link>
          </div>

          {status === 'loading' && <p className="cal__message" role="status">불러오는 중...</p>}
          {status === 'error' && (
            <p className="cal__message cal__message--error" role="alert">
              {error} <button type="button" className="btn btn--small" onClick={() => reload(false)}>다시 시도</button>
            </p>
          )}
          {noItems && <p className="cal__message cal__empty">이 기간에 표시할 일정이 없습니다</p>}

          {coarse && selectedOcc && (
            <div className="cal__select" role="status">
              <span className="cal__select-text"><strong>{selectedOcc.title}</strong> 날짜·시간은 [수정]에서 바꿀 수 있습니다.</span>
              <button type="button" className="btn btn--small" onClick={() => openOcc(selectedOcc)}>수정</button>
              <button type="button" className="btn btn--small" onClick={() => setSelectedOcc(null)}>닫기</button>
            </div>
          )}

          {status !== 'error' && (
            <div className={`cal__view${status === 'loading' ? ' is-loading' : ''}`}>
              {view === 'month' ? (
                <MonthView
                  days={days}
                  byDay={byDay}
                  baseMonth={baseMonth}
                  today={today}
                  mobile={mobile}
                  selectedDate={selectedDate}
                  drag={drag}
                  onOpen={selectOcc}
                  onSelectDate={setSelectedDate}
                  onOpenDay={(d) => go('day', d)}
                />
              ) : (
                <TimeGridView key={view} days={days} byDay={byDay} today={today} compact={mobile && view === 'week'} drag={drag} onOpen={selectOcc} />
              )}
            </div>
          )}

          {showAgenda && status !== 'error' && (
            <AgendaList date={selectedDate} items={selectedDate ? byDay[selectedDate] ?? [] : []} coarse={coarse} onOpen={openOcc} />
          )}
        </section>
      </div>

      {toast && (
        <div className="cal__toast" role="alert">
          <span>{toast.message}</span>
          <button type="button" className="cal__toast-close" aria-label="알림 닫기" onClick={() => setToast(null)}>×</button>
        </div>
      )}

      <RecurrenceConfirmDialog kind="drag" open={confirmMove !== null} onConfirm={onConfirm} onCancel={() => setConfirmMove(null)} />
    </main>
  );
}
