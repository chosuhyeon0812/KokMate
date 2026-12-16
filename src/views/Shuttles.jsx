import { useState } from 'react';
import { useAppState } from '../store';
import { useUI } from '../ui';
import * as actions from '../actions';
import { sortByName, dateLabel } from '../lib/utils';
import { EmptyHint, InfoTip } from '../components/cards';
import PlayerFormModal from '../modals/PlayerFormModal';

export default function Shuttles() {
  const state = useAppState();
  const { toast, ask, openModal } = useUI();
  // 콕은 그날 경기에 쓰는 거라 오늘 참석자만 보여준다. (휴식 중이어도 참석자면 포함)
  const players = sortByName(state.players.filter(p => p.active));
  const doneCount = players.filter(p => p.shuttleDone).length;

  const reset = async () => {
    if (!(await ask('모든 사람의 콕 제출 표시와 비고가 지워져요.', { title: '콕 제출 상태를 초기화할까요?', ok: '초기화', danger: true }))) return;
    actions.resetShuttles();
    toast('콕 제출 상태를 초기화했어요.');
  };

  return (
    <div className="card">
      <div className="section-row">
        <h2 className="mb0">콕 관리</h2>
        <button type="button" className="quiet-pill" onClick={reset}>전체 초기화</button>
      </div>
      {players.length === 0 ? <EmptyHint>"매칭" 화면에서 오늘 참석자를 먼저 선택하세요.</EmptyHint> : (
        <>
          <div className="summary-grid">
            <div className="summary-box"><div className="num">{doneCount} / {players.length}</div><div className="lbl">콕 제출</div></div>
          </div>
          <div style={{ overflowX: 'auto' }}>
            <table className="shuttle-table">
              <thead><tr><th>이름</th><th>콕</th><th>비고<InfoTip align="right">예: 게스트 현금, 계좌 입금</InfoTip></th></tr></thead>
              <tbody>
                {players.map(p => (
                  <tr key={p.id}>
                    {/* 이름을 누르면 참가자 탭과 같은 수정 창 (콕 버튼·비고 칸은 따로 눌리게 이름 칸만) */}
                    <td className="name-edit" onClick={() => openModal(<PlayerFormModal playerId={p.id} />)}><span className={`gender-dot ${p.gender === 'M' ? 'male' : 'female'}`} />{p.name}</td>
                    <td>
                      <button className={`shuttle-toggle${p.shuttleDone ? ' on' : ''}`} aria-pressed={p.shuttleDone} aria-label={`${p.name} 콕 ${p.shuttleDone ? '제출함' : '아직 안 냄'}`} onClick={() => actions.toggleShuttle(p.id)}>
                        {p.shuttleDone ? '✓' : '−'}
                      </button>
                    </td>
                    <td>
                      <input className="shuttle-note" type="text" aria-label={`${p.name} 비고`}
                        value={p.shuttleNote || ''} onChange={e => actions.setShuttleNote(p.id, e.target.value)} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
      <PastNotes history={state.sessionHistory} />
    </div>
  );
}

// 지난 모임의 콕 비고. 비고가 있던 모임만 ‹ › 로 넘겨 본다. (모임 종료할 때 기록에 같이 저장됨)
function PastNotes({ history }) {
  const withNotes = [...history].filter(s => s.shuttleNotes?.length).sort((a, b) => b.date.localeCompare(a.date) || b.endedAt - a.endedAt);
  const [index, setIndex] = useState(0);
  const i = Math.min(index, withNotes.length - 1);
  const s = withNotes[i];
  return (
    // 평소엔 접어 두고, 제목을 누르면 퐁 튀어나오게. 저장된 비고가 없어도 칸은 늘 보여서 어디서 보는지 알 수 있게 한다.
    <details className="past-notes">
      <summary className="past-notes-title">지난 콕 비고</summary>
      {!s ? (
        <div className="past-notes-body"><EmptyHint>아직 저장된 비고가 없어요. 비고를 적고 "모임 종료"를 누르면 여기 남아요.</EmptyHint></div>
      ) : (
      <div className="past-notes-body">
        <div className="cal-head">
          <button type="button" className="cal-nav" aria-label="이전 모임" disabled={i >= withNotes.length - 1} onClick={() => setIndex(i + 1)}>‹</button>
          <div className="cal-title">{dateLabel(s.date)}</div>
          <button type="button" className="cal-nav" aria-label="다음 모임" disabled={i === 0} onClick={() => setIndex(i - 1)}>›</button>
        </div>
        <div className="history-memo">{s.shuttleNotes.map((n, k) => <div key={k}>• <b>{n.name}</b> · {n.note}</div>)}</div>
      </div>
      )}
    </details>
  );
}
