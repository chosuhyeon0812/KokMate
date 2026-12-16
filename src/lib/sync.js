/* 팀 공유: 팀 데이터를 Supabase 에 올려두고 같은 팀 코드를 쓰는 기기끼리 맞춘다.
 *
 * - 이 기기의 데이터(localStorage)는 그대로 쓰고, 바뀔 때마다 서버에도 올린다. 인터넷이 없으면 모아뒀다가 연결되면 올린다.
 * - 서버에는 버전 번호가 있어서, 그사이 다른 기기가 먼저 저장했으면 서버 데이터를 받아 그 위에 이 기기의 변경을 다시 얹은 뒤 올린다.
 * - 다른 기기가 저장하면 바로 알림(broadcast)을 받아서 새 데이터를 가져온다. 알림을 놓쳐도 주기적으로 확인한다.
 */
import { useSyncExternalStore } from 'react';
import { createClient } from '@supabase/supabase-js';
import { SUPABASE_URL, SUPABASE_KEY } from '../supabaseConfig';
import { getState, applyRemoteState, applyMutator, setLocalChangeHook, update, emptyState } from '../store';
import { STORAGE_KEY } from './utils';

export const syncEnabled = !!(SUPABASE_URL && SUPABASE_KEY);

const TEAM_KEY = 'bm-team-v1'; // {code, name, version, dirty} - 지금 쓰고 있는 팀
const TEAMS_KEY = 'bm-teams-v1'; // [{code, name}] - 이 기기에서 들어가 본 팀들 (골라서 바꿀 수 있게)
const CREATED_KEY = 'bm-created-v1'; // [code] - 이 기기에서 만든 팀 (목록에서 지워도 남고, 팀 삭제하면 빠진다)
const PREV_KEY = 'bm-prev-team'; // 바로 전에 쓰던 팀 코드 (지금 팀을 지우면 이 팀으로 돌아간다)
const MAX_CREATED = 3; // 한 폰에서 만들 수 있는 팀 수
const LEFTOVER_KEY = 'bm-offline-leftover'; // 서버에 못 올리고 덮인 이 기기 데이터 (혹시 몰라 남겨둠)
const POLL_MS = 15000;
export const WELCOME_DONE_KEY = 'bm-welcome-done'; // 처음 화면에서 '이 기기에서만 쓰기'를 고른 적이 있는지
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // 헷갈리는 0/O, 1/I 는 뺐다

const client = syncEnabled ? createClient(SUPABASE_URL, SUPABASE_KEY, { auth: { persistSession: false } }) : null;

let team = readTeam();
let teams = readTeams();
let created = readCreated();
let status = { phase: 'idle', lastSyncedAt: null, message: '' }; // phase: idle | saving | offline | error
let queue = []; // 서버에 아직 안 올라간 이 기기의 변경 (null 은 "통째로 바꾸기")
let pushing = false;
let pushTimer = null;
let channel = null;
let snapshot = { team, status, teams };
const listeners = new Set();

function readTeam() {
  try { return JSON.parse(localStorage.getItem(TEAM_KEY)); } catch (e) { return null; }
}

function readTeams() {
  let list = [];
  try { list = JSON.parse(localStorage.getItem(TEAMS_KEY)) || []; } catch (e) { /* 없으면 빈 목록 */ }
  // 여러 팀 기능 전부터 쓰던 기기: 지금 팀을 목록에 넣어둔다.
  if (team && !list.some(t => t.code === team.code)) list.unshift({ code: team.code, name: team.name });
  return list;
}

function readCreated() {
  try {
    const saved = JSON.parse(localStorage.getItem(CREATED_KEY));
    if (Array.isArray(saved)) return saved;
  } catch (e) { /* 아래처럼 */ }
  // 처음엔 이미 목록에 있는 팀을 이 폰에서 만든 걸로 친다. (이 기능 전에 만든 팀도 세려고)
  const list = teams.map(t => t.code);
  try { localStorage.setItem(CREATED_KEY, JSON.stringify(list)); } catch (e) { /* 저장 못 해도 이번엔 넘어간다 */ }
  return list;
}

function setCreated(list) {
  created = list;
  localStorage.setItem(CREATED_KEY, JSON.stringify(created));
}

function emit() {
  snapshot = { team: team && { ...team }, status, teams };
  listeners.forEach(l => l());
}

function saveTeam() {
  if (team) {
    localStorage.setItem(TEAM_KEY, JSON.stringify(team));
    // 목록의 이름도 지금 팀 이름에 맞춘다.
    const i = teams.findIndex(t => t.code === team.code);
    if (i < 0) teams = [...teams, { code: team.code, name: team.name }];
    else if (teams[i].name !== team.name) teams = teams.map((t, j) => (j === i ? { ...t, name: team.name } : t));
    localStorage.setItem(TEAMS_KEY, JSON.stringify(teams));
  } else localStorage.removeItem(TEAM_KEY);
  emit();
}

