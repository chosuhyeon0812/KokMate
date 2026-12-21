/* 회원 추가/수정 모달. 수정일 때는 삭제도 할 수 있다. */
import { useState } from 'react';
import { useAppState } from '../store';
import { useUI } from '../ui';
import * as actions from '../actions';
import { LEVEL_OPTIONS, ROLE_OPTIONS, roleOf, sortByName } from '../lib/utils';
import AttendStamps from '../components/AttendStamps';
import { GuestTag, nameFit } from '../components/cards';
import { playerById, playingPlayerIds, waitingPlayerIds, partnersOf } from '../lib/selectors';

export default function PlayerFormModal({ playerId }) {
  const state = useAppState();
  const { toast, warn, closeModal, ask } = useUI();
  const player = playerId ? playerById(state, playerId) : null;
  const [name, setName] = useState(player ? player.name : '');
  const [gender, setGender] = useState(player ? player.gender : 'M');
  const [level, setLevel] = useState(player ? player.level : 'A');
  const [role, setRole] = useState(player ? roleOf(player) : 'member');
  // 대회 파트너 (여러 명 가능). 저장하면 상대 쪽 목록에도 같이 들어간다.
  const [partners, setPartners] = useState(() => partnersOf(state, player).map(p => p.id));
  const [tab, setTab] = useState('edit'); // 수정할 때만: 'edit' 회원 수정 | 'stamps' 출석부
  // '＋ 추가'를 누르면 같은 창 안에서 참석자 선택처럼 큰 칸으로 파트너를 고른다. 완료하면 수정 화면으로 돌아온다.
  const [pickingPartners, setPickingPartners] = useState(false);
  const [partnerGender, setPartnerGender] = useState(player && player.gender === 'F' ? 'F' : 'M');
  // 같은 이름(띄어쓰기 무시)인 다른 회원. 동명이인일 수도 있어서 막지는 않고 알려만 준다.
  const sameName = state.players.find(p => p.id !== playerId && name.trim() && p.name.replace(/\s/g, '') === name.replace(/\s/g, ''));
  if (playerId && !player) return null;

  const save = () => {
    if (!name.trim()) { warn('이름을 적어 주세요.'); return; }
    actions.savePlayer(player ? player.id : null, { name: name.trim(), gender, level, role, partners });
    closeModal();
    toast('저장했어요.');
  };

  const remove = async () => {
    if (playingPlayerIds(state).has(player.id)) { warn('지금 경기 중인 선수는 삭제할 수 없어요. 경기가 끝난 뒤 삭제해 주세요.'); return; }
    if (waitingPlayerIds(state).has(player.id)) { warn('대기 코트에 들어가 있는 선수는 삭제할 수 없어요. 대기 코트에서 먼저 빼 주세요.'); return; }
    if (!(await ask('지난 경기 기록에 나온 이름은 그대로 남아요.', { title: `${player.name} 님을 삭제할까요?`, ok: '삭제', danger: true }))) return;
    actions.deletePlayer(player.id);
    closeModal();
    toast('삭제했어요.');
  };

  if (pickingPartners) {
    const others = sortByName(state.players.filter(p => p.id !== playerId));
    const ofGender = g => others.filter(p => (p.gender === 'M' ? 'M' : 'F') === g);
    const togglePartner = id => setPartners(list => (list.includes(id) ? list.filter(x => x !== id) : list.concat(id)));
    return (
      <>
        <h3>{name.trim() || '새 회원'} 님의 대회 파트너 <span className="muted" style={{ fontSize: '.85rem', fontWeight: 700 }}>{partners.length}명</span></h3>
        <div className="gender-seg">
          {[['F', '여자'], ['M', '남자']].map(([g, label]) => (
            <button key={g} type="button" className={`${g === 'M' ? 'male' : 'female'}${partnerGender === g ? ' on' : ''}`} onClick={() => setPartnerGender(g)}>
              <span className="gender-dot" />{label}
              <span className="gender-count">{ofGender(g).filter(p => partners.includes(p.id)).length}<small>/{ofGender(g).length}</small></span>
            </button>
          ))}
        </div>
        <div className="player-grid attend-grid">
          {ofGender(partnerGender).map(p => {
            const on = partners.includes(p.id);
            return (
              <button key={p.id} type="button" aria-pressed={on} className={`player-tile ${p.gender === 'M' ? 'male' : 'female'}${on ? ' selected' : ''}`} style={nameFit(p)} onClick={() => togglePartner(p.id)}>
                {on && <span className="attend-check">✓</span>}
                <span className="tile-name">{p.name} <span className="tile-level">/ {p.level}</span><GuestTag player={p} /></span>
              </button>
            );
          })}
        </div>
        <div className="modal-actions">
          <button className="btn btn-primary" onClick={() => setPickingPartners(false)}>완료</button>
        </div>
      </>
    );
  }

  return (
    <>
      <h3 className={player ? 'edit-title' : ''}>{player ? `${player.name} 님` : '회원 추가'}</h3>
      {player && (
        <div className="line-tabs" role="tablist">
          <button role="tab" aria-selected={tab === 'edit'} className={tab === 'edit' ? 'on' : ''} onClick={() => setTab('edit')}>회원 수정</button>
          <button role="tab" aria-selected={tab === 'stamps'} className={tab === 'stamps' ? 'on' : ''} onClick={() => setTab('stamps')}>출석부</button>
        </div>
      )}
      {player && tab === 'stamps' ? (
        <>
          <AttendStamps state={state} playerId={player.id} />
          <div className="modal-actions"><button className="btn btn-ghost" onClick={closeModal}>닫기</button></div>
        </>
      ) : (<>
      <div className={player ? 'form-grid edit-form' : 'form-grid'}>
        <label>이름 <input type="text" autoFocus={!player} value={name} onChange={e => setName(e.target.value)} placeholder="이름 입력" />
          {sameName && <span className="field-warn">⚠ {sameName.name} 님이 이미 있어요 ({sameName.gender === 'M' ? '남성' : '여성'} / {sameName.level})</span>}
        </label>
        <label>성별
          <select value={gender} onChange={e => setGender(e.target.value)}>
            <option value="M">남성</option>
            <option value="F">여성</option>
          </select>
        </label>
        <label>급수
          <select value={level} onChange={e => setLevel(e.target.value)}>
            {LEVEL_OPTIONS.map(l => <option key={l} value={l}>{l}</option>)}
          </select>
        </label>
        <label>역할
          <select value={role} onChange={e => setRole(e.target.value)}>
            {ROLE_OPTIONS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
        </label>
        {role === 'guest' && <span className="field-note">모임 종료 시 명단에서 빠져요 (기록은 남음). 자주 오면 일반 회원으로!</span>}
        <div className="partner-field">
          <span className="partner-label">대회 파트너</span>
          <div className="partner-chips">
            {partners.map(id => {
              const p = playerById(state, id);
              return p && (
                <span key={id} className="partner-chip">{p.name}
                  <button type="button" aria-label={`${p.name} 파트너에서 빼기`} onClick={() => setPartners(list => list.filter(x => x !== id))}>✕</button>
                </span>
              );
            })}
            <button type="button" className="partner-add" onClick={() => setPickingPartners(true)}>＋ 추가</button>
          </div>
        </div>
      </div>
      <div className="modal-actions">
        {player && <button className="btn btn-danger-outline" style={{ marginRight: 'auto' }} onClick={remove}>삭제</button>}
        <button className="btn btn-ghost" onClick={closeModal}>취소</button>
        <button className="btn btn-primary" onClick={save}>{player ? '저장' : '추가'}</button>
      </div>
      </>)}
    </>
  );
}
