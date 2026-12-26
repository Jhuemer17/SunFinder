import { smooth, TAU } from '../core/math';
import { css, LAMP, mix, NIGHT, WHITE, type Rgb } from './color';
import type { Painter } from './painter';
import type { House, Item, Tower, Tree } from './scene';

let shapes: { pine: Path2D; round: Path2D } | undefined;
function treeShapes() {
  if (shapes) return shapes;
  const pine = new Path2D();
  for (const [base, w, h] of [[-8, 13, 20], [-20, 11, 18], [-32, 8, 16]] as const) {
    pine.moveTo(-w, base);
    pine.lineTo(0, base - h);
    pine.lineTo(w, base);
    pine.closePath();
  }
  const round = new Path2D();
  for (const [x, y, r] of [[0, -30, 15], [-9, -21, 11], [9, -21, 11]] as const) {
    round.moveTo(x + r, y);
    round.arc(x, y, r, 0, TAU);
  }
  return (shapes = { pine, round });
}

/** Zeichnet eine Baumreihe; Farben und Verläufe gelten für die ganze Reihe */
export function treePainter(p: Painter, haze: number): (tree: Tree, y: number) => void {
  const { wind } = p.env;
  const paint = (color: Rgb) => ({
    stem: css(p.tint([120, 88, 70], haze)),
    leaf: p.vertical(-54, -6, css(p.tint(mix(color, WHITE, 0.16), haze, 0.75)), css(p.tint(color, haze, 0.25))),
  });
  const paints = { pine: paint([14, 112, 58]), round: paint([66, 172, 48]) };
  return (tree, y) => {
    const { c } = p;
    const { stem, leaf } = paints[tree.kind];
    c.save();
    c.translate(tree.x, y + 2);
    c.scale(tree.scale, tree.scale);
    c.rotate(Math.sin(p.time * (1 + wind) + tree.phase) * (0.012 + 0.03 * wind));
    c.fillStyle = stem;
    c.fillRect(-2, -12, 4, 14);
    c.fillStyle = c.strokeStyle = leaf;
    c.lineJoin = 'round';
    c.lineWidth = 6;
    const shape = treeShapes()[tree.kind];
    if (tree.kind === 'pine') c.stroke(shape);
    c.fill(shape);
    c.restore();
  };
}

const HUT: Omit<House, 'x'> = { type: 'house', scale: 0.82, width: 42, height: 20, wall: [196, 150, 112], roof: [122, 82, 72], smoke: true, phase: 3 };

export function paintItem(p: Painter, item: Item, y: number, haze: number): void {
  if (item.type === 'house') return house(p, item, y, haze);
  if (item.type === 'hut') return house(p, { ...HUT, x: item.x }, y, haze);
  if (item.type === 'lake') return lake(p, item.x, y);
  const { c } = p;
  c.save();
  c.translate(item.x, y + 6);
  if (item.type === 'tower') tower(p, item, haze);
  else if (item.type === 'dom') stephansdom(p, haze);
  else if (item.type === 'wheel') riesenrad(p, haze);
  else church(p, haze);
  c.restore();
}

/** Dachform mit weich gerundeten Kanten */
function softPolygon(c: CanvasRenderingContext2D, color: string, line: number, points: readonly (readonly [number, number])[]): void {
  c.fillStyle = c.strokeStyle = color;
  c.lineJoin = 'round';
  c.lineWidth = line;
  c.beginPath();
  points.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
  c.closePath();
  c.stroke();
  c.fill();
}

function house(p: Painter, o: House, y: number, haze: number): void {
  const { c, sky, env, time } = p;
  const { width: w, height: h } = o;
  const wall = p.tint(o.wall, haze);
  const roof = css(p.tint(o.roof, haze, 0.92));
  c.save();
  c.translate(o.x, y + 5);
  c.scale(o.scale, o.scale);
  c.fillStyle = roof;
  p.roundRect(w * 0.2, -h - 20, 6, 14, 2);
  if (o.smoke && haze < 0.2) {
    for (let i = 0; i < 4; i++) {
      const t = (time * 0.22 + o.phase + i / 4) % 1;
      c.fillStyle = css(mix(sky.bottom, WHITE, 0.5), 0.42 * (1 - t) * smooth(0, 0.15, t));
      p.circle(w * 0.2 + 3 + t * t * 26 * (0.4 + env.wind), -h - 22 - t * 36, 2.5 + t * 7);
    }
  }
  c.fillStyle = css(wall);
  p.roundRect(-w / 2, -h, w, h, 4);
  softPolygon(c, roof, 6, [[-w / 2 - 1, -h], [0, -h - 15], [w / 2 + 1, -h]]);
  p.window(-w / 2 + 7, -h + 8, 8, 9, 1, wall);
  p.window(w / 2 - 15, -h + 8, 8, 9, o.phase > 2 ? 1 : 0.15, wall);
  c.fillStyle = css(p.tint([140, 98, 80], haze));
  p.roundRect(-4, -13, 8, 13, [4, 4, 0, 0]);
  c.restore();
}

function windows(o: Tower): { lit: Path2D; unlit: Path2D } {
  if (o.lit && o.unlit) return { lit: o.lit, unlit: o.unlit };
  const lit = (o.lit = new Path2D());
  const unlit = (o.unlit = new Path2D());
  const columns = Math.max(2, Math.floor((o.width - 8) / 9));
  const x0 = -(columns * 9 - 4) / 2;
  let k = o.seed;
  for (let y = -o.height + 11; y < -8; y += 11) {
    for (let i = 0; i < columns; i++, k++) (((k * 7919) % 97) / 97 < 0.5 ? lit : unlit).roundRect(x0 + i * 9, y, 5, 6, 1.6);
  }
  return { lit, unlit };
}

