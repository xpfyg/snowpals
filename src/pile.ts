import type { DroppedFlake, PileKind } from "./types.ts";

function hashId(id: string): number {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) {
    h ^= id.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return ((h >>> 0) % 1000) / 100;
}

const ADD_SPREAD: readonly [number, number][] = [
  [0, 0.55],
  [-1, 0.42],
  [1, 0.42],
  [-2, 0.25],
  [2, 0.25],
  [-3, 0.11],
  [3, 0.11],
];

export class Pile {
  readonly id: string;
  readonly kind: PileKind;
  x: number;
  y: number;
  w: number;
  readonly colW = 4;
  readonly max: number;
  readonly seed: number;
  h: Float32Array;
  caps: Float32Array;
  occ: Uint8Array;
  dirty = true;
  private cachedGrad: CanvasGradient | null = null;
  private cachedGradY = Number.NaN;
  private cachedMoundPaths: Path2D[] = [];
  private cachedRimPaths: Path2D[] = [];
  private cachedGlints: { x: number; y: number; col: number }[] = [];

  constructor(id: string, kind: PileKind, x: number, y: number, w: number, max?: number) {
    this.id = id;
    this.kind = kind;
    this.x = x;
    this.y = y;
    this.w = Math.max(4, w);
    this.max = max ?? (kind === "bar" ? 15 : 22);
    this.seed = hashId(id);
    const n = Math.max(1, Math.ceil(this.w / this.colW));
    this.h = new Float32Array(n);
    this.caps = new Float32Array(n);
    this.occ = new Uint8Array(n);
    this.rebuildCaps();
  }

  private rebuildCaps(): void {
    const n = this.caps.length;
    const taperSpan = Math.max(12, this.max * 2.2);
    for (let i = 0; i < n; i++) {
      const edgeDist = Math.min(i + 0.5, n - i - 0.5) * this.colW;
      const t = Math.min(1, edgeDist / taperSpan);
      const taper = Math.sqrt(Math.max(0, t));
      const wave =
        0.84 +
        0.14 * Math.sin(i * 0.085 + this.seed) +
        0.08 * Math.sin(i * 0.21 + this.seed * 1.7);
      this.caps[i] = Math.min(this.max, this.max * taper * wave);
    }
  }

  get count(): number {
    return this.h.length;
  }

  colX(i: number): number {
    return this.x + (i + 0.5) * this.colW;
  }

  private colIndex(wx: number): number {
    return Math.floor((wx - this.x) / this.colW);
  }

  containsX(wx: number): boolean {
    return wx >= this.x && wx <= this.x + this.w;
  }

  isOccludedAt(wx: number): boolean {
    const idx = this.colIndex(wx);
    if (idx < 0 || idx >= this.h.length) return true;
    return this.occ[idx] !== 0;
  }

  add(wx: number, amt: number): void {
    const idx = this.colIndex(wx);
    if (idx < 0 || idx >= this.h.length) return;
    if (this.occ[idx]) return;
    for (const [offset, weight] of ADD_SPREAD) {
      const j = idx + offset;
      if (j < 0 || j >= this.h.length || this.occ[j]) continue;
      const next = Math.min(this.caps[j], this.h[j] + amt * weight);
      if (next !== this.h[j]) {
        this.h[j] = next;
        this.dirty = true;
      }
    }
  }

  /** Create a soft critter footprint indentation, gently nudging snow to the sides. */
  dent(wx: number, depth = 1.3): void {
    const idx = this.colIndex(wx);
    if (idx < 0 || idx >= this.h.length || this.occ[idx]) return;
    const avail = this.h[idx];
    if (avail < 1.2) return;
    const press = Math.min(depth, avail * 0.55);
    this.h[idx] = Math.max(0, avail - press);
    const rim = press * 0.24;
    if (idx - 2 >= 0 && !this.occ[idx - 2]) {
      this.h[idx - 2] = Math.min(this.caps[idx - 2], this.h[idx - 2] + rim);
    }
    if (idx + 2 < this.h.length && !this.occ[idx + 2]) {
      this.h[idx + 2] = Math.min(this.caps[idx + 2], this.h[idx + 2] + rim);
    }
    this.dirty = true;
  }

  heightAt(wx: number): number {
    if (!this.containsX(wx)) return 0;
    const f = (wx - this.x) / this.colW - 0.5;
    const i0 = Math.max(0, Math.min(this.h.length - 1, Math.floor(f)));
    const i1 = Math.max(0, Math.min(this.h.length - 1, i0 + 1));
    if (this.occ[i0] && this.occ[i1]) return 0;
    const t = Math.max(0, Math.min(1, f - i0));
    const h0 = this.occ[i0] ? 0 : this.h[i0];
    const h1 = this.occ[i1] ? 0 : this.h[i1];
    return h0 * (1 - t) + h1 * t;
  }

