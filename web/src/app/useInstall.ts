import { useSyncExternalStore } from 'react';

interface InstallPrompt extends Event {
  prompt(): Promise<unknown>;
}

let prompt: InstallPrompt | null = null;
let installed = false;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach(l => l());

/** Muss vor dem ersten Rendern laufen, das Ereignis kommt nur einmal */
export function captureInstallPrompt(): void {
  window.addEventListener('beforeinstallprompt', e => {
    e.preventDefault();
    prompt = e as InstallPrompt;
    notify();
  });
  window.addEventListener('appinstalled', () => {
    prompt = null;
    installed = true;
    notify();
  });
}

/** Android startet im Vollbild, wo es das nicht gibt (iPhone, PC) als eigenes Fenster */
const isStandalone = () =>
  window.matchMedia('(display-mode: fullscreen), (display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;

const isAppleMobile = () =>
  /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.userAgent.includes('Macintosh') && navigator.maxTouchPoints > 1);

export type InstallOption = 'prompt' | 'ios' | 'none';

function option(): InstallOption {
  if (installed || isStandalone()) return 'none';
  if (prompt) return 'prompt';
  return isAppleMobile() ? 'ios' : 'none';
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

export function useInstall(): { option: InstallOption; install: () => void } {
  return {
    option: useSyncExternalStore(subscribe, option),
    install: () => {
      void prompt?.prompt();
      prompt = null;
      notify();
    },
  };
}
