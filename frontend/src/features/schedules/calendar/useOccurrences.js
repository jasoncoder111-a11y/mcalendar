// 기간 안의 회차 조회 (FE-09). 필터·기간이 바뀌면 다시 묻고 마지막 요청의 결과만 반영한다. 회차 전개와 상태는 서버 응답 그대로 (PR-12)
import { useCallback, useEffect, useRef, useState } from 'react';
import { listOccurrences } from '../../../api/schedules.js';
import { logger } from '../../../utils/logger.js';
import { describeScheduleError } from '../form/scheduleForm.js';

export default function useOccurrences({ ready, from, to, ownerIds, categoryIds }) {
  const [state, setState] = useState({ status: 'loading', items: [], error: null });
  const seq = useRef(0);

  // silent: 이동 저장 뒤처럼 화면을 비우지 않고 조용히 다시 불러온다. 최신 요청이면 true
  const load = useCallback(async (silent = false) => {
    const id = ++seq.current;
    if (!silent) setState((s) => ({ ...s, status: 'loading', error: null }));
    try {
      const items = await listOccurrences({ from, to, ownerIds, categoryIds });
      if (id !== seq.current) return false;
      logger.info('calendar.loaded', { from, to, count: items.length });
      setState({ status: 'done', items, error: null });
      return true;
    } catch (err) {
      if (id !== seq.current) return false;
      logger.warn('calendar.load_failed', { code: err.code });
      if (!silent) setState({ status: 'error', items: [], error: describeScheduleError(err).message });
      return false;
    }
  }, [from, to, ownerIds, categoryIds]);

  useEffect(() => {
    if (!ready) return undefined;
    load(false);
    return () => { seq.current += 1; }; // 이전 요청의 응답은 버린다
  }, [ready, load]);

  return { ...state, reload: load };
}
