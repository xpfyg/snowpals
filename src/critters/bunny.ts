import type { FxPool } from "../fx.ts";
import type { World } from "../world.ts";
import { enterIdle, type Critter } from "./base.ts";

export function startBunnySpecial(c: Critter, world: World): boolean {
  const pile = c.pileId ? world.pileAt(c.pileId) : undefined;
  if (!pile || pile.heightAt(c.x) < 3.5) return false;
  c.state = "special";
  c.stateT = 2.0;
  c.special.phase = 0;
  c.special.burrowed = true;
  c.special.burrowMoved = false;
  c.squash = 0.25;
  return true;
}

export function stepBunnySpecial(c: Critter, dt: number, world: World, fx: FxPool): void {
  const pile = c.pileId ? world.pileAt(c.pileId) : undefined;
  if (!pile) {
    c.special.burrowed = false;
    c.state = "falling";
    return;
  }
  c.stateT -= dt;
  c.special.phase += dt;
  c.y = pile.surfaceY(c.x);

  // Halfway through burrow, pop up at a new x on the same pile
  if (!c.special.burrowMoved && c.stateT <= 0.65) {
    c.special.burrowMoved = true;
    fx.spawnSnowPuff(c.x, c.y - 2, 6, 65);
    const minX = pile.x + 20;
    const maxX = pile.x + pile.w - 20;
    if (maxX > minX + 10) {
      const candidate = minX + Math.random() * (maxX - minX);
      if (!pile.isOccludedAt(candidate)) {
        c.x = candidate;
      }
    }
    c.y = pile.surfaceY(c.x);
    c.special.burrowed = false;
    c.squash = -0.25;
    fx.spawnSnowPuff(c.x, c.y - 4, 9, 85);
  }

  if (c.stateT <= 0) {
    c.special.burrowed = false;
    enterIdle(c, 1.0, 2.2);
  }
}

export function drawBunny(ctx: CanvasRenderingContext2D, c: Critter, t: number): void {
  const hop = c.state === "stroll" ? Math.abs(Math.sin(c.walkPhase)) * 7 : 0;
  const breath = Math.sin(t * 3 + c.id) * 0.6;
  const sx = c.dir * (1 + c.squash);
  const sy = 1 - c.squash;

  ctx.save();
  ctx.translate(c.x, c.y - hop - breath);
  ctx.scale(sx, sy);

  // If burrowed, only show wiggling ears peeking out of the snow!
  if (c.special.burrowed) {
    const wig = Math.sin(t * 10) * 0.12;
    drawEar(ctx, -4, -3, -0.18 + wig);
    drawEar(ctx, 4, -3, 0.16 - wig);
    ctx.restore();
    return;
  }

  if (c.state === "hit") ctx.rotate(-0.22);

  // Fluffy tail
  ctx.fillStyle = "#ffffff";
  ctx.beginPath();
  ctx.arc(-9.5, -7, 4.2, 0, Math.PI * 2);
  ctx.fill();

  // Body
  ctx.fillStyle = "#fbfdff";
  ctx.strokeStyle = "rgba(180, 200, 224, 0.65)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.ellipse(0, -10, 9.5, 9, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Head
  ctx.beginPath();
  ctx.arc(2, -20, 7.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Long ears with pink tips
  const earWig = c.hover ? Math.sin(t * 12) * 0.18 : 0;
  drawEar(ctx, -1, -26, -0.22 + earWig);
  drawEar(ctx, 4, -26, 0.12 - earWig);

  // Eye
  if (c.isBlinking || c.state === "hit") {
    ctx.strokeStyle = "#2b2530";
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(4, -21);
    ctx.lineTo(7, -21);
    ctx.stroke();
  } else {
    ctx.fillStyle = "#2b2530";
    ctx.beginPath();
    ctx.arc(5.5, -21, 1.7, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.arc(6.0, -21.5, 0.6, 0, Math.PI * 2);
    ctx.fill();
  }

  // Pink nose & blush
  ctx.fillStyle = "#ff8fa8";
  ctx.beginPath();
  ctx.arc(9.2, -19.2, 1.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "rgba(255, 160, 185, 0.5)";
  ctx.beginPath();
  ctx.ellipse(4.2, -18.2, 2.2, 1.2, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

function drawEar(ctx: CanvasRenderingContext2D, x: number, y: number, angle: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.fillStyle = "#fbfdff";
  ctx.strokeStyle = "rgba(180, 200, 224, 0.7)";
  ctx.lineWidth = 0.9;
  ctx.beginPath();
  ctx.ellipse(0, -6.5, 2.7, 7.2, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = "#ffb3c6";
  ctx.beginPath();
  ctx.ellipse(0, -7, 1.4, 4.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}
