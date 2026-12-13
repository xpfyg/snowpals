import type { FxPool } from "../fx.ts";
import { getSprites } from "../sprites.ts";
import type { World } from "../world.ts";
import { enterIdle, type Critter } from "./base.ts";
import {
  LINE_COOL,
  computeRigPose,
  drawGroundShadow,
  paintShape,
} from "./rig.ts";

export function startOwlSpecial(c: Critter, world: World): boolean {
  const candidates = world.getAllPiles().filter((p) => p.id !== c.pileId && p.w >= 60);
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
  const pose = computeRigPose(c, t);
  const flying = c.state === "special";
  const sq = c.squash + pose.breathSquash;
  const { blushGlow } = getSprites();

  ctx.save();
  ctx.translate(c.x, c.y);
  if (!flying) drawGroundShadow(ctx, 11.5);
  ctx.translate(0, flying ? 0 : -pose.bodyY);
  ctx.scale(c.dir * pose.scale * (1 + sq), pose.scale * (1 - sq));
  ctx.rotate(flying ? 0.14 : pose.bodyRot);

  // Tiny golden owl feet
  if (!flying) {
    ctx.beginPath();
    ctx.ellipse(-3.8 + pose.footL.x, -2.0 + pose.footL.y, 3.0, 1.9, 0, 0, Math.PI * 2);
    paintShape(ctx, "#eba834", LINE_COOL, 1.2);
    ctx.beginPath();
    ctx.ellipse(3.8 + pose.footR.x, -2.0 + pose.footR.y, 3.0, 1.9, 0, 0, Math.PI * 2);
    paintShape(ctx, "#f7ba45", LINE_COOL, 1.2);
  }

  // Soft feathered wings (flapping when flying/hovering!)
  const flap = flying
    ? Math.sin(t * 22) * 0.95 - 0.25
    : c.hover || c.sleighOverhead
      ? Math.sin(t * 14) * 0.45 - 0.2
      : 0.12;

  ctx.save();
  ctx.translate(-9.8, -14.5);
  ctx.rotate(-flap);
  ctx.beginPath();
  ctx.ellipse(-3.2, 2.2, 7.6, 4.2, -0.25, 0, Math.PI * 2);
  paintShape(ctx, "#eef4fc", LINE_COOL, 1.25);
  ctx.restore();

  if (flying) {
    ctx.save();
    ctx.translate(9.8, -14.5);
    ctx.rotate(flap);
    ctx.beginPath();
    ctx.ellipse(3.2, 2.2, 7.6, 4.2, 0.25, 0, Math.PI * 2);
    paintShape(ctx, "#fffdf9", LINE_COOL, 1.25);
    ctx.restore();
  }

  // Round feathered ear tufts on top of the 1-head-tall puffball silhouette
  ctx.beginPath();
  ctx.moveTo(-8.5, -24);
  ctx.quadraticCurveTo(-11.5, -31.5, -5.0, -28.5);
  ctx.closePath();
  paintShape(ctx, "#fffdf9", LINE_COOL, 1.25);
  ctx.beginPath();
  ctx.moveTo(8.5, -24);
  ctx.quadraticCurveTo(11.5, -31.5, 5.0, -28.5);
  ctx.closePath();
  paintShape(ctx, "#fffdf9", LINE_COOL, 1.25);

  // Unified 1-head-tall ultra-plump pear-shaped snowy owl chick body (Rowlet / plush silhouette!)
  const traceOwl = (): void => {
    ctx.beginPath();
    ctx.moveTo(0, -30.5);
    ctx.bezierCurveTo(9.2, -30.5, 13.0, -22.5, 12.6, -13.2);
    ctx.bezierCurveTo(12.2, -5.2, 7.2, -2.4, 0, -2.4);
    ctx.bezierCurveTo(-7.2, -2.4, -12.2, -5.2, -12.6, -13.2);
    ctx.bezierCurveTo(-13.0, -22.5, -9.2, -30.5, 0, -30.5);
    ctx.closePath();
  };

  traceOwl();
  ctx.fillStyle = "#fffdf9";
  ctx.fill();

  ctx.save();
  traceOwl();
  ctx.clip();
  // Soft cool underside shadow
  ctx.fillStyle = "#e3edf8";
  ctx.beginPath();
  ctx.ellipse(-1, -4.5, 13.5, 6.2, 0, 0, Math.PI * 2);
  ctx.fill();
  // Cozy scalloped breast feather v-speckles
  ctx.strokeStyle = "rgba(104, 124, 156, 0.55)";
  ctx.lineWidth = 1.2;
  ctx.lineCap = "round";
  for (const [fx, fy] of [
    [-4.2, -8.5],
    [1.6, -7.2],
    [6.6, -9.0],
    [-1.4, -12.0],
    [4.4, -12.2],
  ]) {
    ctx.beginPath();
    ctx.arc(fx, fy, 1.9, 0.15 * Math.PI, 0.85 * Math.PI);
    ctx.stroke();
  }
  ctx.restore();

  traceOwl();
  ctx.strokeStyle = LINE_COOL;
  ctx.lineWidth = 1.35;
  ctx.lineJoin = "round";
  ctx.stroke();

  // Dapper crimson bow-tie with gold knot
  ctx.beginPath();
  ctx.ellipse(-1.4, -15.0, 3.6, 2.2, 0.22, 0, Math.PI * 2);
  paintShape(ctx, "#e23b45", LINE_COOL, 1.1);
  ctx.beginPath();
  ctx.ellipse(4.8, -15.0, 3.6, 2.2, -0.22, 0, Math.PI * 2);
  paintShape(ctx, "#e23b45", LINE_COOL, 1.1);
  ctx.beginPath();
  ctx.arc(1.7, -15.0, 1.7, 0, Math.PI * 2);
  paintShape(ctx, "#ffd854", LINE_COOL, 1.0);

  // Airbrushed blush cheeks
  const eyeY = -21.2;
  const lx = -2.4;
  const rx = 5.8;
  ctx.drawImage(blushGlow, lx - 5.2, eyeY + 1.2, 7.0, 4.6);
  ctx.drawImage(blushGlow, rx - 1.8, eyeY + 1.2, 7.0, 4.6);

  // Huge luminous amber-gold layered owl eyes!
  if (pose.mood === "blink") {
    ctx.strokeStyle = LINE_COOL;
    ctx.lineWidth = 1.5;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.arc(lx, eyeY - 0.3, 2.4, 0.15 * Math.PI, 0.85 * Math.PI);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(rx, eyeY - 0.3, 2.4, 0.15 * Math.PI, 0.85 * Math.PI);
    ctx.stroke();
  } else if (pose.mood === "happy") {
    ctx.strokeStyle = LINE_COOL;
    ctx.lineWidth = 1.65;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.arc(lx, eyeY + 1.0, 2.4, 1.12 * Math.PI, 1.88 * Math.PI);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(rx, eyeY + 1.0, 2.4, 1.12 * Math.PI, 1.88 * Math.PI);
    ctx.stroke();
  } else if (pose.mood === "dizzy") {
    ctx.strokeStyle = LINE_COOL;
    ctx.lineWidth = 1.5;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(lx - 1.8, eyeY - 1.4);
    ctx.lineTo(lx + 1.3, eyeY);
    ctx.lineTo(lx - 1.8, eyeY + 1.4);
    ctx.moveTo(rx + 1.8, eyeY - 1.4);
    ctx.lineTo(rx - 1.3, eyeY);
    ctx.lineTo(rx + 1.8, eyeY + 1.4);
    ctx.stroke();
  } else {
    for (const ex of [lx, rx]) {
      ctx.beginPath();
      ctx.arc(ex, eyeY, 3.6, 0, Math.PI * 2);
      paintShape(ctx, "#ffcb38", LINE_COOL, 1.15);
      ctx.fillStyle = "#221d2a";
      ctx.beginPath();
      ctx.arc(ex + 0.25, eyeY, 2.0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.arc(ex - 0.4, eyeY - 0.9, 0.9, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(ex + 0.9, eyeY + 0.6, 0.45, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Tiny plump amber diamond beak nestled between eyes
  ctx.beginPath();
  ctx.moveTo(0.2, eyeY + 1.0);
  ctx.quadraticCurveTo(1.7, eyeY + 0.2, 3.2, eyeY + 1.0);
  ctx.quadraticCurveTo(1.7, eyeY + 4.0, 0.2, eyeY + 1.0);
  ctx.closePath();
  paintShape(ctx, "#f59d38", LINE_COOL, 1.05);

  ctx.restore();
}
