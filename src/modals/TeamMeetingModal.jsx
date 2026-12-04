/* 모임 안내 고치기 창: 주로 모이는 시간(여러 개) · 장소 · 메모 */
import { useRef, useState } from 'react';
import { useAppState } from '../store';
import { useUI } from '../ui';
import * as actions from '../actions';
import useDragReorder from '../lib/useDragReorder';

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

  // 왼쪽 ≡ 손잡이를 위아래로 끌어서 순서 바꾸기
  const { listRef, dragKey, rowRef, handleProps } = useDragReorder(times, setTimes);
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
            <div key={t.k} ref={rowRef(t.k)} className={`meeting-time-row${dragKey === t.k ? ' dragging' : ''}`}>
              {times.length > 1 && (
                <span className="meeting-time-handle" role="button" aria-label={`시간 ${i + 1} 순서 바꾸기 (위아래로 끌기)`} {...handleProps(t.k)}>≡</span>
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
