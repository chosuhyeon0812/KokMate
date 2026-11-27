/* 팀 공유 카드: 팀 만들기 / 팀 코드로 참여 / 지금 팀과 코드 보내기 / 내 팀 창(여러 팀 변경·추가) */
import { useEffect, useState } from 'react';
import { useUI } from '../ui';
import { useAppState } from '../store';
import { FONT_SIZES, readFontScale, saveFontScale } from '../lib/fontSize';
import { preloadKakao, shareTeamInvite } from '../lib/kakao';
import { useSync, createTeam, previewTeam, joinTeam, switchTeam, forgetTeam, deleteTeamAndClear, cleanCode, formatCode, inviteLink, renameTeam, previewName } from '../lib/sync';

// 잘 맞춰지고 있을 때는 아무것도 안 보여주고, 문제가 있을 때만 알린다.
function StatusLine({ status }) {
  if (status.phase === 'offline') return <span className="sync-status offline">인터넷 없음 · 연결되면 자동으로 올라가요</span>;
  if (status.phase === 'error') return <span className="sync-status error">연결 문제 · 잠시 뒤 다시 시도해요</span>;
  return null;
}

// 내 팀 창: 이 폰에 넣어둔 팀 목록. 누르면 그 팀으로 바꾸고, 지금 팀은 이름 고치기, 다른 팀은 목록에서 지우기.
// 홈의 팀 이름, 설정의 팀 이름 줄을 누르면 뜬다.
export function TeamManager({ onClose }) {
  const { team, teams } = useSync();
  const { toast, warn, ask } = useUI();
  const [busy, setBusy] = useState(null); // 변경 중인 팀 코드
  const [editing, setEditing] = useState(false);
  const [newName, setNewName] = useState('');
  const [adding, setAdding] = useState(false);

  const pick = async t => {
    if (busy || editing || (team && t.code === team.code)) return;
    setBusy(t.code);
    try {
      await switchTeam(t.code);
      toast(`${t.name}(으)로 변경했어요.`);
      onClose();
    } catch (e) {
      warn(e.friendly ? e.message : '변경하지 못했어요. 인터넷 연결을 확인해 주세요.');
    } finally {
      setBusy(null);
    }
  };

  const saveName = () => {
    const n = newName.trim();
    if (!n) { warn('팀 이름을 적어 주세요.'); return; }
    renameTeam(n);
    setEditing(false);
  };

  const remove = async t => {
    if (!(await ask('팀 데이터는 그대로 남아요. 팀 코드나 초대 링크로 언제든 다시 넣을 수 있어요.', { title: `${t.name}을(를) 목록에서 지울까요?`, ok: '지우기', danger: true }))) return;
    forgetTeam(t.code);
  };

  return (
    <>
      <h3>내 팀</h3>
      <div className="team-list">
        {teams.map(t => {
          const on = team && t.code === team.code;
          if (on && editing) {
            return (
              <form key={t.code} className="team-list-item on editing" onSubmit={e => { e.preventDefault(); saveName(); }}>
                <input type="text" value={newName} onChange={e => setNewName(e.target.value)} autoFocus maxLength={20} placeholder="팀 이름" />
                <button type="button" className="team-list-icon" aria-label="취소" onClick={() => setEditing(false)}>✕</button>
                <button type="submit" className="team-list-icon save" aria-label="저장">✓</button>
              </form>
            );
          }
          return (
            <div key={t.code} className={`team-list-item${on ? ' on' : ''}`}>
              <button type="button" className="team-list-main" disabled={!!busy} onClick={() => pick(t)}>
                <span className={`team-list-radio${on ? ' on' : ''}`} aria-hidden="true" />
                <span className="team-list-name">{t.name}</span>
                {busy === t.code && <span className="team-list-busy">변경 중…</span>}
              </button>
              {on ? (
                <button type="button" className="team-list-icon" aria-label="이름 고치기" onClick={() => { setNewName(t.name); setEditing(true); }}>✏️</button>
              ) : (
                <button type="button" className="team-list-icon" aria-label="목록에서 지우기" disabled={!!busy} onClick={() => remove(t)}>🗑</button>
              )}
            </div>
          );
        })}
      </div>
      {adding ? (
        <div className="team-add"><NoTeam adding onDone={() => { setAdding(false); onClose(); }} onCancel={() => setAdding(false)} /></div>
      ) : (
        <button type="button" className="team-list-add" onClick={() => setAdding(true)}>＋ 팀 추가</button>
      )}
      <div className="modal-actions">
        <button className="btn btn-ghost" onClick={onClose}>닫기</button>
      </div>
    </>
  );
}

export function useTeamManager() {
  const { openModal, closeModal } = useUI();
  return () => openModal(<TeamManager onClose={closeModal} />);
}

