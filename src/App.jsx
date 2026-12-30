import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { UIContext } from './ui';
import Home from './views/Home';
import Menu from './views/Menu';
import Players from './views/Players';
import Shuttles from './views/Shuttles';
import Records from './views/Records';
import Help from './views/Help';
import Settings from './views/Settings';
import TeamInfo from './views/TeamInfo';
import Welcome from './views/Welcome';
import { isFreshDevice, getState } from './store';
import { isSessionStale, endStaleSession, staleSessionLabel, liveCourts } from './actions';
import { syncEnabled, useSync, WELCOME_DONE_KEY, readInviteCode } from './lib/sync';
import Splash from './components/Splash';
import Icon from './components/Icons';
import ScrollTop from './components/ScrollTop';

// 홈 메뉴에서 각 화면으로 들어가고, 화면 맨 위 '‹ 홈'으로 돌아온다. (사용법은 홈의 ? 버튼)
// 모임 중에는 매칭·셔틀콕·기록·회원을 자주 오가서, 안쪽 화면 맨 아래 탭 줄(icon 있는 것)로 홈을 거치지 않고 바로 옮긴다.
// 탭 줄 맨 왼쪽은 '홈' 탭이라, 화면을 얼마나 내렸든 어느 안쪽 화면에서든 한 번에 홈으로 간다.
const VIEWS = [
  { key: 'menu', View: Menu },
  // title: 화면 맨 위 이름 = 맨 아래 탭 줄 이름. 탭 줄은 이 순서대로.
  { key: 'home', title: '매칭', icon: 'court', View: Home },
  { key: 'shuttles', title: '셔틀콕', icon: 'shuttles', View: Shuttles },
  { key: 'records', title: '기록', icon: 'records', View: Records },
  { key: 'players', title: '회원', icon: 'players', View: Players },
  { key: 'help', title: '사용법', View: Help },
  { key: 'settings', title: '설정', View: Settings },
  { key: 'team', title: '팀 정보', View: TeamInfo },
];
const NAV_VIEWS = VIEWS.filter(t => t.icon);
const viewIndex = key => VIEWS.findIndex(t => t.key === key);
const onSubPage = () => !!(window.history.state && window.history.state.page);

