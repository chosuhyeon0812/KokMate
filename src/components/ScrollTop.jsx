/* 오른쪽 아래 '맨 위로' 버튼: 모든 화면에 늘 떠 있고, 누르면 지금 화면의 맨 위로 부드럽게 올라간다. */
export default function ScrollTop({ aboveNav }) {
  return (
    <button type="button" className={`scroll-top${aboveNav ? ' above-nav' : ''}`} aria-label="맨 위로" title="맨 위로"
      onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}>
      {/* 글자 ↑는 너무 가늘어서, 굵은 선 화살표로 */}
      <svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" strokeWidth="3.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 19V5M5.5 11.5 12 5l6.5 6.5" /></svg>
    </button>
  );
}
