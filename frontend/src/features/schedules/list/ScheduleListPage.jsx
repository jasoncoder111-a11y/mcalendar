// WF-02 일정 목록
// 필터(WF 3.2)와 정렬을 바꾸면 서버에 다시 묻고, 마지막 요청의 결과만 화면에 반영한다. 상태·회차는 서버 응답 그대로 (PR-12)
import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { completeSchedule, listSchedules, uncompleteSchedule } from '../../../api/schedules.js';
import { formatDateSpan, formatTimeSpan } from '../../../utils/date.js';
import { logger } from '../../../utils/logger.js';
import OwnerCategoryFilter, { FilterButton } from '../filter/OwnerCategoryFilter.jsx';
import useScheduleFilter from '../filter/useScheduleFilter.js';
import { STATUS_LABELS, categoryLabel, isRecurring } from '../scheduleMeta.js';
import { describeScheduleError } from '../form/scheduleForm.js';
import './ScheduleListPage.css';

const SORTS = [
  { value: 'start', label: '시작일시' },
  { value: 'end', label: '종료일시' },
];

// 상태 배지: 색과 글자를 함께 쓴다 (docs/9-style-guide.md 2.3, 7절)
function StatusBadge({ schedule }) {
  return (
    <span className="slist__status">
      <span className={`status-badge status-badge--${schedule.status.replace('_', '-')}`}>{STATUS_LABELS[schedule.status] ?? schedule.status}</span>
      {schedule.hasOverdueOccurrence && schedule.status !== 'overdue' && <span className="slist__hint">지난 회차 미완료</span>}
    </span>
  );
}

// 완료 체크: 소유자의 비반복 일정만 활성. 공유받은 일정과 반복 일정은 [-] 비활성 (WF-02, FR-19의 5번)
function CompleteCheck({ schedule, busy, onToggle }) {
  const ref = useRef(null);
  const reason = !schedule.isOwn ? '공유받은 일정은 완료할 수 없습니다' : isRecurring(schedule) ? '반복 일정은 캘린더에서 회차를 선택해 완료합니다' : null;
  useEffect(() => { if (ref.current) ref.current.indeterminate = reason !== null; }, [reason]);
  return (
    <input
      ref={ref}
      type="checkbox"
      className="slist__check"
      aria-label={`${schedule.title} 완료`}
      title={reason ?? undefined}
      checked={reason === null && schedule.isCompleted}
      disabled={reason !== null || busy}
      onClick={(e) => e.stopPropagation()}
      onChange={(e) => onToggle(schedule, e.target.checked)}
    />
  );
}

function TitleLink({ schedule }) {
  return (
    <>
      <Link to={`/schedules/${schedule.id}`} className="slist__title" onClick={(e) => e.stopPropagation()}>{schedule.title}</Link>
      {isRecurring(schedule) && <span className="slist__recur"> (반복)</span>}
    </>
  );
}

