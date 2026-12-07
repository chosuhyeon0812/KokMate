/* 오른쪽 아래 '맨 위로' 버튼: 모든 화면에 늘 떠 있고, 누르면 지금 화면의 맨 위로 부드럽게 올라간다. */
export default function ScrollTop({ aboveNav }) {
  return (
    <button type="button" className={`scroll-top${aboveNav ? ' above-nav' : ''}`} aria-label="맨 위로" title="맨 위로"
      onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}>↑</button>
  );
}
