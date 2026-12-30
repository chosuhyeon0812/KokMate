import StaleNotice from '../components/StaleNotice';
import Courts from './Courts';

// 매칭 화면. 참석자 선택 · 모임 종료는 홈(Menu)의 오늘의 메이트 카드에 있다.
export default function Home() {
  return (
    <>
      <StaleNotice />
      <Courts />
    </>
  );
}
