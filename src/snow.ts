import { getSprites } from "./sprites.ts";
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
  small: 100,
  medium: 220,
  large: 450,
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
      r = 1.2 + Math.random() * 0.7;
      vy = 24 + Math.random() * 16;
      swayAmp = 8 + Math.random() * 8;
    } else if (layer === 1) {
      r = 1.9 + Math.random() * 0.9;
      vy = 42 + Math.random() * 28;
      swayAmp = 14 + Math.random() * 12;
    } else {
      r = 2.7 + Math.random() * 1.3;
      vy = 72 + Math.random() * 40;
      swayAmp = 20 + Math.random() * 16;
    }
    const crystal =
      (layer === 2 && Math.random() < 0.2) || (layer === 1 && Math.random() < 0.08);
    return {
      x: Math.random() * w,
      y: randomY ? Math.random() * h : -10 - Math.random() * 40,
      r,
      vy,
      layer,
      phase: Math.random() * Math.PI * 2,
      swayAmp,
      swayFreq: 0.7 + Math.random() * 0.8,
      crystal,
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

      if (f.x < -14) f.x += w + 28;
      if (f.x > w + 14) f.x -= w + 28;

      if (f.layer === 2) {
        let landed = false;
        for (const p of piles) {
          if (!p.containsX(f.x) || p.isOccludedAt(f.x)) continue;
          const sy = p.surfaceY(f.x);
          if (prevY <= sy + 1 && f.y >= sy) {
            p.add(f.x, 0.55);
            landed = true;
            break;
          }
        }
        if (landed) {
          f.x = Math.random() * w;
          f.y = -8 - Math.random() * 20;
          continue;
        }
      }

      if (f.y > h + 10) {
        f.x = Math.random() * w;
        f.y = -8 - Math.random() * 20;
      }
    }
  }

  draw(ctx: CanvasRenderingContext2D): void {
    const { softFlake, crystalFrames } = getSprites();

    ctx.save();

    // Layer 0 (tiny distant flakes): single batched path (zero drawImage overhead!)
    ctx.fillStyle = "rgba(255, 252, 244, 0.46)";
    ctx.beginPath();
    for (const f of this.flakes) {
      if (f.layer !== 0) continue;
      ctx.moveTo(f.x + f.r, f.y);
      ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
    }
    ctx.fill();

    // Layers 1 & 2 round soft-halo flakes via tiny 24x24 sprite
    const alphas = [0.48, 0.76, 0.96];
    for (let layer = 1; layer < 3; layer++) {
      ctx.globalAlpha = alphas[layer];
      for (const f of this.flakes) {
        if (f.layer !== layer || f.crystal) continue;
        const sz = f.r * 3.5;
        ctx.drawImage(softFlake, f.x - sz * 0.5, f.y - sz * 0.5, sz, sz);
      }
    }

    // Crystal snowflakes using 6 pre-rotated 36x36 frames (zero save/translate/rotate per flake!)
    const sector = Math.PI / 3;
    const step = Math.PI / 18;
    ctx.globalAlpha = 0.92;
    for (const f of this.flakes) {
      if (!f.crystal) continue;
      const angle = this.t * 0.7 + f.phase;
      const wrapped = ((angle % sector) + sector) % sector;
      const idx = Math.min(5, Math.floor(wrapped / step));
      const sz = f.r * 4.4;
      ctx.drawImage(crystalFrames[idx], f.x - sz * 0.5, f.y - sz * 0.5, sz, sz);
    }
    ctx.restore();
  }
}
