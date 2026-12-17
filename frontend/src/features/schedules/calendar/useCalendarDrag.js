// 캘린더 드래그 앤드 드롭 (FE-11). HTML5 Drag and Drop을 쓴다(마우스 환경, 라이브러리 없음).
// 터치 환경(pointer: coarse)은 enabled=false로 꺼서 WF-04 수정으로 같은 변경을 하게 한다. 공유받은 일정(isOwn=false)은 끌 수 없다
//
// 사용: const drag = useCalendarDrag({ enabled, onMove(occ, { toDate, toTime? }) })
//   칩/블록: <div {...drag.itemProps(occ, grabDate, { timed })} />
//   월뷰 칸·종일 칸: <div {...drag.cellProps(date, { accept })} />    (날짜만)
//   시간 격자 열 묶음: <div {...drag.gridProps(days)} />              (날짜+시간)
import { useCallback, useRef, useState } from 'react';
import { HOUR_HEIGHT, dayFromX, occurrenceKey, resolveDrop } from '../../../utils/calendarLayout.js';

export default function useCalendarDrag({ enabled, onMove }) {
  const dragRef = useRef(null);
  const [draggingKey, setDraggingKey] = useState(null);
  const [overDate, setOverDate] = useState(null);

  const end = useCallback(() => {
    dragRef.current = null;
    setDraggingKey(null);
    setOverDate(null);
  }, []);

  // grabDate: 잡은 칸의 날짜(여러 날 일정에서 어느 날을 잡았는지). timed: 시간 블록을 잡았는지(시간까지 바꾼다)
  const itemProps = (occ, grabDate, { timed = false } = {}) => {
    if (!enabled || !occ.isOwn) return { draggable: false };
    const key = occurrenceKey(occ);
    return {
      draggable: true,
      onDragStart: (e) => {
        dragRef.current = { occ, grabDate, timed, grabOffsetY: e.clientY - e.currentTarget.getBoundingClientRect().top };
        e.dataTransfer.effectAllowed = 'move';
        e.dataTransfer.setData('text/plain', key); // Firefox는 데이터가 있어야 드래그가 시작된다
        setTimeout(() => { if (dragRef.current) setDraggingKey(key); }, 0); // 드래그 이미지가 만들어진 뒤에 흐리게 한다
      },
      onDragEnd: end,
    };
  };

  const leaveProps = {
    onDragLeave: (e) => { if (!e.currentTarget.contains(e.relatedTarget)) setOverDate(null); },
  };

  const cellProps = (date, { accept } = {}) => {
    const allowed = () => dragRef.current && (!accept || accept(dragRef.current));
    return {
      onDragOver: (e) => {
        if (!allowed()) return;
        e.preventDefault();
        e.dataTransfer.dropEffect = 'move';
        setOverDate(date);
      },
      onDrop: (e) => {
        if (!allowed()) return;
        e.preventDefault();
        const d = dragRef.current;
        const move = resolveDrop({ occ: d.occ, grabDate: d.grabDate, dropDate: date });
        end();
        onMove(d.occ, move);
      },
    };
  };

  const gridProps = (days, hourHeight = HOUR_HEIGHT) => {
    const dateAt = (e) => {
      const rect = e.currentTarget.getBoundingClientRect();
      return { rect, date: days[dayFromX(e.clientX, rect.left, rect.width, days.length)] };
    };
    return {
      ...leaveProps,
      onDragOver: (e) => {
        if (!dragRef.current) return;
        e.preventDefault();
        e.dataTransfer.dropEffect = 'move';
        setOverDate(dateAt(e).date);
      },
      onDrop: (e) => {
        const d = dragRef.current;
        if (!d) return;
        e.preventDefault();
        const { rect, date } = dateAt(e);
        const move = resolveDrop({
          occ: d.occ, grabDate: d.grabDate, dropDate: date, timed: d.timed, clientY: e.clientY, gridTop: rect.top, grabOffsetY: d.grabOffsetY, hourHeight,
        });
        end();
        onMove(d.occ, move);
      },
    };
  };

  return { enabled, draggingKey, overDate, itemProps, cellProps, gridProps, leaveProps };
}
