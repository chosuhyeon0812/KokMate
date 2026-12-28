/* 상태를 바꾸는 동작들. 입력 검증과 안내 메시지(toast)는 화면 쪽에서 처리한다. */
import { update, getState } from './store';
import { uid, todayStr, isGuest } from './lib/utils';
import { playerById, deriveGameType, SINGLES } from './lib/selectors';
import { memberId } from './lib/cumulative';

// 고르는 창의 칸(복식 4칸, 단식 2칸)에서 빈 칸을 빼고 둘로 나눈다. 모임 밖 사람(레슨자 등)을 끼워 치면 그만큼 적게 들어온다.
function splitTeams(selection) {
  if (selection.length === 2) return [selection.slice(0, 1).filter(Boolean), selection.slice(1).filter(Boolean)];
  const ids = selection.filter(Boolean);
  return [ids.slice(0, 2), ids.slice(2, 4)];
}

function gameTypeOf(d, selection, teamA, teamB) {
  return selection.length === 2 ? SINGLES : deriveGameType(d, teamA, teamB);
}

function startGameIn(d, court, teamA, teamB, gameType) {
  d.games.push({
    id: uid('g'), round: d.games.length + 1, court, gameType: gameType || deriveGameType(d, teamA, teamB),
    teamA, teamB, scoreA: null, scoreB: null, winner: null,
    startTime: Date.now(), endTime: null, memo: '', date: todayStr(), status: 'progress',
  });
}

function clearSessionData(d) {
  d.players.forEach(p => { p.totalGames = 0; p.wins = 0; p.losses = 0; p.resting = false; p.shuttleDone = false; p.shuttleNote = ''; p.restSince = p.active ? Date.now() : null; });
  d.games = [];
  d.waitingMatches = [];
  d.formerNames = {}; // 지난 모임 기록에는 이름이 따로 저장되므로 더는 필요 없다
}

// 모임이 끝나면 다음 모임에서 참석자와 코트를 새로 고르도록 오늘 참석 표시와 추가한 코트를 모두 푼다.
// 게스트는 명단에서 지운다. (지난 모임 기록에는 이름이 따로 저장돼 있어서 남는다)
function clearForNextSession(d) {
  d.players = d.players.filter(p => !isGuest(p));
  dropPartnerRefs(d);
  d.players.forEach(p => { p.active = false; p.resting = false; p.restSince = null; });
  d.settings.courts = [];
}

/* ---------- 설정 ---------- */

export function addCourt(court) {
  update(d => { d.settings.courts = d.settings.courts.concat(court).sort((a, b) => a - b); });
}

// 출석 2회를 셀 수 있는 요일을 켜고 끈다. (0 = 일요일)
export function toggleTwiceDay(day) {
  update(d => {
    const days = d.settings.twiceDays || [];
    d.settings.twiceDays = days.includes(day) ? days.filter(x => x !== day) : days.concat(day).sort((a, b) => a - b);
  });
}

// 비어 있는 코트만 뺄 수 있다. (경기 중인 코트 카드에는 빼기 버튼이 없음)
export function removeCourt(court) {
  update(d => { d.settings.courts = d.settings.courts.filter(c => c !== court); });
}

/* ---------- 경기 ---------- */

export function startGame(court, selection) {
  update(d => {
    const [teamA, teamB] = splitTeams(selection);
    startGameIn(d, court, teamA, teamB, gameTypeOf(d, selection, teamA, teamB));
  });
}

// 끝난 경기 결과를 참가자 경기 수/승패에 반영(sign=1)하거나 취소(sign=-1)한다.
function applyResult(d, g, sign) {
  const bump = (ids, key) => ids.forEach(id => { const p = playerById(d, id); if (p) p[key] = Math.max(0, p[key] + sign); });
  bump(g.teamA.concat(g.teamB), 'totalGames');
  if (g.winner) {
    bump(g.winner === 'A' ? g.teamA : g.teamB, 'wins');
    bump(g.winner === 'A' ? g.teamB : g.teamA, 'losses');
  }
}

