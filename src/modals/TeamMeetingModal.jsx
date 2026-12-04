/* 모임 안내 고치기 창: 주로 모이는 시간(여러 개) · 장소 · 메모 */
import { useState } from 'react';
import { useAppState } from '../store';
import { useUI } from '../ui';
import * as actions from '../actions';

export default function TeamMeetingModal() {
  const state = useAppState();
  const { toast, warn, closeModal } = useUI();
  const m = state.teamMeeting || {};
  // 시간은 요일마다 다를 수 있어서 여러 줄. 요일 · 시작 · 끝을 스크롤로 고른다.
  const [times, setTimes] = useState(() => actions.meetingTimes(m));
  const setTimeAt = (i, key, v) => setTimes(ts => ts.map((t, j) => (j === i ? { ...t, [key]: v } : t)));
  const removeTime = i => setTimes(ts => ts.filter((_, j) => j !== i));
  // 새 줄은 바로 위 줄 시각을 따라간다 (요일만 바꾸면 되게)
  const addTime = () => setTimes(ts => [...ts, ts.length ? { ...ts[ts.length - 1] } : { day: '수', start: '19:00', end: '22:00' }]);
  const [place, setPlace] = useState(m.place || '');
  const [note, setNote] = useState(m.note || '');

  const save = () => {
    if (times.some(t => t.end <= t.start)) { warn('끝나는 시간이 시작 시간보다 늦어야 해요.'); return; }
    actions.saveTeamMeeting({ times, place: place.trim(), note: note.trim() });
    toast('모임 안내를 저장했어요.');
    closeModal();
  };

  return (
    <>
      <h3>모임 안내</h3>
      <div className="form-grid">
        <div className="meeting-times">
          <span className="meeting-times-label">시간</span>
          {times.map((t, i) => (
            <div key={i} className="meeting-time-row">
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
          {times.length < 7 && <button type="button" className="btn btn-outline btn-sm" onClick={addTime}>+ 시간 추가</button>}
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
