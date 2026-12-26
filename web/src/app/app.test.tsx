import { readFileSync } from 'node:fs';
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

it('hält die Systemleisten bei Tag und Nacht dunkel', () => {
  const manifest = JSON.parse(readFileSync('public/manifest.webmanifest', 'utf8')) as Record<string, string>;
  const page = readFileSync('index.html', 'utf8');
  const styles = readFileSync('src/styles.css', 'utf8');
  expect(manifest.background_color).toBe(manifest.theme_color);
  expect(page).toContain(`name="theme-color" content="${manifest.theme_color}"`);
  expect(styles).toContain(`html{height:100%;background:${manifest.theme_color};`);
  // Android kann die Leiste unten auch nach dem Hintergrund der App färben
  expect(styles).toContain(`color:var(--ink);background:${manifest.theme_color};`);
  expect(styles).not.toContain('#7fb4ea');
});

it('gibt Google Maps nur das Ziel mit', () => {
  expect(routeLink({ lat: 47.6, lon: 13.78 })).toBe('https://www.google.com/maps/dir/?api=1&destination=47.6%2C13.78');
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

it('startet installiert im Vollbild und bietet dort keine Installation mehr an', () => {
  const manifest = JSON.parse(readFileSync('public/manifest.webmanifest', 'utf8')) as Record<string, string>;
  expect(manifest.display).toBe('fullscreen');
  const real = window.matchMedia;
  window.matchMedia = query => ({ ...real(query), matches: query.includes('display-mode: fullscreen') });
  vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue('iPhone');
  render(<InfoPage weather={null} now={0} />);
  expect(screen.queryByText('Als App installieren')).toBeNull();
  window.matchMedia = real;
});