function JoinedTeam({ team, status }) {
  const { toast, warn } = useUI();
  const openTeams = useTeamManager();
  const shown = formatCode(team.code);
  // 링크를 누르면 코드가 미리 들어가서 '참여하기'만 누르면 된다. 링크가 안 열릴 때를 위해 코드도 같이 적는다.
  const message = `콕메이트 "${team.name}" 팀 초대\n아래 링크를 누르고 "참여하기"를 누르세요.\n${inviteLink(team.code)}\n\n(팀 코드: ${shown})`;

  const share = async () => {
    if (navigator.share) {
      try { await navigator.share({ text: message }); } catch (e) { /* 취소 */ }
      return;
    }
    try {
      await navigator.clipboard.writeText(message);
      toast('초대 링크를 복사했어요. 카톡에 붙여넣어 보내세요.');
    } catch (e) {
      warn('복사하지 못했어요. 코드를 직접 적어서 보내주세요.');
    }
  };

  useEffect(() => { preloadKakao(); }, []);

  // 기다리면 휴대폰이 카톡 열기를 막으므로 await 없이 바로 보낸다.
  const shareKakao = () => {
    try {
      if (!shareTeamInvite(team.name, inviteLink(team.code))) warn('카카오톡을 준비하고 있어요. 잠시 뒤 다시 눌러 주세요.');
    } catch (e) {
      // 컴퓨터 브라우저는 카톡 공유를 팝업 창으로 여는데, 팝업이 막혀 있으면 여기로 온다
      warn('이 브라우저에서는 카카오톡 창을 열 수 없어요. 아래 "초대 링크 보내기"를 써 주세요.');
    }
  };

  return (
    <>
      {/* 밖에는 지금 팀만. 팀 이름 줄을 누르면 내 팀 창(변경·추가·이름 고치기)이 뜬다 */}
      <button type="button" className="team-info-row clickable" onClick={openTeams}>
        <span className="team-info-label">팀 이름</span>
        <strong className="team-info-value">{team.name}</strong>
        <span className="team-info-more">변경 ›</span>
      </button>
      <div className="team-info-row">
        <span className="team-info-label">팀 코드</span>
        <strong className="team-info-value team-code">{shown}</strong>
      </div>
      <StatusLine status={status} />
      {status.message && <div className="sync-message">{status.message}</div>}
      <p className="muted backup-desc">이 코드를 아는 사람은 팀 데이터를 보고 바꿀 수 있어요. 팀원에게만 보내주세요.</p>
      {/* 맞추기는 자동(실시간 알림 + 15초마다 + 인터넷 다시 연결될 때)이라 따로 버튼을 두지 않는다 */}
      <div className="row-actions">
        <button className="btn btn-kakao" onClick={shareKakao}>카카오톡으로 초대하기</button>
        <button className="btn btn-outline" onClick={share}>초대 링크 보내기</button>
      </div>
    </>
  );
}

