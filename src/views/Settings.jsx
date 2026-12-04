/* 설정 화면 (홈 오른쪽 위 ⚙️): 글자 크기, 백업 파일 만들기·불러오기, 팀 삭제. 팀 공유는 팀 정보 화면(🚩)으로 옮김 */
import { FontSizeSetting, DeleteTeam } from '../components/TeamCard';
import { syncEnabled } from '../lib/sync';
import Backup from './Backup';

export default function Settings() {
  return (
    <>
      <div className="card">
        <FontSizeSetting />
      </div>
      <Backup />
      {syncEnabled && <DeleteTeam />}
    </>
  );
}
