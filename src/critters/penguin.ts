import type { FxPool } from "../fx.ts";
import type { World } from "../world.ts";
import { enterIdle, type Critter } from "./base.ts";

export function startPenguinSpecial(c: Critter, world: World): boolean {
  const pile = c.pileId ? world.pileAt(c.pileId) : undefined;
  if (!pile || pile.w < 90) return false;
  c.state = "special";
  c.stateT = 1.25;
  c.special.phase = 0;
  // Slide toward the side with more room
  const leftRoom = c.x - (pile.x + 18);
  const rightRoom = pile.x + pile.w - 18 - c.x;
  c.dir = rightRoom >= leftRoom ? 1 : -1;
  c.squash = 0.2;
  return true;
}

export function stepPenguinSpecial(c: Critter, dt: number, world: World, fx: FxPool): void {
  const pile = c.pileId ? world.pileAt(c.pileId) : undefined;
  if (!pile) {
    c.state = "falling";
    return;
  }
  c.stateT -= dt;
  c.special.phase += dt;

  // Belly slide fast for 0.95s, then bounce back up
  if (c.stateT > 0.3) {
    const speed = 95;
    c.x += c.dir * speed * dt;
    const minX = pile.x + 16;
    const maxX = pile.x + pile.w - 16;
    if (c.x < minX || c.x > maxX || pile.isOccludedAt(c.x)) {
      c.x = Math.max(minX, Math.min(maxX, c.x));
      c.stateT = 0.25;
      c.squash = 0.28;
      fx.spawnSnowPuff(c.x, c.y - 4, 6, 70);
    }
    c.y = pile.surfaceY(c.x);
    if (Math.random() < dt * 16) {
      fx.spawnSnowPuff(c.x - c.dir * 10, c.y - 2, 1, 35);
    }
  } else {
    c.y = pile.surfaceY(c.x);
    c.squash = Math.sin(((0.3 - c.stateT) / 0.3) * Math.PI) * -0.18;
  }

  if (c.stateT <= 0) {
    enterIdle(c, 1.0, 2.2);
  }
}

export function drawPenguin(ctx: CanvasRenderingContext2D, c: Critter, t: number): void {
  const sliding = c.state === "special" && c.stateT > 0.3;
  const bob = c.state === "stroll" ? Math.abs(Math.sin(c.walkPhase)) * 2.2 : Math.sin(t * 2.4 + c.id) * 0.6;
  const sx = c.dir * (1 + c.squash);
  const sy = 1 - c.squash;

  ctx.save();
  ctx.translate(c.x, c.y - bob);
  ctx.scale(sx, sy);

  if (sliding) {
    ctx.translate(0, -7);
    ctx.rotate(0.45 * Math.PI);
  } else if (c.state === "hit") {
    ctx.rotate(-0.22);
  }

  // Little orange feet
  const footSwing = c.state === "stroll" ? Math.sin(c.walkPhase) * 2.5 : 0;
  ctx.fillStyle = "#ff9933";
  ctx.beginPath();
  ctx.ellipse(-4 + footSwing, -2, 4.2, 2.2, 0, 0, Math.PI * 2);
  ctx.ellipse(4 - footSwing, -2, 4.2, 2.2, 0, 0, Math.PI * 2);
  ctx.fill();

  // Round dark body
  ctx.fillStyle = "#263042";
  ctx.beginPath();
  ctx.ellipse(0, -14, 11, 13, 0, 0, Math.PI * 2);
  ctx.fill();

  // White belly
  ctx.fillStyle = "#f9fcff";
  ctx.beginPath();
  ctx.ellipse(1.5, -12, 7.6, 9.6, 0, 0, Math.PI * 2);
  ctx.fill();

  // Flipper (waves when hovering or fighting)
  ctx.save();
  ctx.translate(-8, -15);
  const flap = c.hover ? -0.9 + Math.sin(t * 14) * 0.4 : c.state === "fight" ? -0.8 : 0.25;
  ctx.rotate(flap);
  ctx.fillStyle = "#1f2838";
  ctx.beginPath();
  ctx.ellipse(0, 4, 3, 6.2, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Eyes
  ctx.fillStyle = "#151a24";
  if (c.isBlinking || c.state === "hit") {
    ctx.strokeStyle = "#151a24";
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(2, -19);
    ctx.lineTo(5.5, -19);
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.arc(4, -19, 1.9, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.arc(4.6, -19.6, 0.65, 0, Math.PI * 2);
    ctx.fill();
  }

  // Blush
  ctx.fillStyle = "rgba(255, 145, 170, 0.6)";
  ctx.beginPath();
  ctx.ellipse(1.5, -16.2, 2.2, 1.3, 0, 0, Math.PI * 2);
  ctx.fill();

  // Beak
  ctx.fillStyle = "#ff9f38";
  ctx.beginPath();
  ctx.moveTo(7.5, -17.8);
  ctx.lineTo(13, -16.2);
  ctx.lineTo(7.5, -14.8);
  ctx.closePath();
  ctx.fill();

  // Red knitted beanie
  ctx.fillStyle = "#e34242";
  ctx.beginPath();
  ctx.arc(0, -24, 9.2, Math.PI, 0);
  ctx.closePath();
  ctx.fill();
  // White cuff
  ctx.fillStyle = "#ffffff";
  ctx.beginPath();
  ctx.roundRect(-10, -25.8, 20, 3.6, 1.8);
  ctx.fill();
  // Pom-pom
  ctx.beginPath();
  ctx.arc(0, -34, 3, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}