export function endGame(gameId, { scoreA, scoreB, winner, memo }) {
  update(d => {
    const g = d.games.find(x => x.id === gameId);
    Object.assign(g, { scoreA, scoreB, winner, memo, endTime: Date.now(), status: 'done' });
    applyResult(d, g, 1);
    g.teamA.concat(g.teamB).forEach(id => { const p = playerById(d, id); if (p) p.restSince = g.endTime; });
  });
}

// 경기 종료 되돌리기: 결과를 취소하고 다시 진행 중 상태로
export function undoEndGame(gameId) {
  update(d => {
    const g = d.games.find(x => x.id === gameId);
    applyResult(d, g, -1);
    Object.assign(g, { scoreA: null, scoreB: null, winner: null, memo: '', endTime: null, status: 'progress' });
  });
}

// 같은 멤버로 한 게임 더: 지금 경기는 끝난 걸로 기록하고(경기 수 +1), 같은 코트에서 같은 팀으로 새 경기를 0분부터 시작한다.
// 되돌리기용으로 새 경기 id를 돌려준다.
export function replayGame(gameId) {
  let newId = null;
  update(d => {
    const g = d.games.find(x => x.id === gameId);
    Object.assign(g, { scoreA: null, scoreB: null, winner: null, endTime: Date.now(), status: 'done' });
    applyResult(d, g, 1);
    startGameIn(d, g.court, g.teamA.slice(), g.teamB.slice(), g.gameType);
    newId = d.games[d.games.length - 1].id;
  });
  return newId;
}

// 한 게임 더 되돌리기: 새로 시작한 경기를 지우고 원래 경기를 다시 진행 중으로
export function undoReplayGame(gameId, newGameId) {
  update(d => {
    d.games = d.games.filter(x => x.id !== newGameId);
    const g = d.games.find(x => x.id === gameId);
    applyResult(d, g, -1);
    Object.assign(g, { endTime: null, status: 'progress' });
  });
}

// 진행 중인 경기의 선수를 바꾼다. (잘못 넣었을 때)
export function updateGamePlayers(gameId, selection) {
  update(d => {
    const g = d.games.find(x => x.id === gameId);
    [g.teamA, g.teamB] = splitTeams(selection);
    g.gameType = gameTypeOf(d, selection, g.teamA, g.teamB);
  });
}

// 진행 중인 경기는 결과가 반영되기 전이라 지우기만 하면 기록 없이 취소된다.
export function deleteGame(gameId) {
  update(d => {
    const g = d.games.find(x => x.id === gameId);
    if (g.status === 'done') applyResult(d, g, -1);
    d.games = d.games.filter(x => x.id !== gameId);
  });
}

export function addWaitingMatch(selection) {
  update(d => {
    const [teamA, teamB] = splitTeams(selection);
    d.waitingMatches.push({ id: uid('w'), teamA, teamB, gameType: gameTypeOf(d, selection, teamA, teamB) });
  });
}

export function updateWaitingMatch(id, selection) {
  update(d => {
    const w = d.waitingMatches.find(x => x.id === id);
    [w.teamA, w.teamB] = splitTeams(selection);
    w.gameType = gameTypeOf(d, selection, w.teamA, w.teamB);
  });
}

export function startWaitingMatch(id, court) {
  update(d => {
    const w = d.waitingMatches.find(x => x.id === id);
    startGameIn(d, court, w.teamA, w.teamB, w.gameType);
    d.waitingMatches = d.waitingMatches.filter(x => x.id !== id);
  });
}

// 진행 중 경기를 다른 빈 코트로 옮긴다. (대기 코트를 잘못된 코트에서 시작했을 때)
export function moveGame(id, court) {
  update(d => {
    const g = d.games.find(x => x.id === id && x.status === 'progress');
    if (!g || d.games.some(x => x.status === 'progress' && x.court === court)) return;
    g.court = court;
  });
}

export function deleteWaitingMatch(id) {
  update(d => { d.waitingMatches = d.waitingMatches.filter(x => x.id !== id); });
}

