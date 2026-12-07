import { useState } from 'react';
import { useAppState } from '../store';
import { useUI } from '../ui';
import * as actions from '../actions';
import { timeStr, durationStr, dateLabel } from '../lib/utils';
import { playerName, teamSize } from '../lib/selectors';
import { EmptyHint, NameChips, OutsiderChips, RankLabel, RankName, ShareButton } from '../components/cards';
import { shareRanking, rankOf } from '../lib/shareImage';
import Stats from './Stats';

function Memos({ memos }) {
  if (!memos.length) return null;
  return <div className="history-memo">{memos.map((m, i) => <div key={i}>• {m}</div>)}</div>;
}

function SummaryGrid({ totalGames, usedCourts, participants, style }) {
  return (
    <div className="summary-grid" style={style}>
      <div className="summary-box"><div className="num">{totalGames}</div><div className="lbl">경기 수</div></div>
      <div className="summary-box"><div className="num">{usedCourts}</div><div className="lbl">사용 코트</div></div>
      <div className="summary-box"><div className="num">{participants}</div><div className="lbl">참석 인원</div></div>
    </div>
  );
}

// 지난 모임 달력: 한 달씩 넘겨 보고, 모임이 있던 날(초록 동그라미)을 누르면 아래에서 그날 기록이 펼쳐진다.
function MonthCalendar({ year, month, byDate, selected, onPick }) {
  const first = new Date(year, month - 1, 1).getDay();
  const days = new Date(year, month, 0).getDate();
  const pad = n => String(n).padStart(2, '0');
  const cells = Array.from({ length: first }, () => null).concat(Array.from({ length: days }, (_, i) => i + 1));
  return (
    <div className="cal">
      {'일월화수목금토'.split('').map((w, i) => <div key={w} className={`cal-w${i === 0 ? ' sun' : i === 6 ? ' sat' : ''}`}>{w}</div>)}
      {cells.map((d, i) => {
        if (!d) return <div key={`e${i}`} />;
        const date = `${year}-${pad(month)}-${pad(d)}`;
        const list = byDate[date];
        if (!list) return <div key={date} className="cal-d">{d}</div>;
        const games = list.reduce((n, s) => n + s.totalGames, 0);
        return (
          <button type="button" key={date} className={`cal-d has${selected === date ? ' on' : ''}`} onClick={() => onPick(date)} aria-label={`${dateLabel(date)} 모임 기록`}>
            <span className="cal-num">{d}</span>
            <span className="cal-games">{games}경기</span>
          </button>
        );
      })}
    </div>
  );
}

