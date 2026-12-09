/* 앱 전체 상태 저장소 (localStorage 에 그대로 저장하므로 예전 버전 데이터도 이어서 사용 가능) */
import { useSyncExternalStore } from 'react';
import { STORAGE_KEY } from './lib/utils';

function defaultState() {
  return {
    players: [],
    settings: { courts: [], twiceDays: [] }, // courts: 오늘 쓰는 코트 번호들 (예: [3, 5, 6]), twiceDays: 출석 2회를 셀 수 있는 요일 (0 = 일요일)
    games: [],
    waitingMatches: [], // [{id, teamA:[ids], teamB:[ids], gameType}] - 코트 미배정, 다음 경기 대기용
    sessionHistory: [], // [{id, date, endedAt, totalGames, usedCourts, participants:[{id,name,gender,level,totalGames,wins,losses,attend}], memos:[...], shuttleNotes:[{name,note}]}]
    formerNames: {}, // {id: 이름} - 이번 모임 중에 삭제한 참가자. 오늘 경기 기록에 이름을 계속 보여주려고 둔다.
    teamLinks: [], // [{id, title, url}] - 팀 정보 화면의 오픈채팅·당근 모임 같은 링크
    teamMeeting: { times: [], place: '', note: '' }, // 팀 정보 화면의 모임 안내. times: [{day: '수', start: '19:00', end: '22:00'}]
  };
}

// 새 팀을 빈 명단으로 만들 때 쓴다.
export function emptyState() {
  return defaultState();
}

// 새 기기는 빈 명단으로 시작한다. (모임 회원은 팀에 참여하면 팀 데이터로 들어온다)
function loadState() {
  return readSavedState();
}

// 저장돼 있던 데이터(또는 백업 파일)를 지금 버전 형식에 맞춘다.
function normalize(saved) {
  const merged = Object.assign(defaultState(), saved);
  // 예전 데이터는 코트 수(courtCount)만 저장했으므로, 1번부터 그 수만큼의 코트로 바꿔준다.
  if (!Array.isArray(merged.settings.courts)) {
    merged.settings = { courts: Array.from({ length: merged.settings.courtCount || 0 }, (_, i) => i + 1) };
  }
  // 설정이 생기기 전 데이터는 원래대로 일요일만 출석 2회 (새 팀은 빈 목록으로 시작)
  if (!Array.isArray(merged.settings.twiceDays)) merged.settings.twiceDays = [0];
  // 기존 저장 데이터에는 restSince가 없을 수 있으므로, 대기 중인데 기록이 없으면 지금부터 카운트 시작
  merged.players.forEach(p => { if (p.active && !p.resting && !p.restSince) p.restSince = Date.now(); });
  return merged;
}

function readSavedState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaultState();
    return normalize(JSON.parse(raw));
  } catch (e) {
    return defaultState();
  }
}

// 이 기기에 저장된 데이터가 하나도 없던 첫 실행인지. (처음 화면을 보여줄지 정할 때 쓴다)
export const isFreshDevice = (() => { try { return !localStorage.getItem(STORAGE_KEY); } catch (e) { return false; } })();
let state = loadState();
const listeners = new Set();
// 이 기기에서 데이터를 바꿀 때마다 불린다. (팀 공유가 켜져 있으면 서버로 올리는 데 쓴다)
let localChangeHook = null;

export function setLocalChangeHook(fn) {
  localChangeHook = fn;
}

function commit(next) {
  state = next;
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  listeners.forEach(l => l());
}

// 백업 파일에서 불러온 데이터로 통째로 바꾼다.
export function replaceState(saved) {
  commit(normalize(structuredClone(saved)));
  if (localChangeHook) localChangeHook(null);
}

// 다른 기기에서 바뀐 팀 데이터를 받아 그대로 반영한다. (다시 서버로 올리지 않음)
export function applyRemoteState(saved) {
  commit(normalize(structuredClone(saved)));
}

// mutator 를 주어진 상태 사본에 적용한 결과를 돌려준다. (서버 데이터 위에 이 기기의 변경을 다시 얹을 때도 쓴다)
export function applyMutator(base, mutator) {
  const draft = structuredClone(base);
  mutator(draft);
  return draft;
}

export function getState() {
  return state;
}

// 상태 사본(draft)을 마음대로 고치면, 새 상태로 교체하고 저장한 뒤 화면을 다시 그린다.
export function update(mutator) {
  commit(applyMutator(state, mutator));
  if (localChangeHook) localChangeHook(mutator);
}

function subscribe(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useAppState() {
  return useSyncExternalStore(subscribe, getState);
}
