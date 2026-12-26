import { createRoot } from 'react-dom/client';
import { navigate, parseRoute } from './app/router';
import { captureInstallPrompt } from './app/useInstall';
import { readCachedData } from './data/api';
import './styles.css';
import { App } from './ui/App';
import { ErrorBoundary } from './ui/ErrorBoundary';

captureInstallPrompt();
// Nur dort liegt die Gestensteuerung als eigener Balken unter der App (siehe styles.css)
if (/Android/i.test(navigator.userAgent)) document.documentElement.classList.add('android');
if (!parseRoute(location.pathname)) navigate('/', { replace: true });

const cached = await readCachedData();
createRoot(document.getElementById('root') as HTMLElement).render(
  <ErrorBoundary>
    <App cached={cached} />
  </ErrorBoundary>,
);

// Eine neue Version wartet, bis alle Fenster zu sind, und übernimmt beim nächsten Start
if (import.meta.env.PROD && 'serviceWorker' in navigator) void navigator.serviceWorker.register('/sw.js').catch(() => undefined);
