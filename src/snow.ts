import type { Intensity } from "./types.ts";
import type { World } from "./world.ts";

interface Flake {
  x: number;
  y: number;
  r: number;
  vy: number;
  layer: 0 | 1 | 2; // 0=far, 1=mid, 2=near
  phase: number;
  swayAmp: number;
  swayFreq: number;
  crystal: boolean;
}

const COUNTS: Record<Intensity, number> = {
  small: 120,
  medium: 300,
  large: 600,
};

export class SnowSystem {
  private flakes: Flake[] = [];
  private targetCount = COUNTS.medium;
  private wind = 8;
  private windTarget = 10;
  private windTimer = 4;
  private t = 0;

  setIntensity(intensity: Intensity, w: number, h: number): void {
    this.targetCount = COUNTS[intensity];
    this.syncCount(w, h);
  }

  private syncCount(w: number, h: number): void {
    while (this.flakes.length < this.targetCount) {
      this.flakes.push(this.makeFlake(w, h, true));
    }
    if (this.flakes.length > this.targetCount) {
      this.flakes.length = this.targetCount;
    }
  }

  private makeFlake(w: number, h: number, randomY: boolean): Flake {
    const roll = Math.random();
    const layer: 0 | 1 | 2 = roll < 0.35 ? 0 : roll < 0.72 ? 1 : 2;
    let r: number;
    let vy: number;
    let swayAmp: number;
    if (layer === 0) {
      r = 1.0 + Math.random() * 0.6;
      vy = 25 + Math.random() * 15;
      swayAmp = 8 + Math.random() * 8;
    } else if (layer === 1) {
      r = 1.6 + Math.random() * 0.8;
      vy = 40 + Math.random() * 30;
      swayAmp = 14 + Math.random() * 12;
    } else {
      r = 2.4 + Math.random() * 1.2;
      vy = 70 + Math.random() * 40;
      swayAmp = 20 + Math.random() * 16;
    }
    return {
      x: Math.random() * w,
      y: randomY ? Math.random() * h : -8 - Math.random() * 40,
      r,
      vy,
      layer,
      phase: Math.random() * Math.PI * 2,
      swayAmp,
      swayFreq: 0.7 + Math.random() * 0.8,
      crystal: layer === 2 && Math.random() < 0.18,
    };
  }

  step(dt: number, world: World): void {
    const w = world.screenW;
    const h = world.screenH;
    this.syncCount(w, h);
    this.t += dt;

    this.windTimer -= dt;
    if (this.windTimer <= 0) {
      this.windTimer = 5 + Math.random() * 7;
      this.windTarget = (Math.random() - 0.5) * 34;
    }
    this.wind += (this.windTarget - this.wind) * Math.min(1, dt * 0.6);

    const piles = world.getAllPiles();

    for (const f of this.flakes) {
      const prevY = f.y;
      const sway = Math.sin(this.t * f.swayFreq + f.phase) * f.swayAmp;
      const windScale = f.layer === 0 ? 0.45 : f.layer === 1 ? 0.75 : 1.0;
      f.x += (this.wind * windScale + sway * 0.4) * dt;
      f.y += f.vy * dt;

      if (f.x < -10) f.x += w + 20;
      if (f.x > w + 10) f.x -= w + 20;

      // Near-layer flakes land on snow piles
      if (f.layer === 2) {
        let landed = false;
        for (const p of piles) {
          if (!p.containsX(f.x) || p.isOccludedAt(f.x)) continue;
          const sy = p.surfaceY(f.x);
          if (prevY <= sy + 1 && f.y >= sy) {
            p.add(f.x, 0.38);
            landed = true;
            break;
          }
        }
        if (landed) {
          f.x = Math.random() * w;
          f.y = -6 - Math.random() * 20;
          continue;
        }
      }

      if (f.y > h + 8) {
        f.x = Math.random() * w;
        f.y = -6 - Math.random() * 20;
      }
    }
  }

  draw(ctx: CanvasRenderingContext2D): void {
    const alphas = [0.42, 0.68, 0.92];
    for (let layer = 0; layer < 3; layer++) {
      ctx.fillStyle = `rgba(255, 255, 255, ${alphas[layer]})`;
      ctx.beginPath();
      for (const f of this.flakes) {
        if (f.layer !== layer || f.crystal) continue;
        ctx.moveTo(f.x + f.r, f.y);
        ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
      }
      ctx.fill();
    }

    // Draw near-layer crystal flakes separately
    ctx.strokeStyle = "rgba(255, 255, 255, 0.92)";
    ctx.lineWidth = 1;
    for (const f of this.flakes) {
      if (!f.crystal) continue;
      ctx.save();
      ctx.translate(f.x, f.y);
      ctx.rotate(this.t * 0.8 + f.phase);
      const arm = f.r * 1.45;
      ctx.beginPath();
      for (let k = 0; k < 3; k++) {
        const a = (k * Math.PI) / 3;
        ctx.moveTo(-Math.cos(a) * arm, -Math.sin(a) * arm);
        ctx.lineTo(Math.cos(a) * arm, Math.sin(a) * arm);
      }
      ctx.stroke();
      ctx.restore();
    }
  }
}
