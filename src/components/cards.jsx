import { useState } from 'react';
import { useAppState, getState } from '../store';
import { useUI } from '../ui';
import * as actions from '../actions';
import { isGuest } from '../lib/utils';

// 진행 중 코트의 경과 시간: '0분', '12분', 1시간부터는 분을 빼고 '1시간', '2시간'. (제목 줄이 좁아서)
function elapsedLabel(startTs) {
  const mins = Math.max(0, Math.floor((Date.now() - startTs) / 60000));
  return mins < 60 ? `${mins}분` : `${Math.floor(mins / 60)}시간`;
}
import { playerName, playerById, playingPlayerIds, activeGameOnCourt, waitingDuration, freeCourts, waitLabel, LONG_REST_MS, teamSize } from '../lib/selectors';
import { useEndGame } from '../modals/EndGameModal';
import PlayerPicker from '../modals/PlayerPicker';

// 경기를 시작할 때 콕을 아직 안 낸 사람이 있으면 한 번 묻는다. (모임장·운영진도 경기에 들어가니 빠뜨리기 쉬워서)
// 받았어요 → 콕 제출로 체크하고 시작, 그냥 시작 → 체크 없이 시작(다음 경기에 또 물음), 바깥을 눌러 닫으면 시작하지 않는다.
// 시작해도 되면 true.
export function useShuttleCheck() {
  const { ask } = useUI();
  return async ids => {
    const state = getState();
    const unpaid = ids.filter(Boolean).map(id => playerById(state, id)).filter(p => p && !p.shuttleDone);
    if (!unpaid.length) return true;
    const answer = await ask(`${unpaid.map(p => p.name).join(', ')} 님이 아직 콕을 안 냈어요.`, { title: '🏸 콕 받으셨나요?', ok: '받았어요', cancel: '그냥 시작', dismiss: null });
    if (answer === null) return false;
    if (answer) actions.markShuttlesDone(unpaid.map(p => p.id));
    return true;
  };
}

// 사람 카드 이름이 칸보다 길면 글자를 줄여 한 줄에 맞추려고, 이름 줄의 대략적인 길이(글자 수)를 CSS에 넘긴다. (이름 + ' / C' + 게스트 G)
export function nameFit(player) {
  return { '--name-len': player.name.length + 2 + (isGuest(player) ? 1.4 : 0) };
}

// 남자는 파랑, 여자는 분홍 박스로 이름을 보여준다. (성별 글자 대신 색으로 구분)
// meta를 켜면 왼쪽 위 모서리에 경기 수, 이름 밑에 쉰 시간(경기 중이면 '경기 중')을 보여준다.
// live는 진행 중인 코트처럼 다 같이 경기 중인 게 당연한 곳이라 '경기 중'을 생략한다.
export function NameChips({ ids, label, meta = false, live = false }) {
  const state = useAppState();
  const playing = playingPlayerIds(state);
  return ids.map(id => {
    const p = playerById(state, id);
    const isPlaying = playing.has(id);
    const long = !isPlaying && p && p.restSince && Date.now() - p.restSince >= LONG_REST_MS;
    return (
      <span key={id} className={`name-chip ${p?.gender === 'M' ? 'male' : 'female'}${meta && p ? ' with-meta' : ''}`} style={p && nameFit(p)}>
        {meta && p && <span className="chip-games">{p.totalGames}경기</span>}
        <span className="chip-name">{label(id)}{p && <span className="chip-level"> / {p.level}</span>}{p && <GuestTag player={p} />}</span>
        {meta && p && !live && (isPlaying
          ? <span className="chip-meta chip-playing">경기 중</span>
          : <span className={`chip-meta${long ? ' chip-long' : ''}`}>{waitLabel(p)}</span>)}
      </span>
    );
  });
}

// 모임 밖 사람(레슨자 등)을 끼워 친 경기는 앱에 없는 자리를 노란 '외부' 칸으로 채워 칸 수(복식 4, 단식 2)를 맞춘다.
export function OutsiderChips({ count, size = 4, meta = false }) {
  return Array.from({ length: Math.max(0, size - count) }, (_, i) => (
    <span key={`outsider-${i}`} className={`name-chip outsider${meta ? ' with-meta' : ''}`}>
      <span className="chip-name">외부</span>
    </span>
  ));
}

