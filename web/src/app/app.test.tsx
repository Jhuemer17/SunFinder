import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';
import { InfoPage } from '../ui/InfoPages';
import { routeLink } from './routeLink';
import { parseRoute } from './router';
import { captureInstallPrompt } from './useInstall';

it('kennt nur die eigenen Adressen', () => {
  expect(parseRoute('/')).toEqual({ name: 'home' });
  expect(parseRoute('/ort/10101')).toEqual({ name: 'ort', id: '10101' });
  expect(parseRoute('/suche/')).toEqual({ name: 'suche' });
  for (const path of ['/ort', '/ort/a/b', '/ort/%3Cx', '/quatsch', '/info/x']) expect(parseRoute(path)).toBeNull();
});

it('gibt der Karten-App nur das Ziel mit', () => {
  const place = { name: 'Bad Aussee', lat: 47.6, lon: 13.78 };
  expect(routeLink(place, 'Linux; Android 15')).toEqual({ href: 'geo:47.6,13.78?q=47.6,13.78(Bad%20Aussee)', newTab: false });
  expect(routeLink(place, 'iPhone').href).toBe('https://maps.apple.com/?daddr=47.6,13.78&q=Bad%20Aussee');
  expect(routeLink(place, 'Windows NT').href).toBe('https://www.google.com/maps/dir/?api=1&destination=47.6%2C13.78');
});

it('bietet die Installation nur an, wenn sie möglich ist', async () => {
  const user = userEvent.setup();
  captureInstallPrompt();
  const view = render(<InfoPage weather={null} now={0} />);
  expect(screen.queryByText('Als App installieren')).toBeNull();
  const prompt = vi.fn(async () => undefined);
  await act(async () => window.dispatchEvent(Object.assign(new Event('beforeinstallprompt'), { prompt })));
  await user.click(screen.getByText('Als App installieren'));
  expect(prompt).toHaveBeenCalledOnce();
  expect(screen.queryByText('Als App installieren')).toBeNull();
  view.unmount();

  vi.stubGlobal('navigator', { userAgent: 'iPhone', maxTouchPoints: 5 });
  render(<InfoPage weather={null} now={0} />);
  await userEvent.click(screen.getByText('Als App installieren'));
  screen.getByText(/Zum Home-Bildschirm/);
});
