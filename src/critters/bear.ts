import type { FxPool } from "../fx.ts";
import type { SnowballManager } from "../snowball.ts";
import type { World } from "../world.ts";
import { enterIdle, type Critter } from "./base.ts";

export function startBearSpecial(c: Critter, world: World): boolean {
  const pile = c.pileId ? world.pileAt(c.pileId) : undefined;
  if (!pile || pile.heightAt(c.x) < 2.5) return false;
  c.state = "special";
  c.stateT = 1.6;
  c.special.phase = 0;
  return true;
}

export function stepBearSpecial(
  c: Critter,
  dt: number,
  world: World,
  snowballs: SnowballManager,
  fx: FxPool,
): void {
  const pile = c.pileId ? world.pileAt(c.pileId) : undefined;
  if (!pile) {
    c.state = "falling";
    return;
  }
  c.stateT -= dt;
  c.special.phase += dt;

  // Polar bear cub pushes snow forward and rolls a snowball!
  const speed = 34;
  const nextX = c.x + c.dir * speed * dt;
  if (nextX > pile.x + 22 && nextX < pile.x + pile.w - 22 && !pile.isOccludedAt(nextX)) {
    c.x = nextX;
    c.walkPhase += dt * 9;
  }
  c.y = pile.surfaceY(c.x);

  if (c.stateT <= 0) {
    // Drop a freshly rolled snowball in front of the cub!
    const bx = Math.max(pile.x + 14, Math.min(pile.x + pile.w - 14, c.x + c.dir * 16));
    if (snowballs.balls.length < 14) {
      pile.take(bx, 12, 3);
      const b = snowballs.spawnBall(bx, pile.surfaceY(bx) - 10 + 1.5, 10, pile.id, "rest");
      b.vx = c.dir * 55;
      fx.spawnSnowPuff(bx, pile.surfaceY(bx) - 4, 5, 50);
    }
    enterIdle(c, 1.2, 2.5);
  }
}

export function drawBear(ctx: CanvasRenderingContext2D, c: Critter, t: number): void {
  const bob = c.state === "stroll" || c.state === "special" ? Math.abs(Math.sin(c.walkPhase)) * 2 : 0;
  const breath = Math.sin(t * 2.2 + c.id) * 0.6;
  const sx = c.dir * (1 + c.squash);
  const sy = 1 - c.squash;

  ctx.save();
  ctx.translate(c.x, c.y - bob - breath);
  ctx.scale(sx, sy);

  if (c.state === "hit") ctx.rotate(-0.2);

  // Chubby cream legs
  const swing = c.state === "stroll" || c.state === "special" ? Math.sin(c.walkPhase) * 2.4 : 0;
  ctx.fillStyle = "#f2eee6";
  ctx.strokeStyle = "rgba(182, 175, 165, 0.7)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.ellipse(-5 + swing, -3, 4.2, 3.2, 0, 0, Math.PI * 2);
  ctx.ellipse(5 - swing, -3, 4.2, 3.2, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Round body
  ctx.fillStyle = "#fbf8f2";
  ctx.beginPath();
  ctx.ellipse(0, -13, 12.2, 11.2, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Little round tail
  ctx.beginPath();
  ctx.arc(-11.5, -10, 3.2, 0, Math.PI * 2);
  ctx.fill();

  // Blue winter scarf
  ctx.fillStyle = "#3f8de0";
  ctx.beginPath();
  ctx.roundRect(-8.5, -21, 17, 4, 2);
  ctx.fill();

  // Head
  ctx.fillStyle = "#fbf8f2";
  ctx.beginPath();
  ctx.arc(2, -25, 9.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Round ears
  ctx.beginPath();
  ctx.arc(-4.5, -32, 3.4, 0, Math.PI * 2);
  ctx.arc(6.5, -32, 3.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = "#f0d4cf";
  ctx.beginPath();
  ctx.arc(-4.5, -32, 1.6, 0, Math.PI * 2);
  ctx.arc(6.5, -32, 1.6, 0, Math.PI * 2);
  ctx.fill();

  // Snout
  ctx.fillStyle = "#ffffff";
  ctx.beginPath();
  ctx.ellipse(7.5, -23.5, 4.2, 3.2, 0, 0, Math.PI * 2);
  ctx.fill();

  // Black dot nose
  ctx.fillStyle = "#22262e";
  ctx.beginPath();
  ctx.arc(10.5, -24.2, 1.8, 0, Math.PI * 2);
  ctx.fill();

  // Eye
  if (c.isBlinking || c.state === "hit") {
    ctx.strokeStyle = "#22262e";
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(3.5, -26.5);
    ctx.lineTo(6.8, -26.5);
    ctx.stroke();
  } else {
    ctx.fillStyle = "#22262e";
    ctx.beginPath();
    ctx.arc(5.2, -26.5, 1.7, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.arc(5.8, -27, 0.55, 0, Math.PI * 2);
    ctx.fill();
  }

  // Blush
  ctx.fillStyle = "rgba(255, 160, 175, 0.5)";
  ctx.beginPath();
  ctx.ellipse(2.5, -23.5, 2.2, 1.2, 0, 0, Math.PI * 2);
  ctx.fill();

  // Rolling snowball preview while in special
  if (c.state === "special") {
    const r = Math.min(10, 4 + c.special.phase * 3.8);
    ctx.fillStyle = "#ffffff";
    ctx.strokeStyle = "#bcd8f2";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(14, -r + 1, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  ctx.restore();
}
