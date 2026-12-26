export interface Motion {
  y: number;
  v: number;
}

const STIFFNESS = 230;
const DAMPING = 27;

/** Feder zum Ziel, in kleinen Schritten gerechnet, damit sie auch bei wenigen Bildern stabil bleibt */
export function spring({ y, v }: Motion, goal: number, dt: number): Motion {
  if (Math.abs(y - goal) <= 0.05 && Math.abs(v) <= 0.5) return { y: goal, v: 0 };
  const steps = Math.max(1, Math.ceil(dt / 0.006));
  const h = dt / steps;
  for (let i = 0; i < steps; i++) {
    v += (-STIFFNESS * (y - goal) - DAMPING * v) * h;
    y += v * h;
  }
  return { y, v };
}

/** Gummiband: jenseits der Grenzen folgt das Blatt nur noch zäh */
export function rubber(y: number, min: number, max: number): number {
  if (y < min) return min - (min - y) ** 0.72;
  if (y > max) return max + (y - max) ** 0.72;
  return y;
}

/**
 * Schafft das Gerät die Bilder nicht, wird die Landschaft gröber gezeichnet statt ruckelig.
 * Hilft das nicht (etwa weil der Stromsparmodus 30 Bilder vorgibt), geht es zurück auf volle Schärfe.
 */
export class FrameBudget {
  private slow = 0;
  private tried = 0;
  quality = 1;

  /** Nimmt die Dauer eines Bildes in Sekunden, meldet `true`, wenn sich die Qualität geändert hat */
  sample(seconds: number): boolean {
    if (seconds > 0.2 || this.tried > 2) return false;
    this.slow = this.slow * 0.98 + (seconds > 0.023 ? 0.02 : 0);
    if (this.slow < 0.6) return false;
    this.slow = 0;
    this.tried++;
    this.quality = this.tried > 2 ? 1 : this.quality * 0.72;
    return true;
  }
}
