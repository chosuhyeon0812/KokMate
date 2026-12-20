// 경기 시작할 때 "콕 받았어요"로 한꺼번에 제출 체크
import { describe, test, expect } from 'vitest';
import { markShuttlesDone } from '../src/actions';
import { setup, getState, player } from './helpers';

describe('콕 받았어요', () => {
  test('고른 사람만 제출로 바뀌고 비고는 그대로', () => {
    setup({ players: [player('a', '김민수', { shuttleNote: '현금' }), player('b', '이서연'), player('c', '박지훈')] });
    markShuttlesDone(['a', 'b']);
    const ps = getState().players;
    expect(ps.map(p => p.shuttleDone)).toEqual([true, true, false]);
    expect(ps[0].shuttleNote).toBe('현금');
  });

  test('명단에 없는 id(외부 자리 등)는 무시한다', () => {
    setup({ players: [player('a', '김민수')] });
    markShuttlesDone(['a', 'zz']);
    expect(getState().players[0].shuttleDone).toBe(true);
  });
});