function forget(code) {
  teams = teams.filter(t => t.code !== code);
  localStorage.setItem(TEAMS_KEY, JSON.stringify(teams));
  emit();
}

function setStatus(patch) {
  status = { ...status, ...patch };
  emit();
}

// 팀 이름은 바꿀 수 있게 팀 데이터(state.teamName) 안에 둔다. 예전 팀은 처음 만들 때 이름(row.name)을 쓴다.
function nameOf(row) {
  return (row.state && row.state.teamName) || row.name;
}

// 서버 함수가 한도에 걸려 낸 오류는 한국어 안내로 바꾼다. (supabase/schema.sql 참고)
const SERVER_ERRORS = {
  'state too large': '팀 데이터가 너무 커서 저장하지 못했어요. 설정에서 백업 파일을 만들고 오래된 지난 모임 기록을 지워 주세요.',
  'too many new teams': '지금은 팀을 만들 수 없어요. 잠시 뒤에 다시 시도해 주세요.',
  'team name too long': '팀 이름은 20자까지 쓸 수 있어요.',
  // schema.sql 을 고친 뒤 Supabase 에 다시 실행하지 않아서 서버에 함수가 없을 때
  'Could not find the function': '서버 설정이 아직 안 끝났어요. Supabase SQL 편집기에서 schema.sql을 다시 실행해 주세요.',
};

async function rpc(fn, args) {
  const { data, error } = await client.rpc(fn, args);
  if (error) {
    const key = Object.keys(SERVER_ERRORS).find(k => error.message && error.message.includes(k));
    throw key ? Object.assign(new Error(SERVER_ERRORS[key]), { friendly: true }) : error;
  }
  return data;
}

async function fetchTeam(code) {
  const rows = await rpc('get_team', { p_code: code });
  return rows && rows.length ? rows[0] : null;
}

function failStatus(e) {
  if (!navigator.onLine) setStatus({ phase: 'offline', message: '' });
  else setStatus({ phase: 'error', message: e && e.message ? e.message : String(e) });
}

/* ---------- 올리기 ---------- */

function onLocalChange(mutator) {
  if (!team) return;
  queue.push(mutator);
  team.dirty = true;
  saveTeam();
  clearTimeout(pushTimer);
  pushTimer = setTimeout(push, 300);
}

async function push() {
  if (!team || pushing) return;
  pushing = true;
  const code = team.code;
  setStatus({ phase: 'saving' });
  try {
    for (let tries = 0; tries < 5; tries++) {
      if (!queue.length && !team.dirty) break;
      const sent = queue.length;
      const v = await rpc('save_team', { p_code: code, p_state: getState(), p_base_version: team.version });
      if (!team || team.code !== code) return; // 올리는 사이에 팀에서 나갔거나 다른 팀으로 바꿨으면 그만
      if (v != null) {
        queue = queue.slice(sent); // 올리는 사이에 생긴 변경은 남겨서 한 번 더 올린다
        team.version = v;
        team.dirty = queue.length > 0;
        saveTeam();
        notifyOthers();
        continue;
      }
      await rebase();
      if (!team || team.code !== code) return;
    }
    if (queue.length || team.dirty) throw new Error('다른 기기와 저장이 계속 겹쳐요. 잠시 뒤 다시 시도할게요.');
    setStatus({ phase: 'idle', lastSyncedAt: Date.now() });
  } catch (e) {
    failStatus(e);
  } finally {
    pushing = false;
  }
}

// 그사이 다른 기기가 먼저 저장했을 때: 서버 데이터를 받아 이 기기의 변경을 그 위에 다시 적용한다.
async function rebase() {
  const code = team.code;
  const row = await fetchTeam(code);
  if (!team || team.code !== code) return;
  if (!row) throw new Error('팀을 찾을 수 없어요. 팀이 지워졌을 수 있어요.');

  if (queue.includes(null)) {
    // 백업 불러오기처럼 통째로 바꾼 경우에는 이 기기 데이터로 덮어쓴다.
    team.version = row.version;
    saveTeam();
    return;
  }

  if (!queue.length) {
    // 앱을 다시 연 뒤라 무엇을 바꿨는지 목록이 없다. 서버 데이터를 따르고, 이 기기 데이터는 따로 남겨둔다.
    localStorage.setItem(LEFTOVER_KEY, JSON.stringify({ savedAt: Date.now(), state: getState() }));
    applyRemoteState(row.state);
    team.version = row.version;
    team.dirty = false;
    saveTeam();
    setStatus({ message: '인터넷이 끊긴 동안 이 기기에서 바꾼 내용이 다른 기기의 저장과 겹쳐서, 팀 데이터로 맞췄어요.' });
    return;
  }

  let next = row.state;
  let skipped = 0;
  for (const m of queue) {
    try { next = applyMutator(next, m); } catch (e) { skipped++; }
  }
  applyRemoteState(next);
  team.version = row.version;
  saveTeam();
  if (skipped) setStatus({ message: `다른 기기에서 먼저 바뀐 내용과 겹쳐 이 기기의 변경 ${skipped}개는 반영되지 않았어요.` });
}

