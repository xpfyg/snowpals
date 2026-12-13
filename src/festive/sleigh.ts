import type { FxPool } from "../fx.ts";
import { getSprites } from "../sprites.ts";
import type { World } from "../world.ts";
import type { GiftManager } from "./gifts.ts";

interface ActiveSleigh {
  x: number;
  y: number;
  baseY: number;
  dir: 1 | -1;
  speed: number;
  age: number;
  dropXs: number[];
}

interface ActiveMeteor {
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
  life: number;
}

export class SkyEventsManager {
  sleigh: ActiveSleigh | null = null;
  meteors: ActiveMeteor[] = [];
  private sleighTimer = 18; // First Santa flyby 18s after launch
  private meteorTimer = 18;
  private enabled = true;

  setEnabled(on: boolean): void {
    this.enabled = on;
    if (!on) {
      this.sleigh = null;
      this.meteors.length = 0;
    }
  }

  summonSanta(world: World): void {
    const dir: 1 | -1 = Math.random() < 0.5 ? 1 : -1;
    const margin = 230;
    const startX = dir === 1 ? -margin : world.screenW + margin;
    const baseY = world.screenH * (0.1 + Math.random() * 0.08);
    const duration = 9.5;
    const speed = ((world.screenW + margin * 2) / duration) * dir;

    // Pick 2 well-spaced drop X coordinates over Dock / center screen
    const bar = world.pileAt("bar");
    const lo = bar ? Math.max(90, bar.x + 60) : world.screenW * 0.2;
    const hi = bar ? Math.min(world.screenW - 90, bar.x + bar.w - 60) : world.screenW * 0.8;
    const dropXs: number[] = [];
    for (let i = 0; i < 2; i++) {
      const frac = (i + 0.5) / 2;
      dropXs.push(lo + frac * (hi - lo) + (Math.random() - 0.5) * 40);
    }

    this.sleigh = {
      x: startX,
      y: baseY,
      baseY,
      dir,
      speed,
      age: 0,
      dropXs,
    };
    this.sleighTimer = 90 + Math.random() * 35;
  }

  step(dt: number, world: World, gifts: GiftManager, fx: FxPool): void {
    // 1. Santa Sleigh
    if (this.sleigh) {
      const sl = this.sleigh;
      const prevX = sl.x;
      sl.age += dt;
      sl.x += sl.speed * dt;
      sl.y = sl.baseY + Math.sin(sl.age * 2.6) * 8;

      // Golden stardust trail
      if (Math.random() < dt * 22) {
        fx.spawnSparkles(sl.x - sl.dir * 52, sl.y + 8 + (Math.random() - 0.5) * 14, 1);
      }

      // Drop parachuting gifts as sleigh crosses dropXs
      for (let i = sl.dropXs.length - 1; i >= 0; i--) {
        const dx = sl.dropXs[i];
        const crossed =
          (sl.dir === 1 && prevX < dx && sl.x >= dx) ||
          (sl.dir === -1 && prevX > dx && sl.x <= dx);
        if (crossed) {
          gifts.spawnParachuteGift(dx, sl.y + 18);
          fx.spawnSparkles(dx, sl.y + 16, 4);
          sl.dropXs.splice(i, 1);
        }
      }

      if ((sl.dir === 1 && sl.x > world.screenW + 250) || (sl.dir === -1 && sl.x < -250)) {
        this.sleigh = null;
      }
    } else if (this.enabled) {
      this.sleighTimer -= dt;
      if (this.sleighTimer <= 0) {
        this.summonSanta(world);
      }
    }

    // 2. Winter Meteors
    if (this.enabled) {
      this.meteorTimer -= dt;
      if (this.meteorTimer <= 0) {
        this.meteorTimer = 22 + Math.random() * 16;
        const leftToRight = Math.random() < 0.5;
        const x = leftToRight
          ? world.screenW * (0.06 + Math.random() * 0.42)
          : world.screenW * (0.52 + Math.random() * 0.42);
        const y = world.screenH * (0.04 + Math.random() * 0.2);
        this.meteors.push({
          x,
          y,
          vx: (leftToRight ? 1 : -1) * (360 + Math.random() * 160),
          vy: 120 + Math.random() * 80,
          age: 0,
          life: 0.95,
        });
      }
    }

    for (let i = this.meteors.length - 1; i >= 0; i--) {
      const m = this.meteors[i];
      m.age += dt;
      m.x += m.vx * dt;
      m.y += m.vy * dt;
      if (Math.random() < dt * 20) {
        fx.spawnSparkles(m.x, m.y, 1);
      }
      if (m.age >= m.life) this.meteors.splice(i, 1);
    }
  }

