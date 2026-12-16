/* 처음 여는 기기에서 보이는 화면: 팀 만들기 / 팀 코드로 참여 / 이 기기에서만 쓰기.
   예전부터 쓰던 기기(저장된 데이터가 있는 기기)나 팀에 들어간 기기에서는 보이지 않는다.
   '튜토리얼' 버튼을 누르면 옆으로 넘기는 설명 카드 3장을 보여준다. */
import { useRef, useState } from 'react';
import logo from '../assets/logo.svg';
import { NoTeam } from '../components/TeamCard';
import Icon from '../components/Icons';

const SLIDES = [
  {
    icon: 'court', title: '콕메이트는요',
    body: <>배드민턴 모임의 <b>경기 짜기</b>를 도와줘요. 오늘 온 사람을 고르고 코트마다 4명씩 넣으면, 경기 수 · 대기 시간 · 기록이 알아서 쌓여요.</>,
  },
  {
    icon: 'team', title: '모임 하나 = 팀 하나',
    body: <>모임장이 <b>팀</b>을 만들면 <b>12자리 팀 코드</b>가 생겨요. 같은 팀 코드로 들어온 폰끼리 회원 명단과 기록을 같이 봐요.</>,
  },
  {
    icon: 'players', title: '이렇게 시작해요',
    body: (
      <ul className="tutorial-list">
        <li><b>모임장이라면</b> → 팀 만들기</li>
        <li><b>회원이라면</b> → 받은 초대 링크를 누르거나 팀 코드로 참여</li>
        <li><b>일단 써 보려면</b> → 팀 없이 이 기기에서만 쓰기</li>
      </ul>
    ),
  },
];

function Tutorial({ onDone }) {
  const track = useRef(null);
  const [index, setIndex] = useState(0);
  const last = index === SLIDES.length - 1;
  // 손가락으로 넘기면 스크롤 위치로, 버튼을 누르면 그 장으로 스크롤해서 같은 줄을 쓴다.
  const onScroll = () => { const t = track.current; if (t) setIndex(Math.round(t.scrollLeft / t.clientWidth)); };
  const go = i => { const t = track.current; if (t) t.scrollTo({ left: i * t.clientWidth, behavior: 'smooth' }); };

  return (
    <div className="card welcome-card tutorial">
      <button type="button" className="tutorial-skip" onClick={onDone}>건너뛰기</button>
      <div className="tutorial-track" ref={track} onScroll={onScroll}>
        {SLIDES.map((s, i) => (
          <section key={s.title} className="tutorial-slide" aria-hidden={i !== index}>
            <span className="tutorial-icon" aria-hidden="true"><Icon name={s.icon} size={40} /></span>
            <h2 className="welcome-title">{s.title}</h2>
            <div className="welcome-desc">{s.body}</div>
          </section>
        ))}
      </div>
      <div className="tutorial-dots" aria-label={`${SLIDES.length}장 중 ${index + 1}장`}>
        {SLIDES.map((s, i) => <button key={s.title} type="button" className={`tutorial-dot${i === index ? ' on' : ''}`} aria-label={`${i + 1}장`} onClick={() => go(i)} />)}
      </div>
      <button type="button" className="btn btn-primary tutorial-next" onClick={() => (last ? onDone() : go(index + 1))}>{last ? '시작하기' : '다음'}</button>
    </div>
  );
}

export default function Welcome({ onSkip, initialCode }) {
  // 처음엔 팀 고르는 화면부터. 튜토리얼 카드는 '튜토리얼' 버튼을 눌렀을 때만 보여준다.
  const [showTutorial, setShowTutorial] = useState(false);
  if (showTutorial) return <main className="welcome"><Tutorial onDone={() => setShowTutorial(false)} /></main>;
  return (
    <main className="welcome">
      <div className="card welcome-card">
        <img src={logo} alt="" className="welcome-logo" />
        <h2 className="welcome-title">콕메이트</h2>
        {initialCode ? (
          <p className="welcome-desc">초대받은 팀 코드가 들어가 있어요.<br />팀을 확인하고 <b>참여하기</b>를 누르세요.</p>
        ) : (
          <p className="welcome-desc">모임장은 <b>팀 만들기</b>, 회원은 <b>팀 코드로 참여</b></p>
        )}
        {/* 팀 만들기 위 노란 '튜토리얼' 버튼(팀 만들기와 같은 네모): 넘기는 설명 카드를 다시 본다 */}
        <button type="button" className="btn tutorial-again" onClick={() => setShowTutorial(true)}>튜토리얼</button>
        <NoTeam initialCode={initialCode} />
        <button type="button" className="welcome-skip" onClick={onSkip}>{initialCode ? '참여하지 않고 닫기' : '팀 없이 이 기기에서만 쓰기'}</button>
      </div>
    </main>
  );
}
