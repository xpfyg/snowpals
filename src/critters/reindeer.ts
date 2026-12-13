import type { FxPool } from "../fx.ts";
import type { World } from "../world.ts";
import { enterIdle, type Critter } from "./base.ts";

export function startReindeerSpecial(c: Critter, world: World): boolean {
  const pile = c.pileId ? world.pileAt(c.pileId) : undefined;
  if (!pile) return false;
  c.state = "special";
  c.stateT = 1.15;
  c.special.phase = 0;
  c.special.noseGlowT = 1.5;
  return true;
}

export function stepReindeerSpecial(c: Critter, dt: number, world: World, fx: FxPool): void {
  const pile = c.pileId ? world.pileAt(c.pileId) : undefined;
  if (!pile) {
    c.state = "falling";
    return;
  }
  c.stateT -= dt;
  c.special.phase += dt;

  // Joyful prance + nose glow sneeze burst halfway
  const speed = 52;
  const nextX = c.x + c.dir * speed * dt;
  if (nextX > pile.x + 16 && nextX < pile.x + pile.w - 16 && !pile.isOccludedAt(nextX)) {
    c.x = nextX;
  } else {
    c.dir = c.dir === 1 ? -1 : 1;
  }
  const hop = Math.abs(Math.sin(c.special.phase * 10)) * 10;
  c.y = pile.surfaceY(c.x) - hop;

  if (c.special.phase >= 0.55 && c.special.phase - dt < 0.55) {
    fx.spawnSparkles(c.x + c.dir * 13, c.y - 22, 5);
    fx.spawnSnowPuff(c.x + c.dir * 13, c.y - 18, 5, 65);
  }

  if (c.stateT <= 0) {
    c.y = pile.surfaceY(c.x);
    enterIdle(c, 1.0, 2.2);
  }
}

export function drawReindeer(ctx: CanvasRenderingContext2D, c: Critter, t: number): void {
  const hop = c.state === "stroll" ? Math.abs(Math.sin(c.walkPhase)) * 4 : 0;
  const sx = c.dir * (1 + c.squash);
  const sy = 1 - c.squash;

  ctx.save();
  ctx.translate(c.x, c.y - hop);
  ctx.scale(sx, sy);

  if (c.state === "hit") ctx.rotate(-0.2);

  // Legs
  const swing = c.state === "stroll" || c.state === "special" ? Math.sin(c.walkPhase) * 3 : 0;
  ctx.fillStyle = "#7a4e2d";
  ctx.fillRect(-6.5 + swing, -8, 2.8, 8);
  ctx.fillRect(-2 - swing, -8, 2.8, 8);
  ctx.fillRect(2.5 + swing, -8, 2.8, 8);
  ctx.fillRect(6 - swing, -8, 2.8, 8);
  // Hooves
  ctx.fillStyle = "#3b2314";
  ctx.fillRect(-6.5 + swing, -2, 2.8, 2);
  ctx.fillRect(6 - swing, -2, 2.8, 2);

  // Tail
  ctx.fillStyle = "#f7eadc";
  ctx.beginPath();
  ctx.arc(-10.5, -13, 2.8, 0, Math.PI * 2);
  ctx.fill();

  // Body
  ctx.fillStyle = "#9c673c";
  ctx.beginPath();
  ctx.ellipse(0, -13, 10.5, 7.2, 0, 0, Math.PI * 2);
  ctx.fill();
  // Cream belly
  ctx.fillStyle = "#ecd7be";
  ctx.beginPath();
  ctx.ellipse(1, -10.5, 6.5, 3.8, 0, 0, Math.PI * 2);
  ctx.fill();

  // Festive collar with little golden bell
  ctx.fillStyle = "#d93838";
  ctx.beginPath();
  ctx.roundRect(1, -19.5, 9, 3.2, 1.5);
  ctx.fill();
  ctx.fillStyle = "#ffd64a";
  ctx.beginPath();
  ctx.arc(8.5, -16, 2.2, 0, Math.PI * 2);
  ctx.fill();

  // Head
  ctx.fillStyle = "#9c673c";
  ctx.beginPath();
  ctx.ellipse(5, -24, 7.5, 6.2, 0, 0, Math.PI * 2);
  ctx.fill();

  // Antlers
  ctx.strokeStyle = "#5c391f";
  ctx.lineWidth = 1.8;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(2, -29);
  ctx.lineTo(-1, -37);
  ctx.moveTo(0, -34);
  ctx.lineTo(-4, -35.5);
  ctx.moveTo(6, -29);
  ctx.lineTo(9, -37);
  ctx.moveTo(8, -34);
  ctx.lineTo(12, -35.5);
  ctx.stroke();

  // Eye
  if (c.isBlinking || c.state === "hit") {
    ctx.strokeStyle = "#221610";
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(5.5, -25);
    ctx.lineTo(8.5, -25);
    ctx.stroke();
  } else {
    ctx.fillStyle = "#221610";
    ctx.beginPath();
    ctx.arc(7, -25, 1.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.arc(7.5, -25.5, 0.55, 0, Math.PI * 2);
    ctx.fill();
  }

  // Glowing red nose!
  const glow = c.special.noseGlowT > 0 ? 0.85 + Math.sin(t * 24) * 0.15 : 0.35 + Math.sin(t * 3.5) * 0.15;
  ctx.fillStyle = `rgba(255, 65, 65, ${glow * 0.45})`;
  ctx.beginPath();
  ctx.arc(12.8, -22.5, c.special.noseGlowT > 0 ? 6.5 : 4.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#ff3b3b";
  ctx.beginPath();
  ctx.arc(12.8, -22.5, 2.3, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}
