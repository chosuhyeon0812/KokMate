/* 줄 왼쪽 ≡ 손잡이를 위아래로 끌어서 순서를 바꾸는 기능 (모임 안내 시간, 팀 링크 창에서 같이 쓴다)
   잡은 줄은 손가락을 그대로 따라오고, 다른 줄 가운데를 넘으면 자리를 바꾸면서 나머지 줄이 부드럽게 비켜난다.
   위치는 모두 목록(listRef) 기준 offsetTop으로 잰다. (움직이는 중인 transform에 안 흔들리게)
   items는 줄마다 바뀌지 않는 k가 있어야 한다. 목록 칸은 position:relative 여야 한다. */
import { useLayoutEffect, useRef, useState } from 'react';

export default function useDragReorder(items, setItems) {
  const listRef = useRef(null);
  const rowEls = useRef(new Map()); // k → 줄
  const lastTops = useRef(new Map()); // 바로 전 화면에서 줄마다 위치
  const refFns = useRef(new Map()); // k → 그 줄의 ref 함수
  const drag = useRef(null); // { k, grab: 줄 안에서 잡은 높이, y: 손가락 높이 }
  const [dragKey, setDragKey] = useState(null);

  const pointerY = e => e.clientY - listRef.current.getBoundingClientRect().top;
  const followFinger = () => {
    const d = drag.current;
    const el = d && rowEls.current.get(d.k);
    if (el) el.style.transform = `translateY(${d.y - d.grab - el.offsetTop}px)`;
  };

  // 순서가 바뀌면: 비켜난 줄은 전 자리에서 새 자리로 미끄러지고, 잡은 줄은 손가락 밑에 그대로 둔다.
  useLayoutEffect(() => {
    rowEls.current.forEach((el, k) => {
      const before = lastTops.current.get(k);
      const dy = before === undefined ? 0 : before - el.offsetTop;
      if (dy && (!drag.current || drag.current.k !== k)) {
        el.animate([{ transform: `translateY(${dy}px)` }, { transform: 'translateY(0)' }], { duration: 200, easing: 'cubic-bezier(.2,.8,.2,1)' });
      }
      lastTops.current.set(k, el.offsetTop);
    });
    followFinger();
  }, [items]);

  const start = (e, k) => {
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    const y = pointerY(e);
    drag.current = { k, grab: y - rowEls.current.get(k).offsetTop, y };
    setDragKey(k);
  };
  const move = e => {
    const d = drag.current;
    if (!d) return;
    d.y = pointerY(e);
    followFinger();
    setItems(list => {
      const from = list.findIndex(t => t.k === d.k);
      let to = from;
      list.forEach((t, i) => {
        const el = rowEls.current.get(t.k);
        if (!el || i === from) return;
        const mid = el.offsetTop + el.offsetHeight / 2;
        if (i < from && d.y < mid) to = Math.min(to, i);
        if (i > from && d.y > mid) to = Math.max(to, i);
      });
      if (to === from) return list;
      const next = list.slice();
      next.splice(to, 0, next.splice(from, 1)[0]);
      return next;
    });
  };
  // 손을 떼면 잡고 있던 줄이 제자리로 쏙 들어간다.
  const end = () => {
    const d = drag.current;
    if (!d) return;
    const el = rowEls.current.get(d.k);
    if (el) {
      const from = el.style.transform;
      el.style.transform = '';
      if (from) el.animate([{ transform: from }, { transform: 'translateY(0)' }], { duration: 160, easing: 'ease-out' });
    }
    drag.current = null;
    setDragKey(null);
  };

  return {
    listRef,
    dragKey,
    // 줄 div에 ref={rowRef(k)}. 줄마다 같은 함수를 돌려준다.
    // (매번 새 함수면 React가 그릴 때마다 null로 떼었다 붙여서, 전 위치 기록이 지워지고 비켜나는 움직임이 안 나온다)
    rowRef: k => {
      if (!refFns.current.has(k)) {
        refFns.current.set(k, el => {
          if (el) rowEls.current.set(k, el);
          else { rowEls.current.delete(k); lastTops.current.delete(k); refFns.current.delete(k); }
        });
      }
      return refFns.current.get(k);
    },
    // 손잡이에 {...handleProps(k)}
    handleProps: k => ({ onPointerDown: e => start(e, k), onPointerMove: move, onPointerUp: end, onPointerCancel: end }),
  };
}
