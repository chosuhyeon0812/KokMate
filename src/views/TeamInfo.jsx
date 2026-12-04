/* 팀 정보 화면 (홈 오른쪽 위 🚩): 모임 안내(시간·장소·메모) + 팀 링크(오픈채팅·당근 모임 등) + 팀 공유(팀 이름·코드·초대) */
import { useAppState } from '../store';
import { useUI } from '../ui';
import { syncEnabled } from '../lib/sync';
import TeamCard from '../components/TeamCard';
import { EmptyHint } from '../components/cards';
import TeamLinkModal, { linkIcon } from '../modals/TeamLinkModal';
import TeamMeetingModal from '../modals/TeamMeetingModal';
import * as actions from '../actions';
import { meetingTimes, meetingDayLabel, meetingClockRange } from '../actions';

// 회원들이 제일 많이 볼 것이라 맨 위. 장소를 누르면 카카오맵에서 찾아준다.
function TeamMeeting() {
  const state = useAppState();
  const { openModal } = useUI();
  const m = state.teamMeeting || {};
  const times = meetingTimes(m);
  const empty = !times.length && !m.place && !m.note;

  return (
    <div className="card">
      <div className="section-row">
        <h2 className="mb0">모임 안내</h2>
        <button type="button" className="quiet-pill" onClick={() => openModal(<TeamMeetingModal />)}>{empty ? '추가' : '수정'}</button>
      </div>
      {empty ? <EmptyHint>주로 모이는 시간, 장소, 회비 같은 걸 적어 두세요.</EmptyHint> : (
        <>
          {/* 시간 · 장소 · 메모를 칸마다 제목을 달아서 한눈에 */}
          {times.length > 0 && (
            <div className="meet-block">
              <div className="meet-head">시간</div>
              {times.map((t, i) => (
                <div key={i} className="meet-time">
                  <span className="meet-day">{meetingDayLabel(t)}</span>
                  <span className="meet-clock">{meetingClockRange(t)}</span>
                </div>
              ))}
            </div>
          )}
          {m.place && (
            <a className="meet-block clickable" href={`https://map.kakao.com/?q=${encodeURIComponent(m.place)}`} target="_blank" rel="noopener noreferrer">
              <div className="meet-head">장소<span className="meet-more">지도 ›</span></div>
              <div className="meet-value">{m.place}</div>
            </a>
          )}
          {m.note && (
            <div className="meet-block">
              <div className="meet-head">메모</div>
              <div className="meet-note">{m.note}</div>
            </div>
          )}
        </>
      )}
    </div>
  );
}

// 링크 줄을 누르면 새 창으로 열린다. 넣는 건 제목 옆 "추가", 지우는 건 줄 옆 "삭제".
function TeamLinks() {
  const state = useAppState();
  const { openModal, ask, toast } = useUI();
  const links = state.teamLinks || [];
  const remove = async l => {
    if (!(await ask(`"${l.title}" 링크가 팀원 모두의 폰에서 지워져요.`, { title: '링크를 지울까요?', ok: '삭제', danger: true }))) return;
    actions.deleteTeamLink(l.id);
    toast('링크를 지웠어요.');
  };

  return (
    <div className="card">
      <div className="section-row">
        <h2 className="mb0">팀 링크</h2>
        <button type="button" className="quiet-pill" onClick={() => openModal(<TeamLinkModal />)}>추가</button>
      </div>
      {links.length === 0 && <EmptyHint>오픈채팅방, 당근 모임처럼 팀원이 자주 들어가는 곳을 넣어 두세요.</EmptyHint>}
      {links.map(l => (
        <div key={l.id} className="team-link">
          <a className="team-link-open" href={l.url} target="_blank" rel="noopener noreferrer">
            <span className="team-link-ico" aria-hidden="true">{linkIcon(l.url)}</span>
            <strong className="team-link-title">{l.title}</strong>
            <span className="team-link-go" aria-hidden="true">›</span>
          </a>
          <button type="button" className="team-link-del" aria-label={`${l.title} 링크 삭제`} title="삭제" onClick={() => remove(l)}>✕</button>
        </div>
      ))}
    </div>
  );
}

export default function TeamInfo() {
  return (
    <>
      <TeamMeeting />
      <TeamLinks />
      {syncEnabled && <TeamCard />}
    </>
  );
}