/* ---------- 참가자 ---------- */

// 지난 모임 기록 중 이 회원 것(이름·급수로 찾은 것 포함)에 회원 id를 박아둔다.
// 게스트였다가 같은 이름으로 다시 등록한 사람이 나중에 성을 붙이거나 급수를 바꿔도 기록이 그대로 따라오게.
function linkHistory(d, playerId) {
  d.sessionHistory.forEach(s => s.participants.forEach(p => {
    if (memberId(d, p) === playerId) p.id = playerId;
  }));
}

// 대회 파트너는 서로 짝이라, 한쪽 목록을 바꾸면 상대 쪽 목록도 같이 바꾼다.
function syncPartners(d, id, partners) {
  d.players.forEach(p => {
    if (p.id === id) return;
    const list = p.partners || [];
    const has = list.includes(id), should = partners.includes(p.id);
    if (should && !has) p.partners = list.concat(id);
    if (!should && has) p.partners = list.filter(x => x !== id);
  });
}

// 명단에서 빠진 사람(삭제, 모임 종료로 빠진 게스트)은 다른 사람의 파트너 목록에서도 뺀다.
function dropPartnerRefs(d) {
  const ids = new Set(d.players.map(p => p.id));
  d.players.forEach(p => { if (p.partners) p.partners = p.partners.filter(x => ids.has(x)); });
}

export function savePlayer(id, fields) {
  update(d => {
    let pid = id;
    if (id) {
      linkHistory(d, id); // 이름을 바꾸기 전에 묶어둬야 바뀐 뒤에도 찾는다
      Object.assign(playerById(d, id), fields);
    } else {
      pid = uid('p');
      d.players.push({ id: pid, ...fields, active: false, resting: false, totalGames: 0, wins: 0, losses: 0, shuttleDone: false, restSince: null });
      linkHistory(d, pid);
    }
    if (fields.partners) syncPartners(d, pid, fields.partners);
  });
}

export function deletePlayer(id) {
  update(d => {
    d.formerNames[id] = playerById(d, id).name;
    d.players = d.players.filter(p => p.id !== id);
    dropPartnerRefs(d);
  });
}

// 휴식한 시간도 대기 시간에 넣는다: 휴식으로 빼거나 복귀해도 restSince는 그대로 둔다.
export function toggleRest(id) {
  update(d => { const p = playerById(d, id); p.resting = !p.resting; p.restSince = p.restSince || Date.now(); });
}

// 대기 중 칸을 눌러 휴식으로 뺐다가 되돌릴 때. (이미 복귀했으면 그대로)
export function undoRest(id) {
  update(d => { const p = playerById(d, id); p.resting = false; });
}

export function toggleActive(id) {
  update(d => {
    const p = playerById(d, id);
    p.active = !p.active;
    if (!p.active) p.resting = false;
    else p.restSince = Date.now();
  });
}

export function saveAttendance(checkedIds) {
  update(d => {
    d.players.forEach(p => {
      const wasActive = p.active;
      p.active = checkedIds.has(p.id);
      if (p.active && !wasActive) p.restSince = Date.now(); // 오늘 새로 합류 -> 지금부터 대기 시간 카운트
      if (!p.active) p.resting = false;
    });
  });
}

/* ---------- 콕 ---------- */

export function toggleShuttle(id) {
  update(d => { const p = playerById(d, id); p.shuttleDone = !p.shuttleDone; });
}

// 콕 비고 (예: 게스트라 현금으로 냄, 콕이 없어 계좌 입금)
export function setShuttleNote(id, note) {
  update(d => { playerById(d, id).shuttleNote = note; });
}

// 경기 시작할 때 "콕 받았어요"를 누르면 그 사람들을 한꺼번에 제출로 표시한다.
export function markShuttlesDone(ids) {
  update(d => { ids.forEach(id => { const p = playerById(d, id); if (p) p.shuttleDone = true; }); });
}

