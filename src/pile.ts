import type { DroppedFlake, PileKind } from "./types.ts";

export class Pile {
  readonly id: string;
  readonly kind: PileKind;
  x: number;
  y: number;
  w: number;
  readonly colW = 4;
  readonly max: number;
  h: Float32Array;
  occ: Uint8Array;
  private cachedGrad: CanvasGradient | null = null;
  private cachedGradY = Number.NaN;

  constructor(id: string, kind: PileKind, x: number, y: number, w: number, max?: number) {
    this.id = id;
    this.kind = kind;
    this.x = x;
    this.y = y;
    this.w = Math.max(4, w);
    this.max = max ?? (kind === "bar" ? 12 : 18);
    const n = Math.max(1, Math.ceil(this.w / this.colW));
    this.h = new Float32Array(n);
    this.occ = new Uint8Array(n);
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
    // Slight soft spread to immediate neighbors for organic mounds
    const centerAmt = amt * 0.6;
    const sideAmt = amt * 0.2;
    this.h[idx] = Math.min(this.max, this.h[idx] + centerAmt);
    if (idx > 0 && !this.occ[idx - 1]) {
      this.h[idx - 1] = Math.min(this.max, this.h[idx - 1] + sideAmt);
    }
    if (idx + 1 < this.h.length && !this.occ[idx + 1]) {
      this.h[idx + 1] = Math.min(this.max, this.h[idx + 1] + sideAmt);
    }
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
    return taken;
  }

  relax(dt: number): void {
    const threshold = 2.5;
    const factor = Math.min(1, dt * 15) * 0.3;
    // Left-to-right then right-to-left pass for symmetric conservation
    for (let i = 0; i < this.h.length - 1; i++) {
      if (this.occ[i] || this.occ[i + 1]) continue;
      const diff = this.h[i] - this.h[i + 1];
      if (diff > threshold) {
        const move = (diff - threshold) * factor;
        this.h[i] -= move;
        this.h[i + 1] += move;
      } else if (diff < -threshold) {
        const move = (-diff - threshold) * factor;
        this.h[i + 1] -= move;
        this.h[i] += move;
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
    this.occ = nextOcc;
  }

  clear(): void {
    this.h.fill(0);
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

  draw(ctx: CanvasRenderingContext2D): void {
    if (this.totalSnow() < 1) return;

    const baseY = this.y + 1.2;
    if (!this.cachedGrad || this.cachedGradY !== this.y) {
      const grad = ctx.createLinearGradient(0, this.y - this.max, 0, baseY);
      grad.addColorStop(0, "rgba(255, 255, 255, 0.96)");
      grad.addColorStop(0.75, "rgba(236, 245, 255, 0.94)");
      grad.addColorStop(1, "rgba(202, 224, 246, 0.9)");
      this.cachedGrad = grad;
      this.cachedGradY = this.y;
    }

    const n = this.h.length;
    let i = 0;
    while (i < n) {
      // Skip occluded or empty columns
      while (i < n && (this.occ[i] || this.h[i] < 0.35)) i++;
      if (i >= n) break;
      const start = i;
      while (i < n && !this.occ[i] && this.h[i] >= 0.35) i++;
      const end = i - 1;
      if (end < start) continue;

      const leftX = this.x + start * this.colW;
      const rightX = Math.min(this.x + this.w, this.x + (end + 1) * this.colW);

      ctx.beginPath();
      ctx.moveTo(leftX, baseY);
      ctx.lineTo(leftX, this.y - this.h[start] * 0.45);

      for (let c = start; c <= end; c++) {
        const cx = this.colX(c);
        const cy = this.y - this.h[c];
        if (c === start) {
          ctx.lineTo(cx, cy);
        } else {
          const prevX = this.colX(c - 1);
          const prevY = this.y - this.h[c - 1];
          const midX = (prevX + cx) * 0.5;
          const midY = (prevY + cy) * 0.5;
          ctx.quadraticCurveTo(prevX, prevY, midX, midY);
        }
      }
      const lastX = this.colX(end);
      const lastY = this.y - this.h[end];
      ctx.lineTo(lastX, lastY);
      ctx.lineTo(rightX, this.y - this.h[end] * 0.45);
      ctx.lineTo(rightX, baseY);
      ctx.closePath();

      ctx.fillStyle = this.cachedGrad;
      ctx.fill();

      // Subtle top rim highlight
      ctx.strokeStyle = "rgba(255, 255, 255, 0.95)";
      ctx.lineWidth = 1;
      ctx.stroke();
    }
  }
}
