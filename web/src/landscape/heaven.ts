import { clamp, lerp, smooth, TAU } from '../core/math';
import { css, GOLD, mix, NIGHT, WHITE, type Rgb } from './color';
import type { Painter } from './painter';
import { rng } from './random';

export const PHONE_WIDTH = 390;
export const MAX_WIDTH = 1700;
/** Sterne, Tropfen und Flocken sind auf die größte Breite ausgelegt, gezeichnet wird der sichtbare Teil */
const WIDEST = MAX_WIDTH / PHONE_WIDTH;

const random = rng(7);
const many = <T>(count: number, make: () => T) => Array.from({ length: Math.round(count * WIDEST) }, make);
const STARS = many(80, () => ({ x: random() * MAX_WIDTH, y: random() * 0.42, r: 0.5 + random() * 1.1, phase: random() * TAU }));
const DROPS = many(110, () => ({ x: random(), y: random(), speed: 0.6 + random() * 0.7 }));
const FLAKES = many(95, () => ({ x: random(), y: random(), r: 0.8 + random() * 2.4, phase: random() * TAU }));

// x, Höhe, Größe, Tempo, ab welcher Bewölkung
const CLOUDS = [
  [300, 0.33, 0.62, 3.2, 0.05], [60, 0.36, 0.5, 2.4, 0.1], [190, 0.28, 0.8, 4, 0.35], [350, 0.2, 1.05, 5, 0.45], [20, 0.25, 0.95, 4.4, 0.55],
  [250, 0.1, 1.5, 6, 0.65], [90, 0.08, 1.7, 5.2, 0.7], [370, 0.06, 1.8, 6.6, 0.75], [170, 0.17, 1.35, 5.6, 0.8],
] as const;

let cloudShape: Path2D | undefined;
function cloudPath(): Path2D {
  if (cloudShape) return cloudShape;
  const p = new Path2D();
  p.roundRect(-62, -4, 124, 30, 15);
  for (const [x, y, r] of [[-32, 0, 21], [-4, -14, 28], [28, -3, 22]] as const) {
    p.moveTo(x + r, y);
    p.arc(x, y, r, 0, TAU);
  }
  return (cloudShape = p);
}

export function paintSky(p: Painter): void {
  const { c, sky, time } = p;
  const { width: W, height: H } = p.view;
  const g = c.createLinearGradient(0, 0, 0, p.skyHeight * 0.56);
  g.addColorStop(0, css(sky.top));
  g.addColorStop(0.52, css(sky.mid));
  g.addColorStop(1, css(sky.bottom));
  c.fillStyle = g;
  c.fillRect(0, 0, W, H);

  const star = smooth(0.6, 1, sky.night) * (1 - sky.grey);
  if (star > 0.01) {
    c.fillStyle = '#fff';
    for (const s of STARS) {
      if (s.x > W) continue;
      c.globalAlpha = star * (0.45 + 0.45 * Math.sin(time * 1.3 + s.phase));
      p.circle(s.x, s.y * p.skyHeight, s.r);
    }
    c.globalAlpha = 1;
  }

  orb(p, (sky.hour - 7.6) / 8.6, 29, false);
  orb(p, ((sky.hour - 16.9 + 24) % 24) / 14.3, 21, true);
}

/** Sonne und Mond ziehen rechts neben dem Text auf und ab */
function orb(p: Painter, t: number, r: number, moon: boolean): void {
  if (t < -0.04 || t > 1.04) return;
  const { c, sky, time } = p;
  const { width: W } = p.view;
  const x = W * (0.735 + 0.17 * t);
  const y = p.skyHeight * (0.45 - 0.3 * Math.sin(Math.PI * clamp(t, -0.04, 1.04)));
  const alpha = 1 - smooth(0.5, 0.82, sky.grey);
  const breathe = 1 + Math.sin(time * 0.7) * 0.035;
  const tone: Rgb = moon ? [205, 220, 255] : mix([255, 214, 92], [255, 150, 90], sky.gold * 0.7);
  const R = (moon ? 96 : 190) * breathe;

  const glow = c.createRadialGradient(x, y, r * 0.6, x, y, R);
  glow.addColorStop(0, css(tone, (moon ? 0.34 : 0.62) * alpha));
  glow.addColorStop(0.35, css(tone, (moon ? 0.1 : 0.2) * alpha));
  glow.addColorStop(1, css(tone, 0));
  c.globalCompositeOperation = 'screen';
  c.fillStyle = glow;
  c.fillRect(x - R, y - R, R * 2, R * 2);
  c.globalCompositeOperation = 'source-over';

  c.globalAlpha = alpha;
  c.fillStyle = moon
    ? p.vertical(y - r, y + r, '#f8faff', '#cdd9f7')
    : p.vertical(y - r, y + r, css(mix([255, 224, 60], tone, 0.1)), css(mix([255, 194, 30], tone, 0.15)));
  p.circle(x, y, r);
  if (moon) {
    c.fillStyle = 'rgba(150,168,214,.35)';
    p.circle(x - 7, y - 5, 5);
    p.circle(x + 6, y + 3, 6.5);
    p.circle(x - 3, y + 9, 3.5);
  }
  c.globalAlpha = 1;
}