export function resetShuttles() {
  update(d => { d.players.forEach(p => { p.shuttleDone = false; p.shuttleNote = ''; }); });
}

/* ---------- 모임 / 기록 ---------- */

// 오늘 기록 초기화. 참석자와 코트는 그대로 둔다.
export function resetToday() {
  update(clearSessionData);
}

// 기록 없이 모임 비우기: 참석자·게스트·코트까지 푼다. 그 사이 다른 기기에서 경기를 시작했으면 지우지 않는다.
export function clearSession() {
  update(d => {
    if (d.games.length) return;
    clearSessionData(d);
    clearForNextSession(d);
  });
}

// 아직 안 끝난 경기의 코트 번호들. 남아 있으면 모임을 종료(저장)할 수 없다.
export function liveCourts(state) {
  return state.games.filter(g => g.status === 'progress').map(g => g.court).sort((a, b) => a - b);
}

// 이번 모임에서 끝난 경기. "모임 종료" 전까지의 경기가 전부 이번 모임이라 날짜로 거르지 않는다.
// (자정을 넘기거나 종료를 깜빡하고 다음 날 열어도 기록이 그대로 보이고 저장되도록)
export function sessionDoneGames(state) {
  return state.games.filter(g => g.status === 'done');
}

// 이번 모임을 시작한 날짜(첫 경기 날짜). 아직 경기가 없으면 null
export function sessionDate(state) {
  return state.games.length ? state.games[0].date : null;
}

// 설정에서 고른 요일은 1부(1시 ~ 3시 반)와 2부(4시 ~ 6시 반)가 이어서 열린다. 둘 다 친 사람은 출석 2회로 센다. (경기 시작 시각 기준, 4시 전에 시작한 경기는 1부)
const PART2_FROM = 16 * 60, PART2_TO = 18 * 60 + 30;
function attendCount(games, id, twiceDays) {
  let part1 = false, part2 = false;
  games.forEach(g => {
    if (!g.teamA.includes(id) && !g.teamB.includes(id)) return;
    const t = new Date(g.startTime);
    if (!twiceDays.includes(t.getDay())) return;
    const min = t.getHours() * 60 + t.getMinutes();
    if (min < PART2_FROM) part1 = true;
    else if (min < PART2_TO) part2 = true;
  });
  return part1 && part2 ? 2 : 1;
}

function endSessionIn(d) {
  const todaysGames = sessionDoneGames(d);
  d.sessionHistory.unshift({
    id: uid('s'), date: sessionDate(d) || todayStr(), endedAt: Date.now(),
    totalGames: todaysGames.length,
    usedCourts: new Set(todaysGames.map(g => g.court)).size,
    participants: d.players
      .filter(p => p.totalGames > 0)
      .map(p => ({ id: p.id, name: p.name, gender: p.gender, level: p.level, totalGames: p.totalGames, wins: p.wins, losses: p.losses, attend: attendCount(todaysGames, p.id, d.settings.twiceDays || []) })),
    memos: todaysGames.filter(g => g.memo).map(g => `${g.court}번 코트 · ${g.memo}`),
    // 콕 비고는 적힌 사람만 남긴다. (셔틀콕 탭에서 지난 모임을 넘겨 볼 수 있게)
    shuttleNotes: d.players.filter(p => (p.shuttleNote || '').trim()).map(p => ({ name: p.name, note: p.shuttleNote.trim() })),
  });
  clearSessionData(d);
  clearForNextSession(d);
}

export function endSession() {
  update(endSessionIn);
}

// 모임 종료를 안 누른 채 날짜가 바뀌었는지. 자정을 넘겨 계속 치는 중일 수도 있으니, 마지막 경기를 시작하고 6시간이 지났을 때만 지난 모임으로 본다.
// (끝난 시각으로 보면, 다음 날 남은 경기를 종료하는 순간 '지난 모임'이 아니게 된다)
export function isSessionStale(state, now = Date.now()) {
  const startedOn = sessionDate(state);
  const lastActivity = Math.max(0, ...state.games.map(g => g.startTime));
  return !!startedOn && startedOn !== todayStr(now) && now - lastActivity > 6 * 3600000;
}

