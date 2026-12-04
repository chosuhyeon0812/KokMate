/* 팀 링크 고치기 창: 링크 여러 개를 한 창에서 추가 · 고치기 · 지우기 · 순서 바꾸기 */
import { useRef, useState } from 'react';
import { useAppState } from '../store';
import { useUI } from '../ui';
import * as actions from '../actions';
import useDragReorder from '../lib/useDragReorder';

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

export default function TeamLinkModal() {
  const state = useAppState();
  const { toast, warn, closeModal } = useUI();
  // 줄마다 key(k)를 붙여서, 순서를 바꿔도 화면이 줄을 헷갈리지 않게 한다. 저장할 땐 뺀다.
  const nextKey = useRef(0);
  const blank = () => ({ id: null, title: '', url: '', k: nextKey.current++ });
  const [links, setLinks] = useState(() => {
    const saved = (state.teamLinks || []).map(l => ({ ...l, k: nextKey.current++ }));
    return saved.length ? saved : [blank()];
  });
  const setAt = (i, key, v) => setLinks(ls => ls.map((l, j) => (j === i ? { ...l, [key]: v } : l)));
  const removeAt = i => setLinks(ls => ls.filter((_, j) => j !== i));
  // 왼쪽 ≡ 손잡이를 위아래로 끌어서 순서 바꾸기
  const { listRef, dragKey, rowRef, handleProps } = useDragReorder(links, setLinks);

  const save = () => {
    // 이름도 주소도 없는 줄은 빼고 저장한다.
    const filled = links.filter(l => l.title.trim() || l.url.trim());
    const out = [];
    for (const l of filled) {
      const href = normalizeUrl(l.url);
      if (!href) { warn(`"${l.title.trim() || l.url.trim()}" 주소를 확인해 주세요. (예: open.kakao.com/o/...)`); return; }
      out.push({ id: l.id, title: l.title.trim() || new URL(href).hostname, url: href });
    }
    actions.saveTeamLinks(out);
    toast('팀 링크를 저장했어요.');
    closeModal();
  };

  return (
    <>
      <h3 className="strong-title">팀 링크</h3>
      <div className="form-grid">
        <div className="link-edit-list" ref={listRef}>
          {links.map((l, i) => (
            <div key={l.k} ref={rowRef(l.k)} className={`link-edit-row${dragKey === l.k ? ' dragging' : ''}`}>
              {links.length > 1 && (
                <span className="meeting-time-handle" role="button" aria-label={`링크 ${i + 1} 순서 바꾸기 (위아래로 끌기)`} {...handleProps(l.k)}>≡</span>
              )}
              <div className="link-edit-fields">
                <input type="text" value={l.title} onChange={e => setAt(i, 'title', e.target.value)} maxLength={20} aria-label={`링크 ${i + 1} 이름`}
                  placeholder="이름 (예: 오픈채팅방)" />
                <input type="url" inputMode="url" value={l.url} onChange={e => setAt(i, 'url', e.target.value)} aria-label={`링크 ${i + 1} 주소`}
                  placeholder="주소 (예: open.kakao.com/o/...)" autoCapitalize="off" autoCorrect="off" />
              </div>
              <button type="button" className="meeting-time-del" aria-label={`링크 ${i + 1} 지우기`} onClick={() => removeAt(i)}>✕</button>
            </div>
          ))}
          {links.length < 10 && <button type="button" className="meeting-time-add" onClick={() => setLinks(ls => [...ls, blank()])}>+ 링크 추가</button>}
        </div>
      </div>
      <div className="modal-actions">
        <button className="btn btn-ghost" onClick={closeModal}>취소</button>
        <button className="btn btn-primary" onClick={save}>저장</button>
      </div>
    </>
  );
}