export function SessionHistoryCard() {
  const state = useAppState();
  const { ask, toast, warn } = useUI();
  // 처음엔 가장 최근 모임이 있는 달을 보여준다.
  const latest = state.sessionHistory.reduce((a, s) => (s.date > a ? s.date : a), '');
  const [ym, setYm] = useState(() => (latest ? latest.slice(0, 7) : null));
  const [picked, setPicked] = useState(null);
  if (state.sessionHistory.length === 0) {
    return (
      <div className="card">
        <EmptyHint>아직 저장된 모임이 없어요. 모임이 끝나면 "매칭" 화면의 "모임 종료"를 눌러 저장하세요.</EmptyHint>
      </div>
    );
  }

  // 지난 모임 순위: 많이 친 사람부터, 같은 경기 수는 같은 순위 (오늘 순위와 같은 모양)
  const rankingOf = s => {
    const list = s.participants.slice().sort((a, b) => b.totalGames - a.totalGames || a.name.localeCompare(b.name, 'ko'));
    return { list, ranks: rankOf(list, (a, b) => a.totalGames === b.totalGames) };
  };

  const share = async s => {
    const { list, ranks } = rankingOf(s);
    const [, m, d] = s.date.split('-').map(Number);
    try {
      const result = await shareRanking({
        title: `${m}월 ${d}일 경기 순위`, subtitle: `${dateLabel(s.date)} · 경기 ${s.totalGames}번 · ${list.length}명`, columns: ['경기 수'],
        rows: list.map((p, i) => ({ rank: ranks[i], name: p.name, level: p.level, gender: p.gender, values: [p.totalGames] })),
        filename: `콕메이트-경기순위-${s.date}.png`,
      });
      if (result === 'saved') toast('사진을 저장했어요.');
    } catch (e) {
      warn('사진을 만들지 못했어요.');
    }
  };

  const remove = async id => { if (await ask('삭제하면 되돌릴 수 없어요.', { title: '저장된 모임 기록을 삭제할까요?', ok: '삭제', danger: true })) actions.deleteSessionRecord(id); };

  const curYm = ym || latest.slice(0, 7);
  const [year, month] = curYm.split('-').map(Number);
  const moveMonth = diff => {
    const d = new Date(year, month - 1 + diff, 1);
    setYm(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`);
    setPicked(null);
  };
  const inMonth = state.sessionHistory.filter(s => s.date.startsWith(curYm)).sort((a, b) => b.date.localeCompare(a.date));
  const byDate = {};
  inMonth.forEach(s => { (byDate[s.date] = byDate[s.date] || []).push(s); });
  // 날짜를 누르면 그날만, 다시 누르면 그 달 전체 목록으로
  const shown = picked ? inMonth.filter(s => s.date === picked) : inMonth;

  return (
    <div className="card">
      <div className="cal-head">
        <button type="button" className="cal-nav" aria-label="지난달" onClick={() => moveMonth(-1)}>‹</button>
        <div className="cal-title">{year}년 {month}월</div>
        <button type="button" className="cal-nav" aria-label="다음달" onClick={() => moveMonth(1)}>›</button>
      </div>
      <MonthCalendar year={year} month={month} byDate={byDate} selected={picked} onPick={d => setPicked(p => (p === d ? null : d))} />
      {inMonth.length === 0 && <EmptyHint>이 달에는 저장된 모임이 없어요.</EmptyHint>}
      {shown.map(s => { const { list, ranks } = rankingOf(s); const twice = isTwiceDay(state, s); return (
        // 모임이 쌓이면 길어지므로 한 줄 요약으로 접어두고, 누르면 참가자별 경기 수와 메모가 펼쳐진다. 달력에서 고른 날은 펼친 채로.
        <details className="history-item fold-item" key={`${s.id}-${picked === s.date}`} open={picked === s.date}>
          <summary>
            <div className="history-head"><span>{dateLabel(s.date)}</span></div>
            <div className="fold-line"><span>코트 <b>{s.usedCourts}</b>개</span><span>경기 <b>{s.totalGames}</b>번</span><span>참석 <b>{s.participants.length}</b>명</span>{s.participants.some(p => p.attend === 2) && <span>2회 <b>{s.participants.filter(p => p.attend === 2).length}</b>명</span>}{s.memos.length > 0 && <span>📝</span>}</div>
          </summary>
          <div style={{ overflowX: 'auto', marginTop: 8 }}>
            <table className="rank-table">
              <thead><tr><th>순위</th><th>이름</th><th>경기 수</th>{twice && <th>2회</th>}</tr></thead>
              <tbody>
                {list.map((p, i) => (
                  <tr key={i}><td className="rank-cell"><RankLabel rank={ranks[i]} /></td><td><RankName person={p} /></td><td>{p.totalGames}</td>
                    {twice && <td><button type="button" className={`twice-check${p.attend === 2 ? ' on' : ''}`} aria-label={`${p.name} 출석 2회`} aria-pressed={p.attend === 2}
                      onClick={() => actions.toggleSessionAttend(s.id, s.participants.indexOf(p))}>{p.attend === 2 ? '✓' : ''}</button></td>}</tr>
                ))}
              </tbody>
            </table>
          </div>
          <Memos memos={s.memos} />
          <div className="card-actions">
            <ShareButton onClick={() => share(s)} />
            <button type="button" className="quiet-pill" onClick={() => remove(s.id)}>삭제</button>
          </div>
        </details>
      ); })}
    </div>
  );
}

// 설정에서 고른 요일만 출석 2회 칸을 보여준다. (이미 2회로 저장된 사람이 있으면 풀 수 있게 계속 보여준다)
const isTwiceDay = (state, s) => {
  const [y, m, d] = s.date.split('-').map(Number);
  return (state.settings.twiceDays || []).includes(new Date(y, m - 1, d).getDay()) || s.participants.some(p => p.attend === 2);
};

export default function History() {
  const state = useAppState();
  const { toast, ask } = useUI();
  const todays = actions.sessionDoneGames(state).sort((a, b) => b.endTime - a.endTime);
  const usedCourts = new Set(state.games.map(g => g.court)).size;
  const players = new Set();
  todays.forEach(g => g.teamA.concat(g.teamB).forEach(id => players.add(id)));
  const memos = todays.filter(g => g.memo).map(g => `코트${g.court} · ${g.memo}`);
  const names = ids => ids.map(id => playerName(state, id));

  const removeGame = async g => {
    if (!(await ask('4명의 경기 수에서도 1씩 빠져요.', { title: `${g.court}번 코트 ${timeStr(g.startTime)} 경기 기록을 삭제할까요?`, ok: '삭제', danger: true }))) return;
    actions.deleteGame(g.id);
    toast('경기 기록을 삭제했어요.');
  };

  return (
    <>
      <div className="card">
        <h2>오늘 요약</h2>
        <SummaryGrid totalGames={todays.length} usedCourts={usedCourts} participants={players.size} />
        <Memos memos={memos} />
      </div>
      <Stats />
      <div className="card">
        <h2>끝난 경기</h2>
        {todays.length === 0 ? <EmptyHint>오늘 끝난 경기가 아직 없어요.</EmptyHint> : todays.map(g => (
          <div className="history-item" key={g.id}>
            <div className="history-head">
              <span>{g.court}번 코트 · {g.gameType}</span>
              <span className="history-head-right">
                {timeStr(g.startTime)} ~ {timeStr(g.endTime)} ({durationStr(g.startTime, g.endTime)})
                <button className="history-del" aria-label="경기 기록 삭제" onClick={() => removeGame(g)}>✕</button>
              </span>
            </div>
            <div className="team-line four">
              <NameChips ids={g.teamA.concat(g.teamB)} label={id => playerName(state, id)} />
              <OutsiderChips count={g.teamA.length + g.teamB.length} size={teamSize(g)} />
            </div>
            {/* 예전에 승패를 기록했던 경기만 결과를 보여준다 */}
            {g.winner && (
              <div className="center muted" style={{ fontSize: '.75rem', marginTop: 4 }}>
                승리 · {names(g.winner === 'A' ? g.teamA : g.teamB).join(', ')}{g.scoreA != null ? ` (${g.scoreA}:${g.scoreB})` : ''}
              </div>
            )}
            {g.memo && <div className="history-memo">{g.memo}</div>}
          </div>
        ))}
      </div>
    </>
  );
}