  surfaceY(wx: number): number {
    return this.y - this.heightAt(wx);
  }

  avgHeight(fromX: number, toX: number): number {
    const lo = Math.max(0, this.colIndex(Math.min(fromX, toX)));
    const hi = Math.min(this.h.length - 1, this.colIndex(Math.max(fromX, toX)));
    if (hi < lo) return 0;
    let sum = 0;
    let cnt = 0;
    for (let i = lo; i <= hi; i++) {
      if (!this.occ[i]) {
        sum += this.h[i];
        cnt++;
      }
    }
    return cnt > 0 ? sum / cnt : 0;
  }

  totalSnow(): number {
    let sum = 0;
    for (let i = 0; i < this.h.length; i++) {
      sum += this.h[i];
    }
    return sum;
  }

  take(wx: number, radius: number, amt: number): number {
    const lo = Math.max(0, this.colIndex(wx - radius));
    const hi = Math.min(this.h.length - 1, this.colIndex(wx + radius));
    if (hi < lo) return 0;
    let avail = 0;
    for (let i = lo; i <= hi; i++) {
      if (!this.occ[i]) avail += this.h[i];
    }
    if (avail <= 0.001) return 0;
    const want = Math.min(amt, avail);
    const ratio = want / avail;
    let taken = 0;
    for (let i = lo; i <= hi; i++) {
      if (!this.occ[i]) {
        const d = this.h[i] * ratio;
        this.h[i] -= d;
        taken += d;
      }
    }
    if (taken > 0) this.dirty = true;
    return taken;
  }

  /** Collect snow proportionally across the swept horizontal path of a rolling snowball. Returns collected snow area (px^2). */
  sweepTake(fromX: number, toX: number, ballRadius: number): number {
    const moved = Math.abs(toX - fromX);
    if (moved <= 0.01) return 0;
    const pad = Math.max(3, ballRadius * 0.8);
    const lo = Math.max(0, this.colIndex(Math.min(fromX, toX) - pad));
    const hi = Math.min(this.h.length - 1, this.colIndex(Math.max(fromX, toX) + pad));
    if (hi < lo) return 0;
    const frac = Math.min(0.62, (0.62 * moved) / Math.max(6, 1.5 * ballRadius));
    let collected = 0;
    for (let i = lo; i <= hi; i++) {
      if (this.occ[i] || this.h[i] <= 0.02) continue;
      const d = this.h[i] * frac;
      this.h[i] -= d;
      collected += d;
    }
    if (collected > 0) this.dirty = true;
    return collected * this.colW;
  }

  relax(dt: number): void {
    const threshold = 0.9;
    const factor = Math.min(1, dt * 15) * 0.3;
    for (let i = 0; i < this.h.length - 1; i++) {
      if (this.occ[i] || this.occ[i + 1]) continue;
      const diff = this.h[i] - this.h[i + 1];
      if (diff > threshold) {
        const move = (diff - threshold) * factor;
        this.h[i] -= move;
        this.h[i + 1] += move;
        if (move > 0.025) this.dirty = true;
      } else if (diff < -threshold) {
        const move = (-diff - threshold) * factor;
        this.h[i + 1] -= move;
        this.h[i] += move;
        if (move > 0.025) this.dirty = true;
      }
    }
  }

  resize(newX: number, newW: number): void {
    const clampedW = Math.max(4, newW);
    const n = Math.max(1, Math.ceil(clampedW / this.colW));
    const nextH = new Float32Array(n);
    const nextOcc = new Uint8Array(n);
    for (let i = 0; i < n; i++) {
      const wx = newX + (i + 0.5) * this.colW;
      const oldIdx = this.colIndex(wx);
      if (oldIdx >= 0 && oldIdx < this.h.length) {
        nextH[i] = this.h[oldIdx];
        nextOcc[i] = this.occ[oldIdx];
      }
    }
    this.x = newX;
    this.w = clampedW;
    this.h = nextH;
    this.caps = new Float32Array(n);
    this.occ = nextOcc;
    this.rebuildCaps();
    for (let i = 0; i < n; i++) {
      if (this.h[i] > this.caps[i]) this.h[i] = this.caps[i];
    }
    this.dirty = true;
  }

  clear(): void {
    this.h.fill(0);
    this.dirty = true;
  }

