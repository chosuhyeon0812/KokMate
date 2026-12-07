/* 설정 화면 (홈 오른쪽 위 ⚙️): 글자 크기, 출석 2회 요일, 백업 파일 만들기·불러오기, 팀 삭제. 팀 공유는 팀 정보 화면(🚩)으로 옮김 */
import { FontSizeSetting, DeleteTeam } from '../components/TeamCard';
import { syncEnabled } from '../lib/sync';
import Backup from './Backup';
import { useAppState } from '../store';
import * as actions from '../actions';

// 월요일부터 보여준다. 숫자는 Date.getDay() 값 (0 = 일요일)
const WEEK = [[1, '월'], [2, '화'], [3, '수'], [4, '목'], [5, '금'], [6, '토'], [0, '일']];

// 하루에 1 · 2부가 열리는 요일을 고르면, 그날 지난 모임 기록에 출석 2회 칸이 생긴다.
function TwiceDaysSetting() {
  const days = useAppState().settings.twiceDays || [];
  return (
    <div className="font-size-setting">
      <h2>출석 2회 요일</h2>
      <p className="muted backup-desc" style={{ margin: 0 }}>1부 · 2부가 있는 요일을 고르면, 지난 모임에서 출석을 2회로 체크할 수 있어요.</p>
      <div className="pill-toggle">
        {WEEK.map(([v, label]) => <button key={v} type="button" className={days.includes(v) ? 'on' : ''} aria-pressed={days.includes(v)} onClick={() => actions.toggleTwiceDay(v)}>{label}</button>)}
      </div>
    </div>
  );
}

export default function Settings() {
  return (
    <>
      <div className="card">
        <FontSizeSetting />
      </div>
      <div className="card">
        <TwiceDaysSetting />
      </div>
      <Backup />
      {syncEnabled && <DeleteTeam />}
    </>
  );
}
