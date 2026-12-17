// 필터 상태 훅 (FE-07, WF 3.2). 목록(FE-08)과 캘린더(FE-09~)가 같이 쓴다. 화면마다 따로 시작한다(G-10 (제안))
//
// 사용:
//   const filter = useScheduleFilter();            // 캘린더: 상태·기간은 쓰지 않는다
//   const { ready, params } = filter;               // params: { ownerIds, categoryIds, statuses, from, to } (useMemo, 값이 같으면 같은 객체)
//   <FilterButton filter={filter} />  <OwnerCategoryFilter filter={filter} showStatusPeriod />
//   listSchedules({ ...filter.params, sort })   /   listOccurrences({ from, to, ...filter.idsQuery })
import { useCallback, useEffect, useMemo, useState } from 'react';
import { listVisibleCategories } from '../../../api/visibleCategories.js';
import { logger } from '../../../utils/logger.js';
import {
  buildIdsQuery, periodProblem, periodQuery, selectAll, statusesQuery, toggleCategory, toggleOwner,
} from './filterTree.js';

export default function useScheduleFilter() {
  const [owners, setOwners] = useState([]);
  const [selected, setSelected] = useState(() => new Set());
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [statuses, setStatuses] = useState([]);
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [sheetOpen, setSheetOpen] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    listVisibleCategories()
      .then((data) => {
        if (!alive) return;
        setOwners(data);
        setSelected(selectAll(data)); // 처음에는 모두 선택
        setError(null);
        logger.info('filter.loaded', { owners: data.length });
      })
      .catch((err) => {
        if (!alive) return;
        logger.warn('filter.load_failed', { code: err.code });
        setError(err);
      })
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [reloadKey]);

  const idsQuery = useMemo(() => buildIdsQuery(owners, selected), [owners, selected]);
  const { ownerIds, categoryIds } = idsQuery;

  const period = useMemo(() => periodQuery(from, to), [from, to]);
  const statusList = useMemo(() => statusesQuery(statuses), [statuses]);

  // 서버 쿼리용 값. 불러오는 중에는 ready=false이므로 호출하는 쪽이 기다린다
  const params = useMemo(
    () => ({ ownerIds, categoryIds, statuses: statusList, from: period.from, to: period.to }),
    [ownerIds, categoryIds, statusList, period.from, period.to], // idsQuery는 선택이 바뀔 때만 새로 만들어진다
  );

  return {
    owners,
    selected,
    loading,
    error,
    ready: !loading, // 오류여도 true: 목록은 조회 범위 전체(필터 없음)로 보여 주고 패널에 오류를 표시한다
    reload: useCallback(() => setReloadKey((k) => k + 1), []),
    idsQuery,
    params,
    toggleOwner: useCallback((ownerId) => setSelected((s) => toggleOwner(owners, s, ownerId)), [owners]),
    toggleCategory: useCallback((categoryId) => setSelected((s) => toggleCategory(s, categoryId)), []),
    statuses,
    toggleStatus: useCallback((status) => setStatuses((list) => (list.includes(status) ? list.filter((s) => s !== status) : [...list, status])), []),
    from,
    to,
    setFrom,
    setTo,
    periodProblem: periodProblem(from, to),
    sheetOpen,
    openSheet: useCallback(() => setSheetOpen(true), []),
    closeSheet: useCallback(() => setSheetOpen(false), []),
  };
}