// 처음 화면(Welcome)에서도 같은 팀 만들기 / 팀 코드로 참여를 쓴다.
// adding: 이미 팀을 쓰는 중에 다른 팀을 하나 더 넣을 때 (지금 팀은 목록에 남는다)
export function NoTeam({ initialCode, adding, onDone, onCancel }) {
  const state = useAppState();
  const { team } = useSync();
  const { toast, warn } = useUI();
  const [mode, setMode] = useState(initialCode ? 'join' : null); // 'create' | 'join'
  const [name, setName] = useState('');
  const [code, setCode] = useState(initialCode ? formatCode(initialCode) : '');
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState(null); // {code, row}

  const create = async () => {
    if (!name.trim()) { warn('팀 이름을 적어 주세요.'); return; }
    setBusy(true);
    try {
      await createTeam(name.trim());
      toast('팀을 만들었어요. 팀 코드를 팀원에게 보내주세요.');
      if (onDone) onDone();
    } catch (e) {
      warn(e.friendly ? e.message : '팀을 만들지 못했어요. 인터넷 연결을 확인해 주세요.');
    } finally {
      setBusy(false);
    }
  };

  const check = async () => {
    const c = cleanCode(code);
    if (c.length < 10) { warn('팀 코드 12자리를 적어 주세요.'); return; }
    setBusy(true);
    try {
      const row = await previewTeam(c);
      if (!row) warn('그 코드의 팀이 없어요. 코드를 다시 확인해 주세요.');
      else setPreview({ code: c, row });
    } catch (e) {
      warn('팀을 확인하지 못했어요. 인터넷 연결을 확인해 주세요.');
    } finally {
      setBusy(false);
    }
  };

  // 초대 링크로 들어왔으면 바로 팀을 확인해서 '참여하기'만 누르면 되게 한다.
  useEffect(() => { if (initialCode) check(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const join = async () => {
    try {
      // 이미 다른 팀을 쓰는 중이면 그 팀 변경을 먼저 올리고 넘어간다.
      if (team) await switchTeam(preview.code);
      else joinTeam(preview.code, preview.row);
      toast(`"${previewName(preview.row)}" 팀에 참여했어요.`);
      if (onDone) onDone();
    } catch (e) {
      warn(e.friendly ? e.message : '팀에 참여하지 못했어요. 인터넷 연결을 확인해 주세요.');
    }
  };

  if (preview) {
    const s = preview.row.state;
    return (
      <div className="backup-confirm">
        <div className="backup-confirm-title">"{previewName(preview.row)}" 팀에 참여할까요?</div>
        <div>회원 {s.players.length}명 · 오늘 경기 {s.games.length}개 · 지난 모임 {(s.sessionHistory || []).length}개</div>
        {team ? (
          <div>회원 명단과 기록은 이 팀 것으로 바뀌어요. {team.name}은 내 팀 목록에 남아요.</div>
        ) : (
          <div>참여하면 이 기기의 데이터는 <b>팀 데이터로 바뀌어요.</b> (지금 이 기기: 회원 {state.players.length}명 · 경기 {state.games.length}개)</div>
        )}
        <div className="row-actions" style={{ marginTop: 10 }}>
          <button className="btn btn-ghost" onClick={() => setPreview(null)}>취소</button>
          <button className="btn btn-danger" onClick={join}>참여하기</button>
        </div>
      </div>
    );
  }

  return (
    <>
      {adding ? (
        <p className="muted backup-desc">팀 코드로 들어가거나, 빈 명단으로 새 팀을 만들어요.</p>
      ) : <p className="muted backup-desc">팀을 만들면 이 기기의 데이터가 팀 데이터가 되고, 팀 코드로 참여한 기기끼리 경기·회원·콕 기록이 자동으로 맞춰져요. 인터넷이 없을 때 바꾼 내용은 연결되면 올라가요.</p>}
      {mode === 'create' ? (
        <div className="team-form">
          <input type="text" placeholder="팀 이름 (예: 신도림 배드민턴)" value={name} onChange={e => setName(e.target.value)} autoFocus maxLength={20} />
          <div className="row-actions">
            <button className="btn btn-ghost" onClick={() => setMode(null)}>취소</button>
            <button className="btn btn-primary" disabled={busy} onClick={create}>{busy ? '만드는 중…' : adding ? '새 팀 만들기' : '이 기기 데이터로 팀 만들기'}</button>
          </div>
        </div>
      ) : mode === 'join' ? (
        <div className="team-form">
          <input type="text" placeholder="팀 코드 (예: ABCD-EFGH-JKLM)" value={code} onChange={e => setCode(e.target.value)} autoFocus autoCapitalize="characters" />
          <div className="row-actions">
            <button className="btn btn-ghost" onClick={() => setMode(null)}>취소</button>
            <button className="btn btn-primary" disabled={busy} onClick={check}>{busy ? '확인 중…' : '팀 확인'}</button>
          </div>
        </div>
      ) : (
        <div className="row-actions">
          {adding && <button className="btn btn-ghost" onClick={onCancel}>취소</button>}
          <button className="btn btn-primary" onClick={() => setMode('create')}>팀 만들기</button>
          <button className="btn btn-outline" onClick={() => setMode('join')}>팀 코드로 참여</button>
        </div>
      )}
    </>
  );
}

// 글자 크기: 이 폰에서만 바뀐다. (다른 사람 폰은 그대로)
export function FontSizeSetting() {
  const [scale, setScale] = useState(readFontScale);
  const pick = v => { setScale(v); saveFontScale(v); };
  return (
    <div className="font-size-setting">
      <h2>글자 크기</h2>
      <div className="pill-toggle">
        {FONT_SIZES.map(([v, label]) => <button key={v} type="button" className={scale === v ? 'on' : ''} onClick={() => pick(v)}>{label}</button>)}
      </div>
    </div>
  );
}

// 팀 삭제: 실수로 누르지 않게 설정 화면 맨 아래에 작게 둔다.
// 되돌릴 수 없고 팀원 모두에게 영향이 가니 두 번 묻는다.
export function DeleteTeam() {
  const { team } = useSync();
  const { warn, ask } = useUI();
  if (!team) return null;
  const removeTeam = async () => {
    if (!(await ask('서버에 있는 회원 명단과 지난 모임 기록이 모두 지워지고, 이 팀 코드로는 아무도 들어올 수 없어요. 지우기 전에 위 "백업 파일 만들기"로 저장해 두세요.', { title: `"${team.name}" 팀을 삭제할까요?`, ok: '다음', danger: true }))) return;
    if (!(await ask('지운 팀은 되돌릴 수 없어요. 팀원들 폰에서도 더 이상 맞춰지지 않아요.', { title: '정말 삭제할까요?', ok: '팀 삭제', danger: true }))) return;
    try {
      await deleteTeamAndClear();
    } catch (e) {
      warn(e.friendly ? e.message : '팀을 삭제하지 못했어요. 인터넷 연결을 확인해 주세요.');
    }
  };
  return (
    <div className="team-delete">
      <button type="button" onClick={removeTeam}>팀 삭제</button>
    </div>
  );
}

export default function TeamCard() {
  const { team, status } = useSync();
  return (
    <div className="card">
      <h2>팀 공유</h2>
      {team ? <JoinedTeam team={team} status={status} /> : <NoTeam />}
    </div>
  );
}
