// WF 3.2 사용자·카테고리 선택 패널 (WF-02, WF-03 공통)
// 데스크톱은 왼쪽 패널, 모바일은 <FilterButton>으로 여는 하단 시트. 선택은 즉시 반영된다 (WF 5절)
import { useEffect, useRef } from 'react';
import BottomSheet from '../../../components/BottomSheet.jsx';
import { STATUS_LABELS, STATUS_ORDER, ownerLabel } from '../scheduleMeta.js';
import { ownerCheckState, PERIOD_MESSAGES } from './filterTree.js';
import './OwnerCategoryFilter.css';

// 일부 선택 [~]은 indeterminate 속성으로 표시한다 (속성은 JS로만 지정할 수 있다)
function TriCheckbox({ state, onChange, children, className = '' }) {
  const ref = useRef(null);
  useEffect(() => { if (ref.current) ref.current.indeterminate = state === 'some'; }, [state]);
  return (
    <label className={`ocf__check ${className}`}>
      <input ref={ref} type="checkbox" checked={state === 'all'} onChange={onChange} />
      <span>{children}</span>
      {state === 'some' && <span className="ocf__some" aria-hidden="true">[~]</span>}
    </label>
  );
}

function PanelBody({ filter, showStatusPeriod }) {
  const { owners, selected, loading, error } = filter;
  return (
    <div className="ocf__body">
      <h3 className="ocf__section">사용자/카테고리</h3>
      {loading && <p className="ocf__note">불러오는 중...</p>}
      {error && (
        <p className="ocf__note ocf__note--error" role="alert">
          선택 목록을 불러오지 못했습니다. <button type="button" className="ocf__link" onClick={filter.reload}>다시 시도</button>
        </p>
      )}
      <ul className="ocf__tree">
        {owners.map((entry) => (
          <li key={entry.owner.id}>
            <TriCheckbox state={ownerCheckState(entry, selected)} onChange={() => filter.toggleOwner(entry.owner.id)} className="ocf__owner">
              {ownerLabel(entry.owner, entry.isOwn)}
              {!entry.isOwn && <span className="ocf__email"> ({entry.owner.email})</span>}
            </TriCheckbox>
            <ul className="ocf__cats">
              {entry.categories.map((c) => (
                <li key={c.id}>
                  <TriCheckbox state={selected.has(c.id) ? 'all' : 'none'} onChange={() => filter.toggleCategory(c.id)}>{c.name}</TriCheckbox>
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ul>
      {showStatusPeriod && (
        <>
          <h3 className="ocf__section">상태</h3>
          <div className="ocf__statuses">
            {STATUS_ORDER.map((s) => (
              <label key={s} className="ocf__check">
                <input type="checkbox" checked={filter.statuses.includes(s)} onChange={() => filter.toggleStatus(s)} />
                <span>{STATUS_LABELS[s]}</span>
              </label>
            ))}
          </div>
          <h3 className="ocf__section">기간</h3>
          <div className="ocf__period">
            <input type="date" className="field__input" aria-label="기간 시작일" value={filter.from} onChange={(e) => filter.setFrom(e.target.value)} />
            <span aria-hidden="true">~</span>
            <input type="date" className="field__input" aria-label="기간 종료일" value={filter.to} onChange={(e) => filter.setTo(e.target.value)} />
          </div>
          {filter.periodProblem && <p className="ocf__note ocf__note--error" role="alert">{PERIOD_MESSAGES[filter.periodProblem]} 기간 조건은 적용되지 않습니다.</p>}
        </>
      )}
    </div>
  );
}

// 모바일에서만 보이는 [필터] 버튼. 화면 도구줄의 원하는 자리에 둔다
export function FilterButton({ filter }) {
  return <button type="button" className="btn ocf__open" onClick={filter.openSheet}>필터</button>;
}

// props: filter(useScheduleFilter의 반환값), showStatusPeriod(목록 전용 상태·기간 입력)
export default function OwnerCategoryFilter({ filter, showStatusPeriod = false }) {
  return (
    <>
      <aside className="ocf ocf--side" aria-label="사용자와 카테고리 선택"><PanelBody filter={filter} showStatusPeriod={showStatusPeriod} /></aside>
      <BottomSheet open={filter.sheetOpen} title="필터" onClose={filter.closeSheet}>
        <PanelBody filter={filter} showStatusPeriod={showStatusPeriod} />
      </BottomSheet>
    </>
  );
}