  toDroppedFlakes(vxBias = 0): DroppedFlake[] {
    const out: DroppedFlake[] = [];
    for (let i = 0; i < this.h.length; i += 2) {
      const hi = this.h[i];
      if (hi > 1 && !this.occ[i]) {
        const count = Math.min(4, Math.ceil(hi / 4));
        const cx = this.colX(i);
        for (let k = 0; k < count; k++) {
          out.push({
            x: cx + (Math.random() - 0.5) * this.colW * 2,
            y: this.y - Math.random() * hi,
            vx: vxBias + (Math.random() - 0.5) * 90,
            vy: -30 - Math.random() * 70,
            r: 1.8 + Math.random() * 2.0,
          });
        }
      }
    }
    return out;
  }

  private rebuildPaths(): void {
    this.cachedMoundPaths.length = 0;
    this.cachedRimPaths.length = 0;
    this.cachedGlints.length = 0;
    this.dirty = false;

    if (this.totalSnow() < 1) return;

    const baseY = this.y + 1.0;
    const n = this.h.length;
    let i = 0;
    while (i < n) {
      while (i < n && (this.occ[i] || this.h[i] < 0.35)) i++;
      if (i >= n) break;
      const start = i;
      while (i < n && !this.occ[i] && this.h[i] >= 0.35) i++;
      const end = i - 1;
      if (end < start) continue;

      const leftX = this.x + start * this.colW;
      const rightX = Math.min(this.x + this.w, this.x + (end + 1) * this.colW);
      const firstX = this.colX(start);
      const firstY = this.y - this.h[start];
      const lastX = this.colX(end);
      const lastY = this.y - this.h[end];

      const rim = new Path2D();
      rim.moveTo(leftX, baseY);
      rim.quadraticCurveTo(leftX, firstY + this.h[start] * 0.45, firstX, firstY);
      for (let c = start + 1; c <= end; c++) {
        const prevX = this.colX(c - 1);
        const prevY = this.y - this.h[c - 1];
        const cx = this.colX(c);
        const cy = this.y - this.h[c];
        rim.quadraticCurveTo(prevX, prevY, (prevX + cx) * 0.5, (prevY + cy) * 0.5);
        if (this.h[c] > 3.5 && (c * 7) % 11 === 0) {
          this.cachedGlints.push({ x: cx, y: cy + 1.2, col: c });
        }
      }
      rim.lineTo(lastX, lastY);
      rim.quadraticCurveTo(rightX, lastY + this.h[end] * 0.45, rightX, baseY);

      const mound = new Path2D(rim);
      mound.closePath();

      this.cachedMoundPaths.push(mound);
      this.cachedRimPaths.push(rim);
    }
  }

  draw(ctx: CanvasRenderingContext2D, simTime = 0): void {
    if (this.dirty) {
      this.rebuildPaths();
    }
    if (this.cachedMoundPaths.length === 0) return;

    const baseY = this.y + 1.0;
    if (!this.cachedGrad || this.cachedGradY !== this.y) {
      const grad = ctx.createLinearGradient(0, this.y - this.max, 0, baseY);
      grad.addColorStop(0, "rgba(255, 252, 245, 0.98)");
      grad.addColorStop(0.66, "rgba(240, 247, 255, 0.96)");
      grad.addColorStop(1, "rgba(196, 216, 244, 0.94)");
      this.cachedGrad = grad;
      this.cachedGradY = this.y;
    }

    // Layer 1: Moonlit cool-blue under-shadow
    ctx.save();
    ctx.translate(0, 2.0);
    ctx.fillStyle = "rgba(118, 146, 206, 0.80)";
    for (const mound of this.cachedMoundPaths) {
      ctx.fill(mound);
    }
    ctx.restore();

    // Layer 2: Plush creamy-white snow body
    ctx.fillStyle = this.cachedGrad;
    for (const mound of this.cachedMoundPaths) {
      ctx.fill(mound);
    }

    // Layer 3: Warm candle-lit top crest highlight + sparse twinkling ice glints
    ctx.save();
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.strokeStyle = "rgba(255, 226, 154, 0.72)";
    ctx.lineWidth = 2.2;
    for (const rim of this.cachedRimPaths) {
      ctx.stroke(rim);
    }
    ctx.strokeStyle = "rgba(255, 255, 255, 0.96)";
    ctx.lineWidth = 1.0;
    for (const rim of this.cachedRimPaths) {
      ctx.stroke(rim);
    }

    ctx.fillStyle = "#fff8d6";
    for (const g of this.cachedGlints) {
      const twinkle = Math.sin(simTime * 3.2 + g.col * 1.9) * 1.6 - 0.6;
      if (twinkle > 0.08) {
        const gl = Math.min(1, twinkle);
        ctx.globalAlpha = gl * 0.9;
        ctx.beginPath();
        ctx.arc(g.x, g.y, 1.3 + gl * 0.8, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }
}