export default function ScheduleListPage() {
  const navigate = useNavigate();
  const filter = useScheduleFilter();
  const { ready, params } = filter;
  const [sort, setSort] = useState('start');
  const [state, setState] = useState({ status: 'loading', items: [], error: null });
  const [actionError, setActionError] = useState(null);
  const [busyIds, setBusyIds] = useState(() => new Set());
  const [reloadKey, setReloadKey] = useState(0);
  const silentRef = useRef(false); // 완료 체크 뒤 조용히 다시 불러올 때는 로딩 표시를 하지 않는다

  // 필터·정렬이 바뀔 때마다 다시 호출. 이전 요청의 응답은 cleanup의 alive 플래그로 버린다(마지막 요청만 반영)
  useEffect(() => {
    if (!ready) return undefined;
    let alive = true;
    if (!silentRef.current) setState((s) => ({ ...s, status: 'loading', error: null }));
    silentRef.current = false;
    listSchedules({ ...params, sort })
      .then((items) => {
        if (!alive) return;
        logger.info('scheduleList.loaded', { count: items.length, sort });
        setState({ status: 'done', items, error: null });
      })
      .catch((err) => {
        if (!alive) return;
        logger.warn('scheduleList.failed', { code: err.code });
        setState({ status: 'error', items: [], error: describeScheduleError(err).message });
      });
    return () => { alive = false; };
  }, [ready, params, sort, reloadKey]);

  const retry = useCallback(() => setReloadKey((k) => k + 1), []);

  async function toggleComplete(schedule, checked) {
    setActionError(null);
    setBusyIds((s) => new Set(s).add(schedule.id));
    try {
      const next = checked ? await completeSchedule(schedule.id) : await uncompleteSchedule(schedule.id);
      setState((s) => ({ ...s, items: s.items.map((it) => (it.id === next.id ? next : it)) })); // 서버가 계산한 상태 그대로
      silentRef.current = true;
      setReloadKey((k) => k + 1); // 상태 필터에 맞지 않게 된 행을 정리한다
    } catch (err) {
      logger.warn('scheduleList.complete_failed', { code: err.code });
      setActionError(describeScheduleError(err).message);
    } finally {
      setBusyIds((s) => { const n = new Set(s); n.delete(schedule.id); return n; });
    }
  }

  const { status, items, error } = state;
  const open = (s) => navigate(`/schedules/${s.id}`);

  return (
    <main className="slist">
      <header className="slist__head">
        <h1 className="slist__heading">일정 목록</h1>
        <Link to="/schedules/new" className="btn btn--primary slist__new">+ 일정 등록</Link>
      </header>
      <div className="slist__layout">
        <OwnerCategoryFilter filter={filter} showStatusPeriod />
        <section className="slist__main" aria-label="일정 목록">
          <div className="slist__toolbar">
            <FilterButton filter={filter} />
            <label className="slist__sort">
              <span>정렬</span>
              <select className="field__input" value={sort} onChange={(e) => setSort(e.target.value)}>
                {SORTS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
              </select>
            </label>
          </div>

          {actionError && <p className="slist__message slist__message--error" role="alert">{actionError}</p>}
          {status === 'loading' && <p className="slist__message">불러오는 중...</p>}
          {status === 'error' && (
            <p className="slist__message slist__message--error" role="alert">
              {error} <button type="button" className="btn btn--small" onClick={retry}>다시 시도</button>
            </p>
          )}
          {status === 'done' && items.length === 0 && <p className="slist__message slist__empty">조건에 맞는 일정이 없습니다</p>}

          {status === 'done' && items.length > 0 && (
            <>
              <table className="slist__table">
                <thead>
                  <tr><th className="slist__c-check">완료</th><th>제목</th><th className="slist__c-period">기간</th><th className="slist__c-cat">카테고리</th><th className="slist__c-status">상태</th></tr>
                </thead>
                <tbody>
                  {items.map((s) => (
                    <tr key={s.id} onClick={() => open(s)}>
                      <td className="slist__c-check"><CompleteCheck schedule={s} busy={busyIds.has(s.id)} onToggle={toggleComplete} /></td>
                      <td className="slist__c-title"><TitleLink schedule={s} /></td>
                      <td className="slist__c-period"><span>{formatDateSpan(s.startDate, s.endDate)}</span> <span className="slist__time">{formatTimeSpan(s.startTime, s.endTime)}</span></td>
                      <td className="slist__c-cat">{categoryLabel(s)}</td>
                      <td className="slist__c-status"><StatusBadge schedule={s} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>

              <ul className="slist__cards">
                {items.map((s) => (
                  <li key={s.id} className="slist__card" onClick={() => open(s)}>
                    <div className="slist__card-top">
                      <CompleteCheck schedule={s} busy={busyIds.has(s.id)} onToggle={toggleComplete} />
                      <span className="slist__card-title"><TitleLink schedule={s} /></span>
                    </div>
                    <div className="slist__card-meta">
                      <span>{formatDateSpan(s.startDate, s.endDate)} {formatTimeSpan(s.startTime, s.endTime)}</span>
                      <StatusBadge schedule={s} />
                    </div>
                    <div className="slist__card-cat">{categoryLabel(s)}</div>
                  </li>
                ))}
              </ul>
            </>
          )}
        </section>
      </div>
    </main>
  );
}
