// 대회 파트너: 한쪽에서 바꾸면 상대 쪽도 같이 바뀐다
import { describe, test, expect } from 'vitest';
import { savePlayer, deletePlayer, endSession } from '../src/actions';
import { setup, getState, player, game } from './helpers';

const partners = id => getState().players.find(p => p.id === id).partners || [];

describe('대회 파트너', () => {
  test('추가하면 상대 쪽에도 들어가고, 빼면 상대 쪽에서도 빠진다', () => {
    setup({ players: [player('a', '김민수'), player('b', '이준호'), player('c', '정우진')] });
    savePlayer('a', { name: '김민수', partners: ['b', 'c'] });
    expect(partners('b')).toEqual(['a']);
    expect(partners('c')).toEqual(['a']);
    savePlayer('a', { name: '김민수', partners: ['c'] });
    expect(partners('b')).toEqual([]);
    expect(partners('c')).toEqual(['a']);
  });

  test('새 회원을 파트너와 같이 추가해도 상대 쪽에 들어간다', () => {
    setup({ players: [player('a', '김민수')] });
    savePlayer(null, { name: '새회원', gender: 'M', level: 'C', role: 'member', partners: ['a'] });
    const added = getState().players.find(p => p.name === '새회원');
    expect(partners('a')).toEqual([added.id]);
  });

  test('삭제하거나 모임 종료로 게스트가 빠지면 목록에서도 빠진다', () => {
    setup({
      players: [player('a', '김민수', { partners: ['b', 'g'], totalGames: 1 }), player('b', '이준호', { partners: ['a'] }), player('g', '손님', { role: 'guest', partners: ['a'] })],
      games: [game('g1', 1, ['a', 'b', 'g', null], { status: 'done', endTime: Date.now() })],
    });
    deletePlayer('b');
    expect(partners('a')).toEqual(['g']);
    endSession();
    expect(partners('a')).toEqual([]);
  });
});
