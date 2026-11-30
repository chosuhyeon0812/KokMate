import { useAppState } from '../store';
import { useUI } from '../ui';
import * as actions from '../actions';
import { isGuest } from '../lib/utils';
import { playingPlayerIds, waitingPlayerIds } from '../lib/selectors';
import { EmptyHint } from '../components/cards';
import AttendanceModal from '../modals/AttendanceModal';
import Courts from './Courts';

export default function Home() {
  const state = useAppState();
  const { toast, warn, openModal, ask } = useUI();

  const stale = actions.isSessionStale(state);
  const attending = state.players.filter(p => p.active);
  const openAttendance = () => openModal(<AttendanceModal />, { wide: true });
  const saveStale = () => { if (actions.endStaleSession()) toast(`${actions.staleSessionLabel(state)} 모임 기록을 저장했어요.`); };

  // 진행 중인 경기가 남아 있으면 모임을 종료할 수 없다. (친 경기인지 아닌지 앱이 알 수 없어서, 먼저 종료하거나 취소하게 한다)
  const liveCourts = state.games.filter(g => g.status === 'progress').map(g => g.court).sort((a, b) => a - b);
  const endSession = async () => {
    if (liveCourts.length) { warn(`${liveCourts.join(', ')}번 코트가 아직 경기 중이에요. 먼저 경기를 종료하거나 취소한 뒤 모임을 종료해 주세요.`); return; }
    if (actions.sessionDoneGames(state).length === 0) { warn('저장할 경기 기록이 없어요.'); return; }
    const guests = state.players.filter(isGuest).map(p => p.name);
    const rosterNote = guests.length ? `회원 명단은 그대로이고, 게스트 ${guests.length}명(${guests.join(', ')})만 명단에서 빠져요.` : '회원 명단은 그대로예요.';
    if (!(await ask(`오늘 기록이 "기록" 화면의 지난 모임 목록에 저장되고, 경기 기록, 경기 수, 콕 제출, 오늘 참석자, 추가한 코트가 초기화돼요. ${rosterNote}`, { title: '모임을 종료할까요?', ok: '모임 종료' }))) return;
    actions.endSession();
    toast('모임 기록을 저장했어요.');
  };

  return (
    <>
      <div className="card">
        <div className="section-row">
          <h2 className="mb0">오늘 모임</h2>
          <button type="button" className={`quiet-pill${liveCourts.length ? ' blocked' : ''}`} aria-disabled={liveCourts.length > 0} onClick={endSession}>모임 종료</button>
        </div>
        {stale && (
          <EmptyHint style={{ borderColor: 'var(--danger)', background: 'var(--danger-pale)', color: 'var(--danger)', marginBottom: 10 }}>
            {actions.staleSessionLabel(state)} 모임이 아직 종료되지 않았어요.{" "}
            <button className="btn btn-outline btn-sm" onClick={saveStale}>지난 모임 저장</button>
          </EmptyHint>
        )}
        {/* 참석자를 고르기 전엔 큰 버튼, 고른 뒤엔 오늘 몇 명 왔는지와 지금 어디에 있는지를 한 줄로. 누르면 참석자 바꾸기. */}
        {attending.length === 0 ? (
          <button type="button" className="attend-summary start" onClick={openAttendance}>
            <span className="attend-start-ico" aria-hidden="true">
              <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                <circle cx="9" cy="8" r="3.2" /><path d="M3.5 19c.6-3.2 2.8-5 5.5-5s4.9 1.8 5.5 5" /><path d="M17 8v6M14 11h6" />
              </svg>
            </span>
            <span className="attend-summary-main">참석자 선택</span>
            <span className="attend-summary-edit">›</span>
          </button>
        ) : (
          <button type="button" className="attend-summary" onClick={openAttendance}>
            <span className="attend-summary-main">참석 <strong>{attending.length}</strong>명</span>
            <span className="attend-summary-sub">경기 중 {playingPlayerIds(state).size} · 대기 코트 {waitingPlayerIds(state).size} · 휴식 {attending.filter(p => p.resting).length}</span>
            <span className="attend-summary-edit">바꾸기 ›</span>
          </button>
        )}
      </div>

      <Courts />
    </>
  );
}