  draw(ctx: CanvasRenderingContext2D, t: number): void {
    // Draw meteors
    for (const m of this.meteors) {
      const alpha = m.age > m.life * 0.5 ? Math.max(0, 1 - (m.age - m.life * 0.5) / (m.life * 0.5)) : 1;
      ctx.save();
      ctx.globalAlpha = alpha;
      const tailX = m.x - m.vx * 0.24;
      const tailY = m.y - m.vy * 0.24;
      const grad = ctx.createLinearGradient(m.x, m.y, tailX, tailY);
      grad.addColorStop(0, "rgba(255, 250, 210, 0.95)");
      grad.addColorStop(0.4, "rgba(148, 224, 255, 0.7)");
      grad.addColorStop(1, "rgba(148, 224, 255, 0)");
      ctx.strokeStyle = grad;
      ctx.lineWidth = 3.2;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(m.x, m.y);
      ctx.lineTo(tailX, tailY);
      ctx.stroke();

      ctx.fillStyle = "#fff9cc";
      ctx.beginPath();
      ctx.arc(m.x, m.y, 3.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Draw Santa & 4-Reindeer Sleigh
    if (this.sleigh) {
      drawSantaSleigh(ctx, this.sleigh, t);
    }
  }
}

function drawSantaSleigh(ctx: CanvasRenderingContext2D, sl: ActiveSleigh, t: number): void {
  const { blushGlow } = getSprites();
  const line = "#452f36";
  ctx.save();
  ctx.translate(sl.x, sl.y);
  ctx.scale(sl.dir * 0.86, 0.86);
  ctx.lineJoin = "round";
  ctx.lineCap = "round";

  // Double golden harness reins connecting sleigh to 3-reindeer team
  ctx.strokeStyle = "rgba(255, 220, 102, 0.92)";
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(-18, -10);
  ctx.quadraticCurveTo(28, 0, 138, -6);
  ctx.moveTo(-18, -4);
  ctx.quadraticCurveTo(30, 6, 136, -2);
  ctx.stroke();

  // 3 adorable chibi galloping reindeer (led by Rudolph!)
  const deerXs = [44, 90, 136];
  for (let i = 0; i < deerXs.length; i++) {
    drawFlyingReindeer(ctx, deerXs[i], (i % 2) * 5 - 3, i === deerXs.length - 1, t + i * 0.32);
  }

  // Ornate Crimson & Gold Sleigh + Jolly Chibi Santa!
  ctx.save();
  ctx.translate(-52, 0);

  // Overflowing gift sack
  ctx.fillStyle = "#9e6232";
  ctx.strokeStyle = line;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.ellipse(-16, -17, 16.5, 14.5, -0.15, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  // Peeking wrapped gifts
  ctx.fillStyle = "#249956";
  ctx.beginPath();
  ctx.roundRect(-25, -31, 10, 9, 1.8);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = "#ffd64a";
  ctx.fillRect(-21, -30.5, 2.2, 8);
  ctx.fillStyle = "#3b82f6";
  ctx.beginPath();
  ctx.roundRect(-13, -33, 9, 10, 1.8);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(-9.5, -32.5, 2, 9);

  // Plump Jolly Chibi Santa Claus
  ctx.fillStyle = "#e2353d";
  ctx.beginPath();
  ctx.ellipse(2, -16, 12.5, 12.8, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = "#fffdf9";
  ctx.beginPath();
  ctx.roundRect(-9, -11, 22, 4.2, 2.1);
  ctx.fill();
  ctx.stroke();

  // Rosy chibi Santa head
  ctx.fillStyle = "#ffe4c8";
  ctx.beginPath();
  ctx.ellipse(4, -30, 8.2, 7.4, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.drawImage(blushGlow, -2.0, -30.2, 6.4, 4.4);
  ctx.drawImage(blushGlow, 5.4, -30.2, 6.4, 4.4);
  ctx.fillStyle = "#281b26";
  ctx.beginPath();
  ctx.arc(2.2, -30.8, 1.35, 0, Math.PI * 2);
  ctx.arc(7.4, -30.8, 1.35, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#ffffff";
  ctx.beginPath();
  ctx.arc(1.8, -31.2, 0.48, 0, Math.PI * 2);
  ctx.arc(7.0, -31.2, 0.48, 0, Math.PI * 2);
  ctx.fill();

  // Fluffy cloud beard & mustache
  ctx.fillStyle = "#fffdf9";
  ctx.beginPath();
  ctx.arc(5, -24.5, 7.2, 0, Math.PI);
  ctx.arc(1.5, -26.5, 3.2, 0, Math.PI * 2);
  ctx.arc(8.0, -26.5, 3.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Santa hat with fluffy cuff & pom-pom
  ctx.fillStyle = "#e2353d";
  ctx.beginPath();
  ctx.moveTo(-4, -34);
  ctx.quadraticCurveTo(1, -46, -12, -42);
  ctx.quadraticCurveTo(4, -40, 11, -34);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = "#fffdf9";
  ctx.beginPath();
  ctx.roundRect(-5, -36, 17, 3.8, 1.9);
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(-12, -42, 3.0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Waving arm with white fur cuff & red mitten
  ctx.save();
  ctx.translate(11, -21);
  ctx.rotate(-0.65 + Math.sin(t * 9) * 0.35);
  ctx.fillStyle = "#e2353d";
  ctx.beginPath();
  ctx.roundRect(0, -2.8, 11, 5.6, 2.8);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = "#fffdf9";
  ctx.beginPath();
  ctx.roundRect(8, -3.2, 3.2, 6.4, 1.5);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = "#e2353d";
  ctx.beginPath();
  ctx.arc(12.5, 0, 2.8, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  // Ornate crimson sleigh hull with golden scroll trim
  ctx.fillStyle = "#c41e2a";
  ctx.beginPath();
  ctx.moveTo(-34, -13);
  ctx.quadraticCurveTo(-30, 8, 18, 8);
  ctx.quadraticCurveTo(35, 8, 33, -11);
  ctx.lineTo(20, -11);
  ctx.quadraticCurveTo(15, -2, -19, -2);
  ctx.lineTo(-27, -13);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = "#ffd854";
  ctx.lineWidth = 2.2;
  ctx.stroke();

  // Curled golden sleigh runners
  ctx.strokeStyle = "#ffd854";
  ctx.lineWidth = 3.2;
  ctx.beginPath();
  ctx.moveTo(-34, 14);
  ctx.lineTo(28, 14);
  ctx.quadraticCurveTo(40, 14, 40, 2);
  ctx.moveTo(-16, 7);
  ctx.lineTo(-16, 14);
  ctx.moveTo(12, 7);
  ctx.lineTo(12, 14);
  ctx.stroke();

  ctx.restore();
  ctx.restore();
}

function drawFlyingReindeer(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  isRudolph: boolean,
  phase: number,
): void {
  const gallopA = Math.sin(phase * 12) * 0.65;
  const gallopB = -gallopA;
  const line = "#452f36";
  ctx.save();
  ctx.translate(x, y + Math.sin(phase * 12) * 2.5);
  ctx.lineJoin = "round";
  ctx.lineCap = "round";

  // 4 articulated galloping legs
  const legs: [number, number, string][] = [
    [-10, gallopA, "#854f28"],
    [-6, gallopB, "#b57445"],
    [6, gallopB, "#854f28"],
    [10, gallopA, "#b57445"],
  ];
  for (const [lx, ang, col] of legs) {
    ctx.save();
    ctx.translate(lx, 4);
    ctx.rotate(ang);
    ctx.fillStyle = col;
    ctx.strokeStyle = line;
    ctx.lineWidth = 1.15;
    ctx.beginPath();
    ctx.roundRect(-2.0, 0, 4.0, 11.5, 1.8);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#3b2216";
    ctx.beginPath();
    ctx.roundRect(-2.1, 9.5, 4.2, 2.6, 1.1);
    ctx.fill();
    ctx.restore();
  }

  // Fluffy cream tail
  ctx.fillStyle = "#fcf1e1";
  ctx.strokeStyle = line;
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.ellipse(-16, -2, 4.5, 2.8, -0.35, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Warm caramel body + cream belly
  ctx.fillStyle = "#b57445";
  ctx.beginPath();
  ctx.ellipse(0, 0, 15.5, 8.2, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = "#f4dfc2";
  ctx.beginPath();
  ctx.ellipse(1, 3.2, 10.0, 3.4, 0, 0, Math.PI * 2);
  ctx.fill();

  // Red & gold bell collar
  ctx.fillStyle = "#e2353d";
  ctx.beginPath();
  ctx.roundRect(9, -6.5, 5, 9.5, 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = "#ffd854";
  ctx.beginPath();
  ctx.arc(14, 3.5, 2.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Plush rounded golden antlers
  ctx.strokeStyle = "#ebc77c";
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(13, -12);
  ctx.lineTo(10, -20);
  ctx.moveTo(11, -16.5);
  ctx.lineTo(7, -17.5);
  ctx.moveTo(16.5, -12);
  ctx.lineTo(19, -20);
  ctx.moveTo(18, -16.5);
  ctx.lineTo(22, -17.5);
  ctx.stroke();

  // Chibi reindeer head + cream snout
  ctx.fillStyle = "#b57445";
  ctx.strokeStyle = line;
  ctx.lineWidth = 1.25;
  ctx.beginPath();
  ctx.ellipse(15.5, -7.5, 8.0, 6.4, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = "#fcf1e1";
  ctx.beginPath();
  ctx.ellipse(20.5, -5.8, 4.4, 3.2, 0, 0, Math.PI * 2);
  ctx.fill();

  // Glossy eye with catchlight
  ctx.fillStyle = "#241714";
  ctx.beginPath();
  ctx.arc(17.2, -8.4, 1.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#ffffff";
  ctx.beginPath();
  ctx.arc(16.8, -8.8, 0.5, 0, Math.PI * 2);
  ctx.fill();

  // Radiant red Rudolph nose!
  if (isRudolph) {
    const { redGlow } = getSprites();
    ctx.drawImage(redGlow, 24 - 11, -6 - 11, 22, 22);
    ctx.fillStyle = "#ff303c";
    ctx.strokeStyle = line;
    ctx.lineWidth = 1.0;
    ctx.beginPath();
    ctx.arc(24, -6, 2.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else {
    ctx.fillStyle = "#362018";
    ctx.beginPath();
    ctx.arc(23.8, -6, 1.9, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}