export function paintClouds(p: Painter, camera: number): void {
  const { c, sky, env, time } = p;
  const { width: W } = p.view;
  const light = mix(mix(sky.mid, WHITE, lerp(0.97, 0.14, sky.grey)), NIGHT, sky.night * 0.45);
  const base = mix(mix(light, sky.mid, 0.26), GOLD, sky.gold * 0.3);
  const fill = p.vertical(-40, 26, css(light), css(base));
  const span = W + 260;
  // Breite Himmel bekommen die Wolken mehrfach, gleichmäßig versetzt
  const copies = Math.max(1, Math.round(span / 650));
  for (let copy = 0; copy < copies; copy++) {
    for (const [x0, y, scale, speed, from] of CLOUDS) {
      const alpha = smooth(from - 0.08, from + 0.12, env.cloud) * 0.94;
      if (alpha < 0.01) continue;
      const travelled = x0 + (copy * span) / copies + time * speed * (0.5 + env.wind) - camera * (0.1 + scale * 0.12);
      const x = (((travelled % span) + span) % span) - 130;
      c.save();
      c.translate(x, (y + copy * 0.023) * p.skyHeight);
      c.scale(scale, scale);
      c.globalAlpha = alpha * lerp(0.4, 1, smooth(170, 320, x)); // links steht Text
      c.fillStyle = fill;
      c.fill(cloudPath());
      c.restore();
    }
  }
}

/** Vögel nur bei ruhigem Tageswetter */
export function paintBirds(p: Painter): void {
  const { c, sky, env, time } = p;
  const { width: W } = p.view;
  const alpha = (1 - smooth(0.1, 0.4, sky.night)) * (1 - smooth(0.5, 0.8, env.cloud));
  if (alpha < 0.01) return;
  c.globalAlpha = alpha * 0.55;
  c.strokeStyle = css(mix(sky.top, [20, 40, 70], 0.6));
  c.lineWidth = 1.6;
  c.lineCap = 'round';
  for (let i = 0; i < 4; i++) {
    const x = ((time * 9 + i * 15 + (i % 2) * 6) % (W + 230)) - 90;
    const y = p.skyHeight * 0.355 + i * 5 * (i % 2 ? 1 : -1) + Math.sin(time * 0.6 + i) * 4;
    const flap = 2.6 + Math.sin(time * 5 + i * 1.4) * 2.2;
    c.beginPath();
    c.moveTo(x - 6, y - flap);
    c.quadraticCurveTo(x - 2, y - 1, x, y);
    c.quadraticCurveTo(x + 2, y - 1, x + 6, y - flap);
    c.stroke();
  }
  c.globalAlpha = 1;
}

/** Regen, Schnee und Blitze vor der Landschaft */
export function paintPrecipitation(p: Painter, camera: number): void {
  const { c, sky, env, time } = p;
  const { width: W, height: H } = p.view;
  const density = W / PHONE_WIDTH;

  if (env.rain > 0.01) {
    const push = 26 + env.wind * 46;
    c.strokeStyle = css(mix([205, 226, 255], [120, 165, 225], sky.night), 0.5);
    c.lineCap = 'round';
    c.lineWidth = 1.5;
    c.beginPath();
    for (const drop of DROPS.slice(0, Math.ceil(110 * density * env.rain))) {
      const fallen = (drop.y + time * drop.speed * 1.25) % 1;
      const y = fallen * (H + 40) - 20;
      const raw = (drop.x * (W + 120) - fallen * push + camera * 0.2) % (W + 60);
      const x = raw < -30 ? raw + W + 60 : raw;
      c.moveTo(x, y);
      c.lineTo(x - push * 0.022 * drop.speed, y + 13 * drop.speed);
    }
    c.stroke();
  }

  if (env.snow > 0.01) {
    c.fillStyle = css(mix(WHITE, [190, 205, 240], sky.night), 0.9);
    const wrap = W + 20;
    for (const flake of FLAKES.slice(0, Math.ceil(95 * density * env.snow))) {
      const y = ((flake.y + time * (0.028 + flake.r * 0.016)) % 1) * (H + 20) - 10;
      const drift = flake.x * W + Math.sin(time * 0.7 + flake.phase) * 14 + time * env.wind * 9 - camera * 0.25;
      p.circle((((drift % wrap) + wrap) % wrap) - 10, y, flake.r);
    }
  }

  if (env.storm > 0.3) {
    // Blitz alle paar Sekunden, weich ausklingend statt flackernd
    const phase = time % 6.5;
    const flash = phase < 0.7 ? (1 - phase / 0.7) ** 2 * env.storm : 0;
    if (flash > 0.01) {
      c.fillStyle = `rgba(226,232,255,${flash * 0.3})`;
      c.fillRect(0, 0, W, H);
      const r = rng(Math.floor(time / 6.5));
      let x = W * 0.49 + r() * W * 0.38;
      let y = p.skyHeight * 0.17;
      c.strokeStyle = `rgba(255,250,225,${flash})`;
      c.lineWidth = 3;
      c.lineJoin = 'round';
      c.beginPath();
      c.moveTo(x, y);
      for (let i = 0; i < 6; i++) {
        x += (r() - 0.5) * 34;
        y += p.skyHeight * 0.042;
        c.lineTo(x, y);
      }
      c.stroke();
    }
  }
}
