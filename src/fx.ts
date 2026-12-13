import type { DroppedFlake } from "./types.ts";

export type FxKind = "snow" | "star" | "heart" | "sparkle" | "confetti" | "ring";

interface Particle {
  kind: FxKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  age: number;
  life: number;
  rot: number;
  vrot: number;
  color: string;
}

const FIREWORK_COLORS = ["#ff5252", "#ffd94a", "#4ce08a", "#5ec8ff", "#ff82c4", "#ffffff"];

export class FxPool {
  private particles: Particle[] = [];
  private readonly maxCount = 550;

  clear(): void {
    this.particles.length = 0;
  }

  addDroppedFlakes(flakes: DroppedFlake[]): void {
    for (const f of flakes) {
      this.push({
        kind: "snow",
        x: f.x,
        y: f.y,
        vx: f.vx,
        vy: f.vy,
        r: f.r,
        age: 0,
        life: 1.4 + Math.random() * 0.8,
        rot: 0,
        vrot: 0,
        color: "#ffffff",
      });
    }
  }

  spawnSnowPuff(x: number, y: number, count = 10, speed = 110): void {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = (0.3 + Math.random() * 0.7) * speed;
      this.push({
        kind: "snow",
        x,
        y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - 40,
        r: 1.8 + Math.random() * 2.5,
        age: 0,
        life: 0.45 + Math.random() * 0.35,
        rot: 0,
        vrot: 0,
        color: "#ffffff",
      });
    }
  }

  spawnStars(x: number, y: number, count = 5): void {
    for (let i = 0; i < count; i++) {
      const a = -Math.PI + (Math.PI * (i + 0.5)) / count + (Math.random() - 0.5) * 0.3;
      const sp = 45 + Math.random() * 45;
      this.push({
        kind: "star",
        x,
        y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - 20,
        r: 4 + Math.random() * 2.5,
        age: 0,
        life: 0.75 + Math.random() * 0.25,
        rot: Math.random() * Math.PI,
        vrot: (Math.random() - 0.5) * 6,
        color: i % 2 === 0 ? "#ffd95a" : "#fff1a8",
      });
    }
  }

  spawnHearts(x: number, y: number, count = 3): void {
    for (let i = 0; i < count; i++) {
      this.push({
        kind: "heart",
        x: x + (Math.random() - 0.5) * 16,
        y: y - Math.random() * 6,
        vx: (Math.random() - 0.5) * 26,
        vy: -35 - Math.random() * 25,
        r: 4.5 + Math.random() * 2,
        age: 0,
        life: 0.9 + Math.random() * 0.35,
        rot: (Math.random() - 0.5) * 0.4,
        vrot: 0,
        color: i % 2 === 0 ? "#ff6b8b" : "#ff8fab",
      });
    }
  }

  spawnSparkles(x: number, y: number, count = 6): void {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = 25 + Math.random() * 40;
      this.push({
        kind: "sparkle",
        x,
        y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - 15,
        r: 3 + Math.random() * 2,
        age: 0,
        life: 0.5 + Math.random() * 0.3,
        rot: 0,
        vrot: 4,
        color: "#ffe9a0",
      });
    }
  }

  spawnFirework(x: number, y: number, count = 24): void {
    for (let i = 0; i < count; i++) {
      const a = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.15;
      const sp = 75 + Math.random() * 115;
      const col = FIREWORK_COLORS[i % FIREWORK_COLORS.length];
      this.push({
        kind: i % 3 === 0 ? "star" : "confetti",
        x,
        y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - 35,
        r: i % 3 === 0 ? 4.2 : 3.2,
        age: 0,
        life: 0.85 + Math.random() * 0.45,
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 10,
        color: col,
      });
    }
  }

  spawnAuroraRing(x: number, y: number): void {
    this.push({
      kind: "ring",
      x,
      y,
      vx: 0,
      vy: 0,
      r: 14,
      age: 0,
      life: 0.85,
      rot: 0,
      vrot: 0,
      color: "#5ff5c8",
    });
    this.spawnFirework(x, y, 18);
  }

  private push(p: Particle): void {
    if (this.particles.length >= this.maxCount) {
      this.particles.shift();
    }
    this.particles.push(p);
  }

  step(dt: number): void {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.age += dt;
      if (p.age >= p.life) {
        this.particles.splice(i, 1);
        continue;
      }
      if (p.kind === "snow") {
        p.vy += 420 * dt;
        p.vx *= 0.98;
      } else if (p.kind === "star") {
        p.vy += 120 * dt;
      } else if (p.kind === "confetti") {
        p.vy += 220 * dt;
        p.vx *= 0.97;
      } else if (p.kind === "heart") {
        p.vy *= 0.97;
      } else if (p.kind === "ring") {
        p.r += 110 * dt;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.rot += p.vrot * dt;
    }
  }

  draw(ctx: CanvasRenderingContext2D): void {
    for (const p of this.particles) {
      const alpha = Math.max(0, 1 - p.age / p.life);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);

      if (p.kind === "snow") {
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(0, 0, p.r, 0, Math.PI * 2);
        ctx.fill();
      } else if (p.kind === "star") {
        ctx.fillStyle = p.color;
        drawStar(ctx, p.r);
      } else if (p.kind === "heart") {
        ctx.fillStyle = p.color;
        drawHeart(ctx, p.r);
      } else if (p.kind === "confetti") {
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.r, -p.r * 0.5, p.r * 2, p.r);
      } else if (p.kind === "ring") {
        ctx.strokeStyle = p.color;
        ctx.lineWidth = 3.2 * alpha;
        ctx.beginPath();
        ctx.arc(0, 0, p.r, 0, Math.PI * 2);
        ctx.stroke();
      } else {
        ctx.strokeStyle = p.color;
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(-p.r, 0);
        ctx.lineTo(p.r, 0);
        ctx.moveTo(0, -p.r);
        ctx.lineTo(0, p.r);
        ctx.stroke();
      }
      ctx.restore();
    }
  }
}

function drawStar(ctx: CanvasRenderingContext2D, r: number): void {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const rad = i % 2 === 0 ? r : r * 0.45;
    const a = (i * Math.PI) / 5 - Math.PI / 2;
    if (i === 0) ctx.moveTo(Math.cos(a) * rad, Math.sin(a) * rad);
    else ctx.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
  }
  ctx.closePath();
  ctx.fill();
}

function drawHeart(ctx: CanvasRenderingContext2D, r: number): void {
  ctx.beginPath();
  ctx.moveTo(0, r * 0.65);
  ctx.bezierCurveTo(-r * 1.1, -r * 0.1, -r * 0.9, -r * 1.0, 0, -r * 0.35);
  ctx.bezierCurveTo(r * 0.9, -r * 1.0, r * 1.1, -r * 0.1, 0, r * 0.65);
  ctx.closePath();
  ctx.fill();
}