function tower(p: Painter, o: Tower, haze: number): void {
  const { c, sky } = p;
  const color = p.tint(o.color, haze);
  c.fillStyle = p.vertical(-o.height, 0, css(p.tint(mix(o.color, WHITE, 0.16), haze, 0.3)), css(color));
  p.roundRect(-o.width / 2, -o.height, o.width, o.height + 14, [o.radius, o.radius, 0, 0]);
  const { lit, unlit } = windows(o);
  c.fillStyle = css(mix(mix(color, WHITE, 0.24 * (1 - sky.night)), LAMP, p.glow * 0.92));
  c.fill(lit);
  c.fillStyle = css(mix(color, sky.night > 0.5 ? NIGHT : WHITE, 0.2));
  c.fill(unlit);
}

function stephansdom(p: Painter, haze: number): void {
  const { c } = p;
  const stone: Rgb = [216, 196, 172];
  const color = css(p.tint(stone, haze));
  softPolygon(c, css(p.tint([30, 142, 108], haze, 0.8)), 4, [[4, -44], [14, -74], [50, -74], [58, -44]]);
  c.fillStyle = color;
  p.roundRect(2, -46, 58, 60, 3);
  p.roundRect(-14, -78, 18, 92, 3);
  softPolygon(c, color, 4, [[-13, -78], [-5, -134], [3, -78]]);
  for (let i = 0; i < 4; i++) p.window(10 + i * 12, -34, 5, 18, 0.9, p.tint(stone, haze));
}

function riesenrad(p: Painter, haze: number): void {
  const { c } = p;
  const R = 42;
  const cy = -58;
  const color = css(p.tint([228, 48, 44], haze));
  const cabin = css(mix(p.tint([250, 235, 220], haze), LAMP, p.glow));
  const spoke = (i: number) => p.time * 0.07 + (i * TAU) / 12;
  c.strokeStyle = color;
  c.lineCap = 'round';
  c.lineWidth = 3.4;
  c.beginPath();
  c.moveTo(-20, 8);
  c.lineTo(0, cy);
  c.lineTo(20, 8);
  c.stroke();
  c.lineWidth = 2.6;
  c.beginPath();
  c.arc(0, cy, R, 0, TAU);
  c.stroke();
  c.lineWidth = 0.9;
  c.beginPath();
  for (let i = 0; i < 12; i++) {
    c.moveTo(0, cy);
    c.lineTo(Math.cos(spoke(i)) * R, cy + Math.sin(spoke(i)) * R);
  }
  c.stroke();
  for (let i = 0; i < 12; i++) {
    const x = Math.cos(spoke(i)) * R;
    const y = cy + Math.sin(spoke(i)) * R;
    c.fillStyle = color;
    p.roundRect(x - 5, y - 1, 10, 9, 3);
    c.fillStyle = cabin;
    p.roundRect(x - 3, y + 1, 6, 4, 1.5);
  }
  c.fillStyle = color;
  p.circle(0, cy, 5);
}

function church(p: Painter, haze: number): void {
  const { c } = p;
  const wall = p.tint([250, 244, 232], haze);
  c.scale(0.86, 0.86);
  c.fillStyle = css(wall);
  p.roundRect(4, -32, 46, 40, 3);
  p.roundRect(-12, -72, 20, 80, 4);
  softPolygon(c, css(p.tint([214, 70, 44], haze, 0.9)), 5, [[8, -32], [16, -48], [44, -48], [51, -32]]);
  c.fillStyle = css(p.tint([24, 160, 128], haze, 0.6)); // Zwiebelturm
  c.beginPath();
  c.moveTo(-13, -71);
  c.bezierCurveTo(-17, -88, -5, -87, -3.5, -98);
  c.bezierCurveTo(-3, -103, -1, -103, -0.5, -98);
  c.bezierCurveTo(1, -87, 13, -88, 9, -71);
  c.closePath();
  c.fill();
  p.roundRect(-2.8, -114, 1.8, 16, 1);
  p.window(-5, -62, 6, 11, 1, wall);
  for (let i = 0; i < 3; i++) p.window(14 + i * 11, -24, 5, 13, 0.9, wall);
}

function lake(p: Painter, x: number, ground: number): void {
  const { c, sky, time } = p;
  const y = ground + 23;
  c.fillStyle = p.vertical(y - 13, y + 13, css(mix(sky.bottom, sky.mid, 0.35)), css(sky.mid));
  c.beginPath();
  c.ellipse(x, y, 66, 13, 0, 0, TAU);
  c.fill();
  c.strokeStyle = css(mix(sky.bottom, WHITE, 0.5), 0.65);
  c.lineWidth = 1.6;
  c.lineCap = 'round';
  for (let i = 0; i < 5; i++) {
    const w = 7 + 5 * Math.sin(time * 0.9 + i * 2);
    const wx = x - 36 + i * 17 + Math.sin(time * 0.3 + i) * 4;
    const wy = y - 5 + ((i * 7) % 12);
    c.beginPath();
    c.moveTo(wx - w, wy);
    c.lineTo(wx + w, wy);
    c.stroke();
  }
}