export default function App() {
  const [view, setViewRaw] = useState('menu'); // 앱을 열면 홈 메뉴부터
  // 휴대폰 앱처럼: 홈에서 들어갈 땐 화면이 오른쪽에서, 홈으로 돌아올 땐 왼쪽에서 밀려 들어온다.
  const navDir = useRef('fwd');
  const setView = useCallback(next => setViewRaw(cur => {
    if (next !== cur) navDir.current = viewIndex(next) > viewIndex(cur) ? 'fwd' : 'back';
    return next;
  }), []);
  useEffect(() => { window.scrollTo(0, 0); }, [view]);
  // 휴대폰 '뒤로' 버튼(뒤로 가기 몸짓)을 누르면 앱이 꺼지지 않고 홈으로 돌아오게 한다.
  useEffect(() => {
    if (view !== 'menu' && !onSubPage()) window.history.pushState({ page: true }, '');
  }, [view]);
  // 창(모달)을 열 때도 기록을 하나 쌓아서, '뒤로'를 누르면 화면은 그대로 두고 창만 닫히게 한다.
  const modalInHistory = useRef(false); // 창 때문에 쌓은 기록이 아직 남아 있는지
  const skipPop = useRef(false); // 닫기 버튼으로 닫으면서 그 기록을 우리가 직접 지울 때
  useEffect(() => {
    const onPop = () => {
      if (skipPop.current) { skipPop.current = false; return; }
      if (modalInHistory.current) { modalInHistory.current = false; setModal(null); return; }
      setModal(null); setView('menu');
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, [setView]);
  const goHome = () => { if (onSubPage()) window.history.back(); else setView('menu'); };
  const [modal, setModalRaw] = useState(null); // { content, wide }
  const modalOpen = useRef(false);
  const setModal = useCallback(m => { modalOpen.current = !!m; setModalRaw(m); }, []);
  const [toastMsg, setToastMsg] = useState(null); // { msg, id }
  const [askDlg, setAskDlg] = useState(null); // { message, title, ok, cancel, danger, dismiss, resolve } dismiss: 바깥을 눌러 닫았을 때 돌려줄 값(없으면 false)
  const [, setTick] = useState(0);
  const toastTimer = useRef();
  // 앱을 열 때마다 맨 앞에 잠깐 초록 화면을 보여준다.
  const [splash, setSplash] = useState(true);
  const hideSplash = useCallback(() => setSplash(false), []);
  const { team } = useSync();
  const [welcomeDone, setWelcomeDone] = useState(() => { try { return !!localStorage.getItem(WELCOME_DONE_KEY); } catch (e) { return false; } });
  // 처음 여는 기기에만 팀 만들기 / 참여 화면을 보여준다. (예전부터 쓰던 기기는 바로 앱으로)
  const showWelcome = syncEnabled && isFreshDevice && !team && !welcomeDone;
  // 초대 링크로 들어왔고 아직 그 팀이 아니면, 코드가 들어간 참여 화면을 보여준다.
  const [invite, setInvite] = useState(() => (syncEnabled ? readInviteCode() : null));
  const showInvite = !!invite && (!team || team.code !== invite);
  const skipWelcome = () => {
    try { localStorage.setItem(WELCOME_DONE_KEY, '1'); } catch (e) { /* 저장 못 해도 이번엔 넘어간다 */ }
    setWelcomeDone(true);
  };

  // 대기/휴식 시간이 화면에 실시간으로 반영되도록 주기적으로 다시 그린다.
  useEffect(() => {
    const t = setInterval(() => setTick(x => x + 1), 30000);
    return () => clearInterval(t);
  }, []);

  const ui = useMemo(() => {
    const show = (msg, type, ms, action) => {
      setToastMsg({ msg, type, action, id: Date.now() });
      clearTimeout(toastTimer.current);
      toastTimer.current = setTimeout(() => setToastMsg(null), ms);
    };
    return {
      // 성공 안내(✓) / 경고(⚠, 읽을 시간이 필요해 조금 더 오래 표시)
      // opts.action = { label, onClick } 이면 토스트에 버튼(예: 되돌리기)을 달고 누를 시간을 넉넉히 준다.
      toast(msg, opts) { show(msg, 'success', opts && opts.action ? 6000 : 2200, opts && opts.action); },
      warn(msg) { show(msg, 'warn', 3200); },
      openModal(content, opts) {
        if (!modalInHistory.current) { window.history.pushState({ page: true, modal: true }, ''); modalInHistory.current = true; }
        setModal({ content, wide: !!(opts && opts.wide) });
      },
      // 브라우저 기본 confirm 대신 앱 모양의 확인 창. 누른 결과(true/false)를 돌려준다. 열린 모달 위에 겹쳐서 뜬다.
      ask(message, opts = {}) { return new Promise(resolve => setAskDlg({ message, ...opts, resolve })); },
      // 닫은 뒤 바로 다른 창을 여는 경우가 있어서, 기록 지우기는 한 박자 늦게 하고 그 사이 새 창이 열렸으면 기록을 그대로 쓴다.
      closeModal() {
        setModal(null);
        setTimeout(() => {
          if (!modalInHistory.current || modalOpen.current) return;
          modalInHistory.current = false; skipPop.current = true; window.history.back();
        }, 0);
      },
      switchView: setView,
    };
  }, []);

  // 모임 종료를 안 누르고 날짜가 바뀌었으면, 앱을 열 때(켜둔 동안은 1분마다 확인) 지난 모임을 저장할지 한 번 묻는다.
  // "나중에"를 누르면 이번에는 다시 묻지 않고, 코트 화면의 안내에서 저장할 수 있다.
  const askedStale = useRef(false);
  useEffect(() => {
    const check = async () => {
      if (askedStale.current || !isSessionStale(getState())) return;
      askedStale.current = true;
      const date = staleSessionLabel(getState());
      // 안 끝난 경기가 남아 있으면 바로 저장하지 않고, 매칭 화면에서 먼저 종료하거나 취소하게 한다.
      const live = liveCourts(getState());
      if (live.length) {
        if (await ui.ask(`${date} 모임의 ${live.join(', ')}번 코트 경기가 아직 안 끝났어요. 먼저 경기를 종료하거나 취소한 뒤 "지난 모임 저장"을 눌러 주세요.`, { title: '지난 모임 저장', ok: '매칭으로 가기', cancel: '나중에' })) ui.switchView('home');
        return;
      }
      const yes = await ui.ask(`${date} 모임이 아직 종료되지 않았어요. 그날 기록을 "기록" 화면에 저장하고 오늘 모임을 새로 시작할까요?`, { title: '지난 모임 저장', ok: '저장하기', cancel: '나중에' });
      if (yes && endStaleSession()) ui.toast(`${date} 모임 기록을 저장했어요.`);
    };
    check();
    const t = setInterval(check, 60000);
    return () => clearInterval(t);
  }, [ui]);

  const { View, title } = VIEWS.find(t => t.key === view);

  return (
    <UIContext.Provider value={ui}>
      {splash && <Splash onDone={hideSplash} />}
      {/* 위쪽 초록 머리줄은 없앴다. 로고 · 팀 이름 · 자동 추천/설정/사용법 버튼은 홈 화면 맨 위에 있다. */}
      {showInvite ? <Welcome initialCode={invite} onSkip={() => setInvite(null)} /> : showWelcome ? <Welcome onSkip={skipWelcome} /> : (<>
      <main key={view} className={`page page-${navDir.current}${view === 'home' ? ' matching' : ''}`}>
        {view !== 'menu' && (
          <div className="page-head">
            <button type="button" className="back-btn" aria-label="홈으로" title="홈으로" onClick={goHome}>‹</button>
            <h1>{title}</h1>
          </div>
        )}
        <View />
      </main>
      <ScrollTop aboveNav={view !== 'menu'} />
      {view !== 'menu' && (
        <nav className="bottom-nav" aria-label="화면 바꾸기">
          <button type="button" className="bottom-nav-btn" onClick={goHome}>
            <span className="bottom-nav-ico"><Icon name="home" size={24} /></span>
            홈
          </button>
          {NAV_VIEWS.map(t => (
            <button type="button" key={t.key} className={`bottom-nav-btn${t.key === view ? ' active' : ''}`} aria-current={t.key === view ? 'page' : undefined} onClick={() => setView(t.key)}>
              <span className="bottom-nav-ico"><Icon name={t.icon} size={24} /></span>
              {t.title}
            </button>
          ))}
        </nav>
      )}
      </>)}

      {modal && (
        <div className="modal-root" onClick={e => { if (e.target === e.currentTarget) ui.closeModal(); }}>
          <div className={`modal-box${modal.wide ? ' wide' : ''}`}>{modal.content}</div>
        </div>
      )}
      {askDlg && (
        <div className="modal-root ask-root" onClick={e => { if (e.target === e.currentTarget) { askDlg.resolve('dismiss' in askDlg ? askDlg.dismiss : false); setAskDlg(null); } }}>
          <div className="modal-box ask-box" role="alertdialog" aria-modal="true">
            {askDlg.title && <h3>{askDlg.title}</h3>}
            <p className="ask-message">{askDlg.message}</p>
            <div className="modal-actions">
              <button className="btn btn-ghost" onClick={() => { askDlg.resolve(false); setAskDlg(null); }}>{askDlg.cancel || '취소'}</button>
              <button className={`btn ${askDlg.danger ? 'btn-danger' : 'btn-primary'}`} autoFocus onClick={() => { askDlg.resolve(true); setAskDlg(null); }}>{askDlg.ok || '확인'}</button>
            </div>
          </div>
        </div>
      )}
      {toastMsg && (
        <div key={toastMsg.id} className={`toast toast-${toastMsg.type}`} role={toastMsg.type === 'warn' ? 'alert' : 'status'}>
          {toastMsg.msg}
          {toastMsg.action && (
            <button className="toast-action" onClick={() => { setToastMsg(null); toastMsg.action.onClick(); }}>{toastMsg.action.label}</button>
          )}
        </div>
      )}
    </UIContext.Provider>
  );
}