// 지난 모임 날짜를 보여주기용으로 (예: "10월 21일")
export function staleSessionLabel(state) {
  const [, m, d] = (sessionDate(state) || '').split('-').map(Number);
  return `${m}월 ${d}일`;
}

// 지난 모임을 종료해 기록에 저장한다. 저장했으면 true.
// 진행 중인 경기가 남아 있으면 저장하지 않는다. (친 경기인지 알 수 없어서 먼저 종료하거나 취소하게 한다)
// 팀 공유 중 다른 기기가 먼저 저장했으면 서버 데이터 위에서 다시 확인하므로 두 번 저장되지 않는다.
export function endStaleSession() {
  const canSave = s => isSessionStale(s) && !liveCourts(s).length;
  if (!canSave(getState())) return false;
  update(d => {
    if (canSave(d)) endSessionIn(d);
  });
  return true;
}

// 지난 모임에서 한 사람의 출석을 1회 ↔ 2회로 바꾼다. (1 · 2부를 둘 다 쳤는데 자동으로 못 센 날 등)
export function toggleSessionAttend(sessionId, index) {
  update(d => {
    const p = d.sessionHistory.find(s => s.id === sessionId).participants[index];
    p.attend = p.attend === 2 ? 1 : 2;
  });
}

export function deleteSessionRecord(id) {
  update(d => { d.sessionHistory = d.sessionHistory.filter(s => s.id !== id); });
}

// 팀 링크 (오픈채팅·당근 모임 등): 팀 데이터에 같이 저장해서 팀원 폰 모두에 보인다.
export function addTeamLink({ title, url }) {
  update(d => {
    if (!d.teamLinks) d.teamLinks = [];
    d.teamLinks.push({ id: uid('l'), title, url });
  });
}

export function deleteTeamLink(id) {
  update(d => { d.teamLinks = (d.teamLinks || []).filter(l => l.id !== id); });
}

// 모임 안내 (주로 모이는 시간·장소·메모): 팀 데이터에 같이 저장해서 팀원 폰 모두에 보인다.
export function saveTeamMeeting({ times, place, note }) {
  update(d => { d.teamMeeting = { times, place, note }; });
}

// 모이는 시간 목록 [{day, start, end}]
export function meetingTimes(m) {
  return (m && Array.isArray(m.times)) ? m.times.filter(t => t && t.day) : [];
}

// 고르는 칸(스크롤)에 나오는 요일과 30분 단위 시각
export const MEETING_DAYS = ['월', '화', '수', '목', '금', '토', '일', '평일', '주말', '매일'];
export const MEETING_CLOCKS = Array.from({ length: 39 }, (_, i) => {
  const min = 5 * 60 + i * 30; // 오전 5시 ~ 밤 12시
  return `${String(Math.floor(min / 60)).padStart(2, '0')}:${min % 60 ? '30' : '00'}`;
});

// "19:30" → "오후 7시 30분", "24:00" → "밤 12시"
export function clockLabel(hhmm) {
  const [h, m] = hhmm.split(':').map(Number);
  const half = m ? ' 30분' : '';
  if (h === 0 || h === 24) return `밤 12시${half}`;
  if (h === 12) return `낮 12시${half}`;
  return h < 12 ? `오전 ${h}시${half}` : `오후 ${h - 12}시${half}`;
}

// '수' → "수요일", '평일' → "평일"
export function meetingDayLabel(t) {
  return t.day.length === 1 ? `${t.day}요일` : t.day;
}

// "오후 7시 ~ 10시": 앞뒤가 같은 오전·오후면 뒤쪽은 뺀다
export function meetingClockRange(t) {
  const a = clockLabel(t.start);
  const b = clockLabel(t.end);
  const pa = a.split(' ')[0];
  return b.startsWith(pa + ' ') ? `${a} ~ ${b.slice(pa.length + 1)}` : `${a} ~ ${b}`;
}
