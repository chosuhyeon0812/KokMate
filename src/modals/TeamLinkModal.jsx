/* 팀 링크 추가/수정 창. 수정일 때는 삭제도 할 수 있다. */
import { useState } from 'react';
import { useAppState } from '../store';
import { useUI } from '../ui';
import * as actions from '../actions';

// 주소를 보고 앞에 붙일 그림을 고른다.
export function linkIcon(url) {
  if (/open\.kakao\.com/i.test(url)) return '💬';
  if (/daangn|karrot/i.test(url)) return '🥕';
  if (/band\.us/i.test(url)) return '🎵';
  if (/instagram/i.test(url)) return '📷';
  return '🔗';
}

// "open.kakao.com/..."처럼 앞부분 없이 적어도 열리게 https://를 붙인다. 웹 주소가 아니면 null.
export function normalizeUrl(raw) {
  const s = raw.trim();
  if (!s) return null;
  const withScheme = /^[a-z][a-z0-9+.-]*:/i.test(s) ? s : `https://${s}`;
  try {
    const u = new URL(withScheme);
    if ((u.protocol !== 'https:' && u.protocol !== 'http:') || !u.hostname.includes('.')) return null;
    return u.href;
  } catch (e) {
    return null;
  }
}

export default function TeamLinkModal({ linkId }) {
  const state = useAppState();
  const { toast, warn, closeModal, ask } = useUI();
  const link = linkId ? (state.teamLinks || []).find(l => l.id === linkId) : null;
  const [title, setTitle] = useState(link ? link.title : '');
  const [url, setUrl] = useState(link ? link.url : '');
  if (linkId && !link) return null;

  const save = () => {
    const href = normalizeUrl(url);
    if (!href) { warn('주소를 확인해 주세요. (예: open.kakao.com/o/...)'); return; }
    actions.saveTeamLink(link ? link.id : null, { title: title.trim() || new URL(href).hostname, url: href });
    toast(link ? '링크를 고쳤어요.' : '링크를 넣었어요.');
    closeModal();
  };

  const remove = async () => {
    if (!(await ask(`"${link.title}" 링크가 팀원 모두의 폰에서 지워져요.`, { title: '링크를 지울까요?', ok: '삭제', danger: true }))) return;
    actions.deleteTeamLink(link.id);
    toast('링크를 지웠어요.');
    closeModal();
  };

  return (
    <>
      <h3 className="strong-title">{link ? '링크 수정' : '링크 추가'}</h3>
      <div className="form-grid">
        <label>이름
          <input type="text" value={title} onChange={e => setTitle(e.target.value)} maxLength={20} placeholder="예: 오픈채팅방, 당근 모임" autoFocus={!link} />
        </label>
        <label>주소
          <input type="url" inputMode="url" value={url} onChange={e => setUrl(e.target.value)} placeholder="https://open.kakao.com/o/..." autoCapitalize="off" autoCorrect="off" />
        </label>
      </div>
      <div className="modal-actions">
        {link && <button className="btn btn-danger-outline" style={{ marginRight: 'auto' }} onClick={remove}>삭제</button>}
        <button className="btn btn-ghost" onClick={closeModal}>취소</button>
        <button className="btn btn-primary" onClick={save}>저장</button>
      </div>
    </>
  );
}
