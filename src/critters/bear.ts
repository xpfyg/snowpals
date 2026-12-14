import type { FxPool } from "../fx.ts";
import type { SnowballManager } from "../snowball.ts";
import type { World } from "../world.ts";
import { enterIdle, type Critter } from "./base.ts";
import {
  LINE_COOL,
  computeRigPose,
  drawBeanBody,
  drawChibiFace,
  drawGroundShadow,
  drawKnitScarf,
  drawMochiHead,
  paintShape,
} from "./rig.ts";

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

  const speed = 34;
  const nextX = c.x + c.dir * speed * dt;
  if (nextX > pile.x + 22 && nextX < pile.x + pile.w - 22 && !pile.isOccludedAt(nextX)) {
    c.x = nextX;
    c.walkPhase += dt * 9;
  }
  c.y = pile.surfaceY(c.x);

  if (c.stateT <= 0) {
    const bx = Math.max(pile.x + 14, Math.min(pile.x + pile.w - 14, c.x + c.dir * 16));
    if (snowballs.canCritterSpawnBall()) {
      pile.take(bx, 12, 3);
      const b = snowballs.spawnBall(bx, pile.surfaceY(bx) - 10 + 1.5, 10, pile.id, "rest");
      b.vx = c.dir * 55;
      fx.spawnSnowPuff(bx, pile.surfaceY(bx) - 4, 5, 50);
    }
    enterIdle(c, 1.2, 2.5);
  }
}

export function drawBear(ctx: CanvasRenderingContext2D, c: Critter, t: number): void {
  const pose = computeRigPose(c, t);
  const sq = c.squash + pose.breathSquash;

  ctx.save();
  ctx.translate(c.x, c.y);
  drawGroundShadow(ctx, 13);
  ctx.translate(0, -pose.bodyY);
  ctx.scale(c.dir * pose.scale * (1 + sq), pose.scale * (1 - sq));
  ctx.rotate(pose.bodyRot);

  // Cute round teddy tail
  ctx.beginPath();
  ctx.arc(-10.2, -8.5, 3.6, 0, Math.PI * 2);
  paintShape(ctx, "#fffbf2", LINE_COOL, 1.25);

  // Plump paws
  ctx.beginPath();
  ctx.ellipse(-4.8 + pose.footL.x, -2.6 + pose.footL.y, 4.2, 2.8, 0, 0, Math.PI * 2);
  paintShape(ctx, "#e8f0fa", LINE_COOL, 1.25);
  ctx.beginPath();
  ctx.ellipse(5.0 + pose.footR.x, -2.6 + pose.footR.y, 4.2, 2.8, 0, 0, Math.PI * 2);
  paintShape(ctx, "#fffbf2", LINE_COOL, 1.25);

  // Chubby milk-cream polar cub body
  drawBeanBody(ctx, {
    w: 10.6,
    h: 9.0,
    y: -11.0,
    fill: "#fffbf2",
    shade: "#e5eef8",
    stroke: LINE_COOL,
  });

  // Articulated front paw
  ctx.save();
  ctx.translate(7.2, -11.2);
  ctx.rotate(pose.pawRot * 0.65);
  ctx.beginPath();
  ctx.ellipse(2.2, 0.2, 3.8, 2.7, 0.15, 0, Math.PI * 2);
  paintShape(ctx, "#fffbf2", LINE_COOL, 1.25);
  ctx.restore();

  // Snug crimson ribbed scarf
  drawKnitScarf(ctx, {
    y: -17.8,
    w: 8.8,
    color: "#e23b45",
    stripeColor: "#fff4d2",
    stroke: LINE_COOL,
    tailSwing: pose.tailRot * 0.35,
  });

  // Oversized 3/4 milk-cream polar bear head + tilted forest-green knit beanie!
  ctx.save();
  ctx.translate(0.9, -24.8 - pose.headY * 0.45);
  ctx.rotate(pose.headRot);

  // Round plush teddy ears with soft warm pink-beige inner cups
  for (const ex of [-8.4, 8.4]) {
    ctx.beginPath();
    ctx.arc(ex, -6.2, 4.0, 0, Math.PI * 2);
    paintShape(ctx, "#fffbf2", LINE_COOL, 1.3);
    ctx.fillStyle = "#f2d6d0";
    ctx.beginPath();
    ctx.arc(ex, -6.2, 2.0, 0, Math.PI * 2);
    ctx.fill();
  }

  drawMochiHead(ctx, {
    w: 12.0,
    h: 9.8,
    fill: "#fffbf2",
    shade: "#e5eef8",
    stroke: LINE_COOL,
  });

  // Soft rounded snout pad
  ctx.fillStyle = "#edf3fb";
  ctx.beginPath();
  ctx.ellipse(2.6, 2.8, 4.6, 3.3, 0, 0, Math.PI * 2);
  ctx.fill();

  drawChibiFace(ctx, {
    cx: 2.5,
    cy: 1.0,
    spread: 4.3,
    mood: pose.mood,
    muzzle: pose.openMouth ? "o" : "w",
    noseColor: "#282e3d",
    noseY: 1.7,
  });

  // Tilted forest-green & gold winter knit beanie + fluffy pom-pom
  ctx.save();
  ctx.translate(-0.5, -7.2);
  ctx.rotate(-0.1 + pose.earRot * 0.2);
  ctx.beginPath();
  ctx.moveTo(-7.6, 0);
  ctx.quadraticCurveTo(0, -11.5, 7.6, 0);
  ctx.closePath();
  paintShape(ctx, "#228b4d", LINE_COOL, 1.3);
  ctx.beginPath();
  ctx.roundRect(-8.2, -1.6, 16.4, 3.6, 1.8);
  paintShape(ctx, "#ffd854", LINE_COOL, 1.25);
  ctx.beginPath();
  ctx.arc(0, -9.2, 3.0, 0, Math.PI * 2);
  paintShape(ctx, "#ffffff", LINE_COOL, 1.25);
  ctx.restore();

  ctx.restore();

  // Rolling snowball preview while in special
  if (c.state === "special") {
    const r = Math.min(10, 4 + c.special.phase * 3.8);
    ctx.beginPath();
    ctx.arc(15, -r + 1, r, 0, Math.PI * 2);
    paintShape(ctx, "#ffffff", LINE_COOL, 1.2);
  }

  ctx.restore();
}
