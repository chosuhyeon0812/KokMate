/* 모임 안내 고치기 창: 주로 모이는 시간(여러 개) · 장소 · 메모 */
import { useLayoutEffect, useRef, useState } from 'react';
import { useAppState } from '../store';
import { useUI } from '../ui';
import * as actions from '../actions';

export default function TeamMeetingModal() {
  const state = useAppState();
  const { toast, warn, closeModal } = useUI();
  const m = state.teamMeeting || {};
  // 시간은 요일마다 다를 수 있어서 여러 줄. 요일 · 시작 · 끝을 스크롤로 고른다.
  // 줄마다 key(k)를 붙여서, 순서를 바꿔도 화면이 줄을 헷갈리지 않게 한다. 저장할 땐 뺀다.
  const nextKey = useRef(0);
  const withKey = t => ({ ...t, k: nextKey.current++ });
  const [times, setTimes] = useState(() => actions.meetingTimes(m).map(withKey));
  const setTimeAt = (i, key, v) => setTimes(ts => ts.map((t, j) => (j === i ? { ...t, [key]: v } : t)));
  const removeTime = i => setTimes(ts => ts.filter((_, j) => j !== i));
  // 새 줄은 바로 위 줄 시각을 따라간다 (요일만 바꾸면 되게)
  const addTime = () => setTimes(ts => [...ts, withKey(ts.length ? { day: ts[ts.length - 1].day, start: ts[ts.length - 1].start, end: ts[ts.length - 1].end } : { day: '수', start: '19:00', end: '22:00' })]);

  // 왼쪽 ≡ 손잡이를 위아래로 끌어서 순서를 바꾼다.
  // 잡은 줄은 손가락을 그대로 따라오고, 다른 줄 가운데를 넘으면 자리를 바꾸면서 나머지 줄이 부드럽게 비켜난다.
  // 위치는 모두 시간 칸(.meeting-times) 기준 offsetTop으로 잰다. (움직이는 중인 transform에 안 흔들리게)
  const listRef = useRef(null);
  const rowEls = useRef(new Map()); // k → 줄
  const lastTops = useRef(new Map()); // 바로 전 화면에서 줄마다 위치
  const drag = useRef(null); // { k, grab: 줄 안에서 잡은 높이, y: 손가락 높이 }
  const [dragKey, setDragKey] = useState(null);
  const pointerY = e => e.clientY - listRef.current.getBoundingClientRect().top;
  const followFinger = () => {
    const d = drag.current;
    const el = d && rowEls.current.get(d.k);
    if (el) el.style.transform = `translateY(${d.y - d.grab - el.offsetTop}px)`;
  };
  // 순서가 바뀌면: 비켜난 줄은 전 자리에서 새 자리로 미끄러지고, 잡은 줄은 손가락 밑에 그대로 둔다.
  useLayoutEffect(() => {
    rowEls.current.forEach((el, k) => {
      const before = lastTops.current.get(k);
      const dy = before === undefined ? 0 : before - el.offsetTop;
      if (dy && (!drag.current || drag.current.k !== k)) {
        el.animate([{ transform: `translateY(${dy}px)` }, { transform: 'translateY(0)' }], { duration: 200, easing: 'cubic-bezier(.2,.8,.2,1)' });
      }
      lastTops.current.set(k, el.offsetTop);
    });
    followFinger();
  }, [times]);
  const startDrag = (e, k) => {
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    const y = pointerY(e);
    drag.current = { k, grab: y - rowEls.current.get(k).offsetTop, y };
    setDragKey(k);
  };
  const moveDrag = e => {
    const d = drag.current;
    if (!d) return;
    d.y = pointerY(e);
    followFinger();
    setTimes(ts => {
      const from = ts.findIndex(t => t.k === d.k);
      let to = from;
      ts.forEach((t, i) => {
        const el = rowEls.current.get(t.k);
        if (!el || i === from) return;
        const mid = el.offsetTop + el.offsetHeight / 2;
        if (i < from && d.y < mid) to = Math.min(to, i);
        if (i > from && d.y > mid) to = Math.max(to, i);
      });
      if (to === from) return ts;
      const next = ts.slice();
      next.splice(to, 0, next.splice(from, 1)[0]);
      return next;
    });
  };
  // 손을 떼면 잡고 있던 줄이 제자리로 쏙 들어간다.
  const endDrag = () => {
    const d = drag.current;
    if (!d) return;
    const el = rowEls.current.get(d.k);
    if (el) {
      const from = el.style.transform;
      el.style.transform = '';
      if (from) el.animate([{ transform: from }, { transform: 'translateY(0)' }], { duration: 160, easing: 'ease-out' });
    }
    drag.current = null;
    setDragKey(null);
  };
  const [place, setPlace] = useState(m.place || '');
  const [note, setNote] = useState(m.note || '');

  const save = () => {
    if (times.some(t => t.end <= t.start)) { warn('끝나는 시간이 시작 시간보다 늦어야 해요.'); return; }
    actions.saveTeamMeeting({ times: times.map(({ day, start, end }) => ({ day, start, end })), place: place.trim(), note: note.trim() });
    toast('모임 안내를 저장했어요.');
    closeModal();
  };

  return (
    <>
      <h3 className="strong-title">모임 안내</h3>
      <div className="form-grid">
        <div className="meeting-times" ref={listRef}>
          <span className="meeting-times-label">시간</span>
          {times.map((t, i) => (
            <div key={t.k} ref={el => { if (el) rowEls.current.set(t.k, el); else { rowEls.current.delete(t.k); lastTops.current.delete(t.k); } }} className={`meeting-time-row${dragKey === t.k ? ' dragging' : ''}`}>
              {times.length > 1 && (
                <span className="meeting-time-handle" role="button" aria-label={`시간 ${i + 1} 순서 바꾸기 (위아래로 끌기)`}
                  onPointerDown={e => startDrag(e, t.k)} onPointerMove={moveDrag} onPointerUp={endDrag} onPointerCancel={endDrag}>≡</span>
              )}
              <select value={t.day} onChange={e => setTimeAt(i, 'day', e.target.value)} aria-label={`시간 ${i + 1} 요일`}>
                {actions.MEETING_DAYS.map(d => <option key={d} value={d}>{d}</option>)}
              </select>
              <select value={t.start} onChange={e => setTimeAt(i, 'start', e.target.value)} aria-label={`시간 ${i + 1} 시작`}>
                {actions.MEETING_CLOCKS.slice(0, -1).map(c => <option key={c} value={c}>{c}</option>)}
              </select>
              <span className="meeting-time-dash">~</span>
              <select value={t.end} onChange={e => setTimeAt(i, 'end', e.target.value)} aria-label={`시간 ${i + 1} 끝`}>
                {actions.MEETING_CLOCKS.slice(1).map(c => <option key={c} value={c}>{c}</option>)}
              </select>
              <button type="button" className="meeting-time-del" aria-label={`시간 ${i + 1} 지우기`} onClick={() => removeTime(i)}>✕</button>
            </div>
          ))}
          {times.length < 7 && <button type="button" className="meeting-time-add" onClick={addTime}>+ 시간 추가</button>}
        </div>
        <label>장소
          <input type="text" value={place} onChange={e => setPlace(e.target.value)} maxLength={40} placeholder="예: 신도림 체육센터 3층" />
        </label>
        <label>메모
          <textarea rows={3} value={note} onChange={e => setNote(e.target.value)} maxLength={200} placeholder="예: 월 회비 3만 원, 게스트 1회 5천 원, 실내화 꼭" />
        </label>
      </div>
      <div className="modal-actions">
        <button className="btn btn-ghost" onClick={closeModal}>취소</button>
        <button className="btn btn-primary" onClick={save}>저장</button>
      </div>
    </>
  );
}
