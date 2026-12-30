/* 사용법: 모임 날 순서 4단계만 크게 보여주고, 나머지는 주제별로 묶어 눌러서 펼쳐 보게 한다.
   설명은 한 줄씩 짧게. */
// 줄 안의 **글자**는 진하게 보여준다.
function Line({ text }) {
  return text.split(/\*\*(.+?)\*\*/).map((part, i) => (i % 2 ? <b key={i}>{part}</b> : part));
}

const STEPS = [
  { icon: '👋', title: '참석자 고르기', lines: ['홈의 **"참석자 선택"**에서 온 사람만 눌러요'] },
  { icon: '🏟', title: '코트 등록', lines: ['"매칭" → 코트 현황 **"+ 추가"**를 누르고 번호를 적어요'] },
  { icon: '🛠', title: '경기 만들기', lines: ['빈 코트 **"경기 만들기"** → 4명 고르고 **"경기 시작"**', '**✨**를 누르면 추천해 줘요'] },
  { icon: '🏁', title: '경기 끝나면', lines: ['코트 카드 오른쪽 위 **"종료"**'] },
];

const MORE = [
  {
    group: '모임 중',
    items: [
      { icon: '🙋', title: '누구를 넣을까?', lines: ['"대기 중"은 **경기 적고 오래 쉰 사람**이 앞에 와요', '20분 넘게 쉬면 쉰 시간이 **주황색**', '파란 칸 남자, 분홍 칸 여자'] },
      { icon: '✨', title: '추천 · 단식', lines: ['경기 만들기 창 **✨** → 빈 칸을 채워줘요', '한 번 더 누르면 **다음 추천**', '위쪽 **"단식"**을 누르면 2명'] },
      { icon: '🕒', title: '대기 코트', lines: ['코트가 다 차면 대기 코트 **"+ 추가"**로 다음 경기를 미리 정해요', '코트가 비면 **"○번 코트에서 시작"**'] },
      { icon: '😴', title: '휴식', lines: ['"대기 중"에서 **이름을 누르면 휴식**', '회색 휴식 칸을 누르면 **복귀**'] },
      { icon: '🔁', title: '한 게임 더 · 되돌리기', lines: ['코트 번호 옆 **"⋯"** → **"같은 멤버로 한 게임 더"**', '잘못 눌렀으면 아래 **"되돌리기"**'] },
      { icon: '🏸', title: '콕 관리', lines: ['"셔틀콕" 화면에서 낸 사람은 "−"를 눌러 **"✓"**로'] },
    ],
  },
  {
    group: '회원',
    items: [
      { icon: '👥', title: '회원 추가 · 수정', lines: ['"회원" → 오른쪽 위 **"+ 추가"**', '**회원을 누르면** 이름·성별·급수·역할 수정'] },
      { icon: '🎫', title: '게스트 · 외부', lines: ['그날만 오는 사람은 역할을 **"게스트"**로 → 모임 끝나면 명단에서 빠져요', '회원 아닌 사람과 칠 땐 노란 **"외부"** 칸 → 경기 수는 우리 사람만 올라요'] },
    ],
  },
  {
    group: '모임 끝 · 기록',
    items: [
      { icon: '🌙', title: '모임 종료', lines: ['홈의 **"모임 종료"** → 오늘 기록 저장', '진행 중인 경기를 **모두 종료하거나 취소해야** 누를 수 있어요', '끝난 경기가 없으면 **참석자 · 코트만 비워요**', '깜빡하면 **다음 날 앱을 열 때 물어봐요**'] },
      { icon: '🏆', title: '기록 보기', lines: ['"기록" 화면: 오늘 · 지난 모임(달력) · 누적 출석', '**"공유"**를 누르면 순위표 사진을 카톡으로'] },
    ],
  },
  {
    group: '팀 정보 (홈 🚩) · 설정 (홈 ⚙️)',
    items: [
      { icon: '🤝', title: '팀 공유', lines: ['**"카카오톡으로 초대하기"**로 운영진을 초대해요', '같은 팀 폰끼리 **자동으로 맞춰져요**', '모임이 여러 개면 홈 위 **팀 이름**을 눌러 변경'] },
      { icon: '📍', title: '모임 안내', lines: ['주로 모이는 **시간 · 장소 · 회비** 등을 적어 둬요', '장소를 누르면 **지도**가 열려요'] },
      { icon: '🔗', title: '팀 링크', lines: ['**오픈채팅방 · 당근 모임** 주소를 넣어 두면', '팀원 모두 **눌러서 바로 들어가요**'] },
      { icon: '💾', title: '백업', lines: ['가끔 **"백업 파일 만들기"**', '폰을 바꾸면 **"백업 불러오기"**'] },
    ],
  },
];

export default function Help() {
  return (
    <>
      <div className="card">
        <h2>❓ 모임 날 이렇게 쓰세요</h2>
        <ol className="help-steps">
          {STEPS.map((s, i) => (
            <li key={s.title} className="help-step">
              <span className="help-num">{i + 1}</span>
              <div>
                <div className="help-step-title">{s.icon} {s.title}</div>
                {s.lines.map(l => <div key={l} className="help-step-line"><Line text={l} /></div>)}
              </div>
            </li>
          ))}
        </ol>
      </div>
      <div className="card">
        <h2>💡 더 알아보기</h2>
        {MORE.map(g => (
          <section key={g.group} className="help-group">
            <h3 className="help-group-title">{g.group}</h3>
            {g.items.map(m => (
              <details key={m.title} className="help-more">
                <summary>{m.icon} {m.title}</summary>
                <ul>{m.lines.map(l => <li key={l}><Line text={l} /></li>)}</ul>
              </details>
            ))}
          </section>
        ))}
      </div>
    </>
  );
}
