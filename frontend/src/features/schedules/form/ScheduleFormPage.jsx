// WF-04 일정 등록·수정·삭제·완료
// 라우트: /schedules/new(?date=YYYY-MM-DD), /schedules/:scheduleId(?occurrence=YYYY-MM-DD, 반복 일정의 그 회차 완료 처리)
import { useCallback, useEffect, useState } from 'react';
import { useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { request } from '../../../api/client.js';
import {
  completeOccurrence, completeSchedule, createSchedule, deleteSchedule, getSchedule, listOccurrences,
  uncompleteOccurrence, uncompleteSchedule, updateSchedule,
} from '../../../api/schedules.js';
import { isValidDateString } from '../../../utils/date.js';
import { logger } from '../../../utils/logger.js';
import { RECURRENCE_OPTIONS, isRecurring, ownerLabel } from '../scheduleMeta.js';
import RecurrenceConfirmDialog from './RecurrenceConfirmDialog.jsx';
import { describeScheduleError, emptyForm, formFromSchedule, toScheduleInput } from './scheduleForm.js';
import './ScheduleFormPage.css';

// 자신의 카테고리 목록 (GET /categories). 카테고리 API 래퍼는 다른 담당이라 폼 안에서 직접 부른다
const fetchMyCategories = () => request('GET', '/categories');

// 모바일 전체 화면 폼: 하단 탭을 숨기는 body 클래스 (ScheduleFormPage.css)
function useHideTabbar() {
  useEffect(() => {
    document.body.classList.add('is-form-page');
    return () => document.body.classList.remove('is-form-page');
  }, []);
}

export default function ScheduleFormPage() {
  useHideTabbar();
  const { scheduleId } = useParams();
  const isEdit = scheduleId !== undefined;
  const [search] = useSearchParams();
  const occurrence = isValidDateString(search.get('occurrence')) ? search.get('occurrence') : null;
  const navigate = useNavigate();
  const location = useLocation();

  const [values, setValues] = useState(() => emptyForm({ date: search.get('date') }));
  const [schedule, setSchedule] = useState(null); // 수정 모드에서 불러온 일정
  const [categories, setCategories] = useState([]);
  const [occCompleted, setOccCompleted] = useState(false);
  const [errors, setErrors] = useState({});
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState(null); // 'save' | 'delete'

  const readOnly = isEdit && !!schedule && !schedule.isOwn; // 공유받은 일정: 모든 입력·버튼 비활성 (FR-05의 3번, Q-20)
  const recurring = isRecurring(schedule);

  // 저장·취소·삭제 뒤 이전 화면으로. 이전 기록이 없으면(주소로 바로 진입) 캘린더
  const leave = useCallback(() => {
    if (location.key !== 'default') navigate(-1);
    else navigate('/calendar', { replace: true });
  }, [location.key, navigate]);

  // 카테고리 목록과(수정 시) 일정 불러오기
  useEffect(() => {
    let alive = true;
    setLoading(true);
    setLoadError(null);
    (async () => {
      try {
        const [cats, loaded] = await Promise.all([fetchMyCategories(), isEdit ? getSchedule(scheduleId) : null]);
        if (!alive) return;
        setCategories(cats);
        if (loaded) {
          setSchedule(loaded);
          setValues(formFromSchedule(loaded));
        } else {
          const base = cats.find((c) => c.isDefault) ?? cats[0];
          setValues((v) => ({ ...v, categoryId: v.categoryId || (base ? String(base.id) : '') })); // 기본 선택 (FR-04의 2번)
        }
        // 반복 일정의 회차 완료 상태: 그 하루 범위의 회차 조회에서 찾는다
        if (loaded && occurrence && isRecurring(loaded) && loaded.isOwn) {
          const list = await listOccurrences({ from: occurrence, to: occurrence });
          if (!alive) return;
          setOccCompleted(list.some((o) => o.scheduleId === loaded.id && o.occurrenceStartDate === occurrence && o.isCompleted));
        }
        logger.info('scheduleForm.loaded', { mode: isEdit ? 'edit' : 'new' });
      } catch (err) {
        if (!alive) return;
        logger.warn('scheduleForm.load_failed', { code: err.code });
        setLoadError(describeScheduleError(err).message);
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => { alive = false; };
  }, [isEdit, scheduleId, occurrence]);

  const setField = (name) => (e) => {
    const value = e.target.value;
    setValues((v) => {
      const next = { ...v, [name]: value };
      // 시작일자를 바꿀 때 종료일자가 비었거나 더 빠르면 함께 맞춘다(편의). 문자열 비교는 YYYY-MM-DD에서 날짜 순서와 같다
      if (name === 'startDate' && isValidDateString(value) && (!isValidDateString(v.endDate) || v.endDate < value)) next.endDate = value;
      return next;
    });
    setErrors({});
  };

  async function save(confirmRecurrence) {
    setBusy(true);
    setErrors({});
    try {
      const input = toScheduleInput(values);
      if (isEdit) await updateSchedule(scheduleId, input, { confirmRecurrence });
      else await createSchedule(input);
      logger.info('scheduleForm.saved', { mode: isEdit ? 'edit' : 'new', recurrence: input.recurrence });
      leave();
    } catch (err) {
      logger.warn('scheduleForm.save_failed', { code: err.code });
      if (err.code === 'SCHEDULE_RECURRENCE_CONFIRM_REQUIRED') setConfirm('save'); // 서버가 확인을 요구하면 WF-09를 연다
      else { const d = describeScheduleError(err); setErrors({ [d.field]: d.message }); }
    } finally {
      setBusy(false);
    }
  }

  async function remove(confirmRecurrence) {
    setBusy(true);
    setErrors({});
    try {
      await deleteSchedule(scheduleId, { confirmRecurrence });
      logger.info('scheduleForm.deleted', { recurring });
      leave();
    } catch (err) {
      logger.warn('scheduleForm.delete_failed', { code: err.code });
      if (err.code === 'SCHEDULE_RECURRENCE_CONFIRM_REQUIRED') setConfirm('delete');
      else { const d = describeScheduleError(err); setErrors({ form: d.message }); }
    } finally {
      setBusy(false);
    }
  }

  const onSubmit = (e) => {
    e.preventDefault();
    if (readOnly || busy) return;
    if (isEdit && recurring) setConfirm('save'); // 반복 일정의 저장은 WF-09 확인 뒤 (FR-18의 3번)
    else save(false);
  };

  const onDelete = () => {
    if (recurring) setConfirm('delete');
    else remove(false);
  };

  // 완료 체크는 즉시 서버에 반영한다(PUT은 완료 여부를 바꾸지 않는다). 상태는 서버 응답 그대로 (PR-12)
  async function toggleCompletion(checked) {
    setBusy(true);
    setErrors({});
    try {
      if (recurring) {
        const res = checked ? await completeOccurrence(schedule.id, occurrence) : await uncompleteOccurrence(schedule.id, occurrence);
        setOccCompleted(res.isCompleted);
      } else {
        setSchedule(checked ? await completeSchedule(schedule.id) : await uncompleteSchedule(schedule.id));
      }
      logger.info('scheduleForm.completion', { checked, recurring });
    } catch (err) {
      logger.warn('scheduleForm.completion_failed', { code: err.code });
      setErrors({ form: describeScheduleError(err).message });
    } finally {
      setBusy(false);
    }
  }

  const onConfirm = () => {
    const kind = confirm;
    setConfirm(null);
    if (kind === 'delete') remove(true);
    else save(true);
  };

  const title = isEdit ? (readOnly ? '일정 보기' : '일정 수정') : '일정 등록';
  const invalid = (field) => (errors[field] ? 'true' : undefined);
  const fieldError = (field) => errors[field] && <p className="sform__error" role="alert">{errors[field]}</p>;
  const categoryOptions = readOnly && schedule ? [schedule.category] : categories;

  return (
    <main className="sform">
      <form className="sform__card" onSubmit={onSubmit} noValidate>
        <header className="sform__head">
          <button type="button" className="btn sform__back" aria-label="이전 화면으로" onClick={leave}>&lt;</button>
          <h1 className="sform__title">{title}</h1>
        </header>

        {loading && <p className="boot">불러오는 중...</p>}
        {!loading && loadError && (
          <div className="sform__form-error" role="alert">
            {loadError} <button type="button" className="btn btn--small" onClick={leave}>돌아가기</button>
          </div>
        )}

        {!loading && !loadError && (
          <>
            {readOnly && (
              <p className="sform__notice">
                공유받은 일정이라 읽기 전용입니다. (소유자: {ownerLabel(schedule.owner, schedule.isOwn)}, {schedule.owner.email})
              </p>
            )}
            <fieldset className="sform__fields" disabled={readOnly || busy}>
              <div className="sform__row sform__row--single">
                <label className="sform__label" htmlFor="sf-title">제목</label>
                <input id="sf-title" className="field__input" type="text" maxLength={100} value={values.title} onChange={setField('title')} autoFocus={!isEdit} />
              </div>

              <div className="sform__row sform__row--pair">
                <label className="sform__label sform__label--a" htmlFor="sf-start-date">시작일자</label>
                <input id="sf-start-date" className="field__input sform__cell-a" type="date" value={values.startDate} onChange={setField('startDate')} />
                <label className="sform__label sform__label--b" htmlFor="sf-start-time">시작시간</label>
                <input id="sf-start-time" className="field__input sform__cell-b" type="time" value={values.startTime} onChange={setField('startTime')} aria-invalid={invalid('time')} />
              </div>
              <div className="sform__row sform__row--pair">
                <label className="sform__label sform__label--a" htmlFor="sf-end-date">종료일자</label>
                <input id="sf-end-date" className="field__input sform__cell-a" type="date" value={values.endDate} onChange={setField('endDate')} aria-invalid={invalid('end')} />
                <label className="sform__label sform__label--b" htmlFor="sf-end-time">종료시간</label>
                <input id="sf-end-time" className="field__input sform__cell-b" type="time" value={values.endTime} onChange={setField('endTime')} aria-invalid={invalid('time')} />
              </div>
              {fieldError('time')}
              {fieldError('end')}

              <div className="sform__row sform__row--single">
                <label className="sform__label" htmlFor="sf-category">카테고리</label>
                <select id="sf-category" className="field__input" value={values.categoryId} onChange={setField('categoryId')} aria-invalid={invalid('category')}>
                  {categoryOptions.map((c) => <option key={c.id} value={String(c.id)}>{c.name}</option>)}
                </select>
              </div>
              {fieldError('category')}

              <div className={`sform__row ${values.recurrence === 'none' ? 'sform__row--single' : 'sform__row--pair'}`}>
                <label className="sform__label sform__label--a" htmlFor="sf-recurrence">반복</label>
                <select id="sf-recurrence" className="field__input sform__cell-a" value={values.recurrence} onChange={setField('recurrence')} aria-invalid={invalid('recurrence')}>
                  {RECURRENCE_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                </select>
                {values.recurrence !== 'none' && (
                  <>
                    <label className="sform__label sform__label--b" htmlFor="sf-recurrence-end">반복 종료일</label>
                    <input id="sf-recurrence-end" className="field__input sform__cell-b" type="date" value={values.recurrenceEndDate} onChange={setField('recurrenceEndDate')} aria-invalid={invalid('recurrenceEnd')} />
                  </>
                )}
              </div>
              {fieldError('recurrence')}
              {fieldError('recurrenceEnd')}

              {isEdit && schedule && !recurring && (
                <div className="sform__row sform__row--single">
                  <span className="sform__label">완료</span>
                  <label className="sform__check">
                    <input type="checkbox" checked={schedule.isCompleted} onChange={(e) => toggleCompletion(e.target.checked)} />
                    <span>완료</span>
                  </label>
                </div>
              )}
              {isEdit && schedule && recurring && (
                <div className="sform__row sform__row--single">
                  <span className="sform__label">완료</span>
                  {occurrence ? (
                    <label className="sform__check">
                      <input type="checkbox" checked={occCompleted} onChange={(e) => toggleCompletion(e.target.checked)} />
                      <span>{occurrence} 회차 완료</span>
                    </label>
                  ) : (
                    <span className="sform__label">반복 일정은 캘린더에서 회차를 선택해 완료합니다.</span>
                  )}
                </div>
              )}
            </fieldset>
            {errors.form && <p className="sform__form-error" role="alert">{errors.form}</p>}

            <fieldset className="sform__actions" disabled={readOnly || busy}>
              <button type="submit" className="btn btn--primary">저장</button>
              <button type="button" className="btn" onClick={leave}>취소</button>
              <span className="sform__spacer" />
              {isEdit && <button type="button" className="btn btn--danger" onClick={onDelete}>삭제</button>}
            </fieldset>
          </>
        )}
      </form>

      <RecurrenceConfirmDialog kind={confirm ?? 'save'} open={confirm !== null} onConfirm={onConfirm} onCancel={() => setConfirm(null)} />
    </main>
  );
}
