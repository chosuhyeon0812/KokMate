import { useAppState } from '../store';
import { useUI } from '../ui';
import * as actions from '../actions';
import { EmptyHint } from './cards';

// 지난 모임을 종료하지 않고 날짜가 바뀌었을 때의 안내. 남은 경기는 매칭에서 끝내야 해서 홈과 매칭 양쪽에 보여준다.
export default function StaleNotice() {
  const state = useAppState();
  const { toast, warn } = useUI();
  if (!actions.isSessionStale(state)) return null;
  const save = () => {
    const live = actions.liveCourts(state);
    if (live.length) { warn(`${live.join(', ')}번 코트가 아직 경기 중이에요. 먼저 경기를 종료하거나 취소한 뒤 모임을 종료해 주세요.`); return; }
    const label = actions.staleSessionLabel(state);
    if (actions.endStaleSession()) toast(`${label} 모임 기록을 저장했어요.`);
  };
  return (
    <EmptyHint style={{ borderColor: 'var(--danger)', background: 'var(--danger-pale)', color: 'var(--danger)', marginBottom: 10, wordBreak: 'keep-all' }}>
      {actions.staleSessionLabel(state)} 모임이 아직 종료되지 않았어요.
      <button className="btn btn-danger-outline btn-sm" style={{ display: 'block', margin: '8px auto 0' }} onClick={save}>지난 모임 저장</button>
    </EmptyHint>
  );
}