/* ---------- 받아오기 ---------- */

async function pull() {
  if (!team || pushing || queue.length || team.dirty) return;
  const code = team.code;
  try {
    const v = await rpc('get_team_version', { p_code: code });
    if (!team || team.code !== code) return; // 그사이 다른 팀으로 바꿨으면 그만
    if (v == null) throw new Error('팀을 찾을 수 없어요. 팀이 지워졌을 수 있어요.');
    if (v !== team.version) {
      const row = await fetchTeam(code);
      if (!team || team.code !== code || pushing || queue.length || team.dirty) return; // 받는 사이에 이 기기에서 바뀌었으면 올리기를 먼저
      applyRemoteState(row.state);
      team.version = row.version;
      team.name = nameOf(row);
      saveTeam();
    }
    setStatus({ phase: 'idle', lastSyncedAt: Date.now() });
  } catch (e) {
    if (team && team.code === code) failStatus(e);
  }
}

function tick() {
  if (!team) return;
  if (queue.length || team.dirty) push();
  else pull();
}

/* ---------- 실시간 알림 ---------- */

function connect() {
  disconnect();
  channel = client.channel('team-' + team.code);
  channel.on('broadcast', { event: 'changed' }, () => pull()).subscribe();
}

function disconnect() {
  if (channel) client.removeChannel(channel);
  channel = null;
}

function notifyOthers() {
  if (channel) channel.send({ type: 'broadcast', event: 'changed', payload: {} });
}

/* ---------- 화면에서 쓰는 것들 ---------- */

export function startSync() {
  if (!syncEnabled) return;
  setLocalChangeHook(onLocalChange);
  window.addEventListener('online', tick);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') tick(); });
  setInterval(tick, POLL_MS);
  if (team) {
    connect();
    tick();
  }
}

export function useSync() {
  return useSyncExternalStore(cb => { listeners.add(cb); return () => listeners.delete(cb); }, () => snapshot);
}

function newCode() {
  const bytes = crypto.getRandomValues(new Uint8Array(12));
  return Array.from(bytes, b => CODE_CHARS[b % CODE_CHARS.length]).join('');
}

// 사람이 입력한 코드를 저장 형식으로 (띄어쓰기, 하이픈, 소문자 허용)
export function cleanCode(input) {
  return input.toUpperCase().replace(/[^A-Z0-9]/g, '');
}

// 초대 링크(…/?team=코드)로 들어왔으면 그 코드를 돌려주고, 주소창에서는 지운다. (새로고침해도 다시 안 뜨게)
export function readInviteCode() {
  try {
    const url = new URL(location.href);
    const raw = url.searchParams.get('team');
    if (!raw) return null;
    url.searchParams.delete('team');
    history.replaceState(null, '', url.pathname + url.search + url.hash);
    const code = cleanCode(raw);
    return code.length >= 10 ? code : null;
  } catch (e) {
    return null;
  }
}

// 내 컴퓨터의 개발용 주소(localhost 등)는 다른 폰에서 안 열리므로, 그때는 실제 배포 주소로 링크를 만든다.
// 예전 주소(kokmate-one.vercel.app)로 깔린 앱에서 보내도 새로 오는 사람은 새 주소로 들어오게 한다.
const PUBLIC_ORIGIN = 'https://www.kokmate.co.kr';
function shareOrigin() {
  const h = location.hostname;
  const local = h === 'localhost' || h === '127.0.0.1' || h === '[::1]' || h.endsWith('.local') || /^(10|192\.168|172\.(1[6-9]|2\d|3[01]))\./.test(h);
  return local || h.endsWith('.vercel.app') ? PUBLIC_ORIGIN : location.origin;
}

export function inviteLink(code) {
  return `${shareOrigin()}/?team=${code}`;
}

// 보여줄 때는 4글자씩 끊어서
export function formatCode(code) {
  return code.match(/.{1,4}/g).join('-');
}

