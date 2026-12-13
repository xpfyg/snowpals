import type { FxPool } from "../fx.ts";
import type { World } from "../world.ts";
import { enterIdle, type Critter } from "./base.ts";

export function startOwlSpecial(c: Critter, world: World): boolean {
  // Snowy owl flies to a different perch (window top or bar)
  const candidates = world
    .getAllPiles()
    .filter((p) => p.id !== c.pileId && p.w >= 60);
  if (candidates.length === 0) return false;

  const targetPile = candidates[Math.floor(Math.random() * candidates.length)];
  const tx = targetPile.x + 24 + Math.random() * Math.max(10, targetPile.w - 48);
  if (targetPile.isOccludedAt(tx)) return false;

  c.state = "special";
  c.stateT = 1.35;
  c.special.phase = 0;
  c.special.startX = c.x;
  c.special.startY = c.y;
  c.special.targetX = tx;
  c.special.targetY = targetPile.surfaceY(tx);
  c.special.targetPileId = targetPile.id;
  c.dir = tx >= c.x ? 1 : -1;
  c.pileId = null;
  return true;
}

export function stepOwlSpecial(c: Critter, dt: number, world: World, fx: FxPool): void {
  c.stateT -= dt;
  c.special.phase += dt;
  const dur = 1.35;
  const u = Math.min(1, c.special.phase / dur);
  // Smooth ease-in-out flight with high arc
  const ease = u * u * (3 - 2 * u);
  c.x = c.special.startX + (c.special.targetX - c.special.startX) * ease;
  const linearY = c.special.startY + (c.special.targetY - c.special.startY) * ease;
  const arc = Math.sin(u * Math.PI) * 75;
  c.y = linearY - arc;

  if (u >= 1) {
    const dest = c.special.targetPileId ? world.pileAt(c.special.targetPileId) : undefined;
    if (dest && dest.containsX(c.x) && !dest.isOccludedAt(c.x)) {
      c.pileId = dest.id;
      c.y = dest.surfaceY(c.x);
      c.squash = 0.22;
      // Wing downdraft knocks a puff of snow off the perch!
      dest.take(c.x, 14, 2.5);
      fx.spawnSnowPuff(c.x, c.y - 3, 10, 95);
      enterIdle(c, 1.4, 3.0);
    } else {
      c.state = "falling";
      c.pileId = null;
    }
  }
}

export function drawOwl(ctx: CanvasRenderingContext2D, c: Critter, t: number): void {
  const flying = c.state === "special";
  const bob = !flying && c.state === "stroll" ? Math.abs(Math.sin(c.walkPhase)) * 2 : 0;
  const sx = c.dir * (1 + c.squash);
  const sy = 1 - c.squash;

  ctx.save();
  ctx.translate(c.x, c.y - bob);
  ctx.scale(sx, sy);

  if (c.state === "hit") ctx.rotate(-0.22);

  // Little feet
  if (!flying) {
    ctx.fillStyle = "#d9a23b";
    ctx.fillRect(-4.5, -3, 2.5, 3);
    ctx.fillRect(2, -3, 2.5, 3);
  }

  // Wings (flapping when flying or hovering)
  const wingFlap = flying
    ? Math.sin(t * 22) * 0.9 - 0.3
    : c.hover
      ? Math.sin(t * 14) * 0.45 - 0.2
      : 0.12;

  ctx.save();
  ctx.translate(-8, -15);
  ctx.rotate(-wingFlap);
  ctx.fillStyle = "#f2f6fb";
  ctx.strokeStyle = "rgba(170, 188, 210, 0.75)";
  ctx.lineWidth = 0.9;
  ctx.beginPath();
  ctx.ellipse(-4, 2, 7.5, 4, -0.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  if (flying) {
    ctx.save();
    ctx.translate(8, -15);
    ctx.rotate(wingFlap);
    ctx.fillStyle = "#f2f6fb";
    ctx.strokeStyle = "rgba(170, 188, 210, 0.75)";
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.ellipse(4, 2, 7.5, 4, 0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  // Plump white body
  ctx.fillStyle = "#ffffff";
  ctx.strokeStyle = "rgba(175, 194, 216, 0.7)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.ellipse(0, -14, 10.5, 12.2, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Snowy owl dark speckles on chest
  ctx.fillStyle = "#5c6a7d";
  for (const [dx, dy] of [
    [-4, -10],
    [1, -8],
    [5, -11],
    [-2, -13],
    [3, -14],
  ]) {
    ctx.beginPath();
    ctx.ellipse(dx, dy, 1.5, 0.9, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Round head
  ctx.fillStyle = "#ffffff";
  ctx.beginPath();
  ctx.arc(0, -23, 8.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Big bright yellow owl eyes
  if (c.isBlinking || c.state === "hit") {
    ctx.strokeStyle = "#3a3225";
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(-5, -23.5);
    ctx.lineTo(-1, -23.5);
    ctx.moveTo(2, -23.5);
    ctx.lineTo(6, -23.5);
    ctx.stroke();
  } else {
    for (const ex of [-3, 3.8]) {
      ctx.fillStyle = "#ffd13b";
      ctx.beginPath();
      ctx.arc(ex, -23.5, 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#1c1f26";
      ctx.beginPath();
      ctx.arc(ex + 0.4, -23.5, 1.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.arc(ex + 0.9, -24.1, 0.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Small dark beak
  ctx.fillStyle = "#474d59";
  ctx.beginPath();
  ctx.moveTo(-1, -21);
  ctx.lineTo(2, -21);
  ctx.lineTo(0.5, -18.5);
  ctx.closePath();
  ctx.fill();

  ctx.restore();
}
