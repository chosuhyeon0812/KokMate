// 휴식으로 뺐다가 복귀해도 대기 시간이 이어진다
import { test, expect, beforeEach, afterEach, vi } from 'vitest';
import { toggleRest } from '../src/actions';
import { setup, getState, player, MIN } from './helpers';

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

test('휴식한 시간도 대기 시간에 들어간다', () => {
  const since = Date.now() - 15 * MIN;
  setup({ players: [player('a', '김민수', { restSince: since })] });
  toggleRest('a');
  expect(getState().players[0]).toMatchObject({ resting: true, restSince: since });
  vi.advanceTimersByTime(10 * MIN);
  toggleRest('a');
  expect(getState().players[0]).toMatchObject({ resting: false, restSince: since });
});