// 새 팀을 만든다. 팀이 없던 기기는 지금 데이터로, 이미 다른 팀을 쓰고 있으면 빈 명단으로 시작한다.
export async function createTeam(name) {
  if (created.length >= MAX_CREATED) throw Object.assign(new Error(`팀은 한 폰에서 ${MAX_CREATED}개까지 만들 수 있어요. 안 쓰는 팀은 설정 맨 아래 "팀 삭제"로 지워 주세요.`), { friendly: true });
  await ensureSynced();
  const code = newCode();
  const fresh = !!team;
  const start = fresh ? { ...emptyState(), teamName: name } : getState();
  await rpc('create_team', { p_code: code, p_name: name, p_state: start });
  if (team) localStorage.setItem(PREV_KEY, team.code);
  team = { code, name, version: 1, dirty: false };
  queue = [];
  setCreated([...created, code]);
  if (fresh) applyRemoteState(start);
  saveTeam();
  connect();
  setStatus({ phase: 'idle', lastSyncedAt: Date.now(), message: '' });
}

// 참여하기 전에 팀 이름과 내용을 미리 확인한다. 없는 코드면 null.
export async function previewTeam(code) {
  return fetchTeam(code);
}

// 팀에 참여한다. 이 기기의 데이터는 팀 데이터로 바뀐다.
export function joinTeam(code, row) {
  if (team && team.code !== code) localStorage.setItem(PREV_KEY, team.code);
  team = { code, name: nameOf(row), version: row.version, dirty: false };
  queue = [];
  applyRemoteState(row.state);
  saveTeam();
  connect();
  setStatus({ phase: 'idle', lastSyncedAt: Date.now(), message: '' });
}

// 다른 팀으로 넘어가기 전에, 지금 팀에 안 올라간 변경이 있으면 먼저 올린다. 못 올리면 넘어가지 않는다.
async function ensureSynced() {
  if (!hasUnsyncedChanges()) return;
  clearTimeout(pushTimer);
  await push();
  if (hasUnsyncedChanges()) throw Object.assign(new Error('지금 팀에 아직 안 올라간 변경이 있어요. 인터넷이 연결된 곳에서 잠시 뒤 다시 해 주세요.'), { friendly: true });
}

// 이 기기에 기억해 둔 다른 팀으로 바꾼다. 그 팀 데이터를 서버에서 받아와 이 기기 데이터를 바꾼다.
export async function switchTeam(code) {
  if (team && team.code === code) return;
  await ensureSynced();
  const row = await fetchTeam(code);
  if (!row) {
    forget(code);
    setCreated(created.filter(c => c !== code));
    throw Object.assign(new Error('그 팀을 찾을 수 없어요. 지워진 팀이라 목록에서 뺐어요.'), { friendly: true });
  }
  joinTeam(code, row);
}

// 지금 팀이 아닌 팀을 이 폰의 목록에서 지운다. (팀 데이터는 서버에 그대로)
export function forgetTeam(code) {
  if (team && team.code === code) return;
  forget(code);
}

// 공유를 멈춘다. 이 기기의 데이터는 그대로 남는다.
export function leaveTeam() {
  disconnect();
  team = null;
  queue = [];
  saveTeam();
  setStatus({ phase: 'idle', lastSyncedAt: null, message: '' });
}

// 이 폰에서 빼기: 지금 팀을 목록에서 뺀다. (팀 데이터는 서버에 그대로 남는다)
// 기억해 둔 다른 팀이 있으면 그 팀으로 바꾸고, 없으면 이 기기 데이터를 지우고 처음 화면으로 돌아간다.
export async function leaveTeamAndClear() {
  const code = team && team.code;
  // 바로 전에 쓰던 팀으로. 없으면 목록에서 첫 번째 다른 팀.
  const prev = localStorage.getItem(PREV_KEY);
  const other = teams.find(t => t.code === prev && t.code !== code) || teams.find(t => t.code !== code);
  if (other) {
    try {
      const row = await fetchTeam(other.code);
      if (row) {
        forget(code);
        joinTeam(other.code, row);
        return;
      }
    } catch (e) { /* 못 받아오면 아래처럼 처음 화면으로 */ }
  }
  leaveTeam();
  forget(code);
  [STORAGE_KEY, TEAM_KEY, LEFTOVER_KEY, WELCOME_DONE_KEY].forEach(k => localStorage.removeItem(k));
  location.reload();
}

// 팀 삭제: 서버의 팀 데이터를 지우고, 이 폰에서 빼기처럼 넘어간다.
// 다른 기기는 다음에 맞출 때 "팀을 찾을 수 없어요" 안내가 뜬다.
export async function deleteTeamAndClear() {
  await rpc('delete_team', { p_code: team.code });
  setCreated(created.filter(c => c !== team.code));
  queue = [];
  team.dirty = false;
  await leaveTeamAndClear();
}

// 팀 이름 바꾸기: 팀 데이터에 저장해서 다른 기기에도 맞춰진다.
export function renameTeam(name) {
  if (!team) return;
  update(d => { d.teamName = name; });
  team.name = name;
  saveTeam();
}

export function previewName(row) {
  return nameOf(row);
}

export function hasUnsyncedChanges() {
  return !!(team && (queue.length || team.dirty));
}
