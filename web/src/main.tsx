import { createRoot } from 'react-dom/client';
import { navigate, parseRoute } from './app/router';
import { readCachedData } from './app/useForecast';
import { captureInstallPrompt } from './app/useInstall';
import './styles.css';
import { App } from './ui/App';
import { ErrorBoundary } from './ui/ErrorBoundary';

captureInstallPrompt();
if (!parseRoute(location.pathname)) navigate('/', { replace: true });

const cached = await readCachedData();
createRoot(document.getElementById('root') as HTMLElement).render(
  <ErrorBoundary>
    <App cached={cached} />
  </ErrorBoundary>,
);

// Eine neue Version wartet, bis alle Fenster zu sind, und übernimmt beim nächsten Start
if (import.meta.env.PROD && 'serviceWorker' in navigator) void navigator.serviceWorker.register('/sw.js').catch(() => undefined);
