/* 팀 정보 화면 (홈 오른쪽 위 👥): 팀 공유(팀 이름·코드·초대) + 팀 링크(오픈채팅·당근 모임 등) */
import { useAppState } from '../store';
import { useUI } from '../ui';
import { syncEnabled } from '../lib/sync';
import TeamCard from '../components/TeamCard';
import { EmptyHint } from '../components/cards';
import TeamLinkModal, { linkIcon } from '../modals/TeamLinkModal';

function TeamLinks() {
  const state = useAppState();
  const { openModal } = useUI();
  const links = state.teamLinks || [];
  const edit = id => openModal(<TeamLinkModal linkId={id} />);

  return (
    <div className="card">
      <h2>팀 링크</h2>
      {links.length === 0 && <EmptyHint>오픈채팅방, 당근 모임처럼 팀원이 자주 들어가는 곳을 넣어 두세요.</EmptyHint>}
      {links.map(l => (
        <div key={l.id} className="team-link">
          {/* 누르면 새 창으로 열린다 */}
          <a className="team-link-open" href={l.url} target="_blank" rel="noopener noreferrer">
            <span className="team-link-ico" aria-hidden="true">{linkIcon(l.url)}</span>
            <strong className="team-link-title">{l.title}</strong>
            <span className="team-link-go" aria-hidden="true">›</span>
          </a>
          <button type="button" className="team-link-edit" onClick={() => edit(l.id)}>수정</button>
        </div>
      ))}
      <button type="button" className="btn btn-outline" onClick={() => edit(null)}>+ 링크 추가</button>
    </div>
  );
}

export default function TeamInfo() {
  return (
    <>
      {syncEnabled && <TeamCard />}
      <TeamLinks />
    </>
  );
}
