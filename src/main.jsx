import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { Analytics } from '@vercel/analytics/react';
import * as Sentry from '@sentry/react';
import App from './App';
import { startSync } from './lib/sync';
import { applyFontScale, readFontScale } from './lib/fontSize';
import './style.css';

// 오류 알림: 다른 사람 폰에서 앱이 멈추면 Sentry 로 알려준다. 주소(DSN)를 넣었을 때만 켜진다. (.env 의 VITE_SENTRY_DSN)
// 초대 링크의 팀 코드(?team=)는 보내지 않는다.
const SENTRY_DSN = import.meta.env.VITE_SENTRY_DSN;
const stripQuery = url => (typeof url === 'string' ? url.split('?')[0] : url);
const sentryOn = !!SENTRY_DSN && import.meta.env.PROD;
if (sentryOn) {
  Sentry.init({
    dsn: SENTRY_DSN,
    sendDefaultPii: false,
    // 아이폰 앱 안 브라우저에서 인터넷이 잠깐 끊기면 오프라인용 파일(service-worker.js)을 못 받는다. 앱 사용엔 지장 없어서 알리지 않는다.
    ignoreErrors: [/service-worker\.js load failed/],
    beforeSend(event) {
      if (event.request) event.request.url = stripQuery(event.request.url);
      return event;
    },
    beforeBreadcrumb(b) {
      if (b.data && b.data.url) b.data.url = stripQuery(b.data.url);
      if (b.data && b.data.to) b.data.to = stripQuery(b.data.to);
      if (b.data && b.data.from) b.data.from = stripQuery(b.data.from);
      return b;
    },
  });
}

applyFontScale(readFontScale()); // 화면을 그리기 전에 이 폰에서 고른 글자 크기부터
startSync();

// Sentry 를 켰을 때만 화면 그리다 난 오류를 넘긴다. (안 켰으면 React 기본대로 콘솔에 보여준다)
const rootOptions = sentryOn ? { onUncaughtError: Sentry.reactErrorHandler() } : {};
createRoot(document.getElementById('root'), rootOptions).render(
  <StrictMode>
    <App />
    {/* Vercel 방문자 수 세기 (몇 명이 쓰는지 보려고). 초대 링크 주소(?team=팀코드)가 같이 넘어가지 않게 ? 뒤는 지운다. */}
    <Analytics beforeSend={e => ({ ...e, url: e.url.split('?')[0] })} />
  </StrictMode>
);