// 순위표(통계·지난 모임) 공통: 1~3등은 메달, 나머지는 숫자
export function RankLabel({ rank }) {
  return ['🥇', '🥈', '🥉'][rank - 1] || rank;
}

// 순위표 이름 칸: 남녀 점 + 큰 이름 + 작은 급수. (성별·급수가 없는 예전 기록은 회색 점, 급수 생략)
export function RankName({ person }) {
  const dot = person.gender === 'M' ? 'male' : person.gender === 'F' ? 'female' : '';
  return (
    <>
      <span className={`gender-dot ${dot}`} /><span className="rank-name">{person.name}</span>
      {person.level && <> <span className="name-level">{person.level}</span></>}
    </>
  );
}

// 팀은 코트에서 가위바위보로 정하니까 VS 없이 4명을 한 묶음으로 보여준다.
export function TeamLine({ teamA, teamB, size = 4, label, style, live, meta = true }) {
  const ids = teamA.concat(teamB);
  return (
    <div className="team-line four" style={style}>
      <NameChips ids={ids} label={label} meta={meta} live={live} />
      <OutsiderChips count={ids.length} size={size} meta={meta} />
    </div>
  );
}

// 진행 중 코트의 '경기 관리' 창: 한 게임 더 / 선수 바꾸기 / 코트 바꾸기 / 취소 (종료는 카드 오른쪽 위 버튼)
function LiveGameMenu({ gameId }) {
  const state = useAppState();
  const { openModal, closeModal, toast, warn, ask } = useUI();
  const checkShuttles = useShuttleCheck();
  const [movingCourt, setMovingCourt] = useState(false);
  const g = state.games.find(x => x.id === gameId && x.status === 'progress');
  if (!g) return null;

  const cancel = async () => {
    if (!(await ask('기록에 남지 않고 경기 수도 올라가지 않아요.', { title: `${g.court}번 코트 경기를 취소할까요?`, ok: '경기 취소', danger: true }))) return;
    closeModal();
    actions.deleteGame(g.id);
    toast(`${g.court}번 코트 경기를 취소했어요.`);
  };

  // 지금 경기는 기록(경기 수 +1)하고 같은 코트·같은 멤버로 새 경기를 0분부터. 새 경기가 그대로일 때만 되돌릴 수 있다.
  const replay = async () => {
    const court = g.court;
    if (!(await checkShuttles(g.teamA.concat(g.teamB)))) return;
    closeModal();
    const newId = actions.replayGame(g.id);
    toast(`${court}번 코트에서 같은 멤버로 한 게임 더 시작했어요.`, { action: { label: '되돌리기', onClick: () => {
      const now = getState();
      const ng = now.games.find(x => x.id === newId);
      if (!ng || ng.status !== 'progress') { warn('새 경기가 이미 끝나거나 바뀌어서 되돌릴 수 없어요.'); return; }
      actions.undoReplayGame(g.id, newId);
      toast(`${court}번 코트를 원래 경기로 되돌렸어요.`);
    } } });
  };

  const move = court => {
    const from = g.court;
    closeModal();
    actions.moveGame(g.id, court);
    toast(`${from}번 코트 경기를 ${court}번 코트로 옮겼어요.`);
  };

  if (movingCourt) {
    const free = freeCourts(state);
    return (
      <>
        <h3>{g.court}번 코트 경기 · 코트 바꾸기</h3>
        {free.length === 0 ? <EmptyHint>옮길 수 있는 빈 코트가 없어요.</EmptyHint> : (
          <div className="court-pick">
            <span className="court-pick-label">옮길 코트</span>
            {free.map(c => <button key={c} className="btn btn-primary" onClick={() => move(c)}>{c}번</button>)}
          </div>
        )}
        <div className="modal-actions"><button className="btn btn-ghost" onClick={() => setMovingCourt(false)}>뒤로</button></div>
      </>
    );
  }

  return (
    <>
      <h3>{g.court}번 코트 경기</h3>
      <div className="game-menu">
        <button className="btn btn-accent" onClick={replay}>같은 멤버로 한 게임 더</button>
        <button className="btn btn-outline" onClick={() => openModal(<PlayerPicker mode="editGame" gameId={g.id} />, { wide: true })}>선수 바꾸기</button>
        <button className="btn btn-outline" onClick={() => setMovingCourt(true)}>코트 바꾸기</button>
        <button className="btn btn-danger-outline" onClick={cancel}>경기 취소</button>
      </div>
      <div className="modal-actions"><button className="btn btn-ghost" onClick={closeModal}>닫기</button></div>
    </>
  );
}

