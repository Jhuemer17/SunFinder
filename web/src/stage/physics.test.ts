import { expect, it } from 'vitest';
import { FrameBudget, rubber, spring } from './physics';

it('kommt bei jeder Bildrate zur Ruhe', () => {
  for (const dt of [1 / 120, 1 / 60, 0.1]) {
    let m = { y: 800, v: 0 };
    for (let t = 0; t < 2; t += dt) m = spring(m, 108, dt);
    expect(m).toEqual({ y: 108, v: 0 });
  }
});

it('bremst jenseits der Grenzen', () => {
  expect(rubber(200, 100, 300)).toBe(200);
  expect(rubber(400, 100, 300)).toBeLessThan(340);
  expect(rubber(0, 100, 300)).toBeGreaterThan(60);
});

it('senkt die Auflösung bei dauerhaft langsamen Bildern und gibt nach zwei Versuchen auf', () => {
  const budget = new FrameBudget();
  const slow = () => {
    for (let i = 0; i < 200; i++) if (budget.sample(0.034)) return true;
    return false;
  };
  expect(Array.from({ length: 200 }, () => budget.sample(0.016)).some(Boolean)).toBe(false);
  expect(slow()).toBe(true);
  expect(budget.quality).toBeCloseTo(0.72);
  slow();
  slow();
  expect(budget.quality).toBe(1);
  expect(slow()).toBe(false);
});
