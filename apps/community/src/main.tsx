import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { CommunityApp } from './CommunityApp';
import '../../web/src/styles.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <CommunityApp />
  </StrictMode>,
);

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).catch(() => undefined);
}