export function LiveCourtCard({ game: g }) {
  const state = useAppState();
  const { openModal } = useUI();
  const endGame = useEndGame();

  return (
    <div className="court-card playing">
      <div className="court-title">
        {/* 가끔 쓰는 '경기 관리'는 작은 ⋯로. '종료'와 잘못 누르지 않게 코트 번호 옆에 둔다. */}
        <span className="court-title-left">{g.court}번 코트
          <button type="button" className="court-more" aria-label={`${g.court}번 코트 경기 관리`} title="경기 관리" onClick={() => openModal(<LiveGameMenu gameId={g.id} />)}>
            <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true"><circle cx="5" cy="12" r="2.2" /><circle cx="12" cy="12" r="2.2" /><circle cx="19" cy="12" r="2.2" /></svg>
          </button>
        </span>
        {/* 제일 자주 하는 경기 종료는 오른쪽 위 작은 버튼으로 바로 (되돌리기 가능). '경기 관리' 창 안에도 그대로 있다. */}
        <span className="court-title-right">
          <span className="status-dot live elapsed"><span className="dot"></span>{elapsedLabel(g.startTime)}</span>
          <button type="button" className="court-end" aria-label={`${g.court}번 코트 경기 종료`} onClick={() => endGame(g)}>종료</button>
        </span>
      </div>
      <TeamLine teamA={g.teamA} teamB={g.teamB} size={teamSize(g)} label={id => playerName(state, id)} live />
    </div>
  );
}

export function WaitingCard({ match: w, no }) {
  const state = useAppState();
  const { toast, warn, openModal } = useUI();
  const checkShuttles = useShuttleCheck();
  const playing = playingPlayerIds(state);
  const hasPlaying = w.teamA.concat(w.teamB).some(id => playing.has(id));

  const free = freeCourts(state);

  // 빈 코트마다 버튼을 하나씩 보여주고, 누른 코트에서 바로 시작한다.
  const start = async court => {
    const stillPlaying = w.teamA.concat(w.teamB).filter(pid => playing.has(pid));
    if (stillPlaying.length) { warn(`아직 경기 중인 선수가 있어 시작할 수 없어요: ${stillPlaying.map(id => playerName(state, id)).join(', ')}`); return; }
    if (activeGameOnCourt(state, court)) { warn(`${court}번 코트에서 이미 다른 경기가 진행 중이에요.`); return; }
    if (!(await checkShuttles(w.teamA.concat(w.teamB)))) return;
    actions.startWaitingMatch(w.id, court);
    toast(`대기 ${no}번 경기를 ${court}번 코트에서 시작했어요.`);
  };

  return (
    <div className="court-card">
      {/* 진행 중 코트처럼: 오른쪽 위 ✕로 빼고, 아래는 큰 시작 버튼 + 작은 수정 */}
      <div className="court-title"><span><span className="wait-no">대기 {no}</span></span><button type="button" className="court-remove" aria-label={`대기 ${no}번 삭제`} title="대기 코트 빼기" onClick={() => actions.deleteWaitingMatch(w.id)}>✕</button></div>
      <TeamLine teamA={w.teamA} teamB={w.teamB} size={teamSize(w)} label={id => playerName(state, id)} />
      {hasPlaying && <div className="muted center" style={{ fontSize: '.72rem', marginTop: 2 }}>"경기 중" 선수가 있어요. 그 경기가 끝난 뒤 넣어 주세요.</div>}
      {/* 빈 코트가 여러 개면 번호 버튼만 한 줄로 모아서, 코트가 많아도 카드가 길어지지 않게 한다. */}
      {free.length > 1 && (
        <div className="court-pick">
          <span className="court-pick-label">시작할 코트</span>
          {free.map(c => <button key={c} className="btn btn-primary btn-sm" disabled={hasPlaying} onClick={() => start(c)}>{c}번</button>)}
        </div>
      )}
      <div className="card-actions wait-actions">
        {free.length === 0 && <button className="btn btn-primary btn-sm wait-start" disabled>빈 코트 없음</button>}
        {free.length === 1 && <button className="btn btn-primary btn-sm wait-start" disabled={hasPlaying} onClick={() => start(free[0])}>{free[0]}번 코트에서 시작</button>}
        <button type="button" className="soft-pill" onClick={() => openModal(<PlayerPicker mode="editWaiting" waitingId={w.id} />, { wide: true })}>수정</button>
      </div>
    </div>
  );
}

// showTime=false: 쉰 시간을 옆 칸에 따로 보여줄 때는 상태만
export function StatusBadge({ player: p, showTime = true }) {
  const state = useAppState();
  if (!p.active) return <span className="badge badge-rest">당일 제외</span>;
  const dur = showTime ? waitingDuration(p) : '';
  if (p.resting) return <span className="badge badge-rest">휴식{dur ? ' · ' + dur : ''}</span>;
  if (playingPlayerIds(state).has(p.id)) return <span className="badge badge-playing">경기 중</span>;
  return <span className="badge badge-active">대기{dur ? ' · ' + dur : ''}</span>;
}

// 이름 옆에 붙는 작은 동그라미 'G' = 게스트 (모임 종료하면 명단에서 빠지는 사람)
// 코트 카드처럼 좁은 칸에서도 줄이 안 넘치게 글자 대신 한 글자로 보여준다.
export function GuestTag({ player }) {
  return isGuest(player) ? <span className="guest-tag" title="게스트" aria-label="게스트">G</span> : null;
}

// 순위표 '공유' 버튼: 위로 나가는 화살표 + 공유 (오늘 순위 · 지난 모임 · 누적 공통)
export function ShareButton({ onClick }) {
  return (
    <button type="button" className="share-pill" onClick={onClick}>
      <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M12 15V4M7.5 8.5 12 4l4.5 4.5" /><path d="M5 13v5a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-5" />
      </svg>
      공유
    </button>
  );
}

// 제목 옆 작은 ⓘ: 마우스를 올리거나(PC) 누르면(폰) 짧은 안내가 말풍선으로 뜬다. 다른 데를 누르면 닫힌다.
// align="right"면 말풍선을 오른쪽 끝에 맞춘다. (표 맨 오른쪽 칸처럼 오른쪽에 자리가 없을 때)
export function InfoTip({ children, align }) {
  const [open, setOpen] = useState(false);
  return (
    <span className={`info-tip${align === 'right' ? ' right' : ''}${open ? ' open' : ''}`}>
      <button type="button" className="info-tip-btn" aria-label="안내" aria-expanded={open}
        onClick={() => setOpen(o => !o)} onBlur={() => setOpen(false)}>
        {/* 글자 i 대신 선 그림: 동그라미 안에 점 하나와 짧은 막대 */}
        <svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true">
          <circle cx="10" cy="10" r="8.25" fill="none" stroke="currentColor" strokeWidth="1.6" />
          <circle cx="10" cy="6.4" r="1.15" fill="currentColor" />
          <path d="M10 9.2v5.2" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" />
        </svg>
      </button>
      <span className="info-tip-bubble" role="tooltip">{children}</span>
    </span>
  );
}

export function EmptyHint({ children, style }) {
  return <div className="empty-hint" style={style}>{children}</div>;
}
