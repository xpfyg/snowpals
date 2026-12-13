import type { FxPool } from "../fx.ts";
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

export function startYetiSpecial(c: Critter, world: World): boolean {
  const pile = c.pileId ? world.pileAt(c.pileId) : undefined;
  if (!pile) return false;
  c.state = "special";
  c.stateT = 1.1;
  c.special.phase = 0;
  return true;
}

export function stepYetiSpecial(c: Critter, dt: number, world: World, fx: FxPool): void {
  const pile = c.pileId ? world.pileAt(c.pileId) : undefined;
  if (!pile) {
    c.state = "falling";
    return;
  }
  c.stateT -= dt;
  c.special.phase += dt;
  c.y = pile.surfaceY(c.x);
  if (c.special.phase < 0.8) {
    c.special.puffScale = 1 + (c.special.phase / 0.8) * 0.32;
    pile.take(c.x, 10, dt * 1.5);
  } else if (c.special.phase - dt < 0.8) {
    fx.spawnSnowPuff(c.x, c.y - 16, 14, 120);
    fx.spawnSparkles(c.x, c.y - 22, 6);
    c.squash = -0.25;
  }
  if (c.stateT <= 0) {
    enterIdle(c, 0.9, 2.0);
  }
}

export function drawYeti(ctx: CanvasRenderingContext2D, c: Critter, t: number): void {
  const pose = computeRigPose(c, t);
  const puff = c.special.puffScale;
  const sq = c.squash + pose.breathSquash;

  ctx.save();
  ctx.translate(c.x, c.y);
  drawGroundShadow(ctx, 11.8 * puff);
  ctx.translate(0, -pose.bodyY);
  ctx.scale(
    c.dir * pose.scale * (1 + sq) * puff,
    pose.scale * (1 - sq) * puff,
  );
  ctx.rotate(pose.bodyRot);

  // Cute stubby ice-blue boots
  ctx.beginPath();
  ctx.ellipse(-4.2 + pose.footL.x, -2.2 + pose.footL.y, 3.6, 2.2, 0, 0, Math.PI * 2);
  paintShape(ctx, "#c6def7", LINE_COOL, 1.2);
  ctx.beginPath();
  ctx.ellipse(4.2 + pose.footR.x, -2.2 + pose.footR.y, 3.6, 2.2, 0, 0, Math.PI * 2);
  paintShape(ctx, "#d8ecff", LINE_COOL, 1.2);

  // Fluffy snow-spirit / baby yeti bean torso (distinct from static 3-ball snowmen!)
  drawBeanBody(ctx, {
    w: 9.8,
    h: 8.6,
    y: -10.6,
    fill: "#ffffff",
    shade: "#d8e8fa",
    stroke: LINE_COOL,
  });

  // Glossy coal buttons
  ctx.fillStyle = "#2b354d";
  ctx.beginPath();
  ctx.arc(2.4, -12.2, 1.5, 0, Math.PI * 2);
  ctx.arc(2.4, -7.8, 1.5, 0, Math.PI * 2);
  ctx.fill();

  // Plump waving baby-blue mitten arms!
  ctx.save();
  ctx.translate(-8.2, -12.0);
  ctx.rotate(0.45 - pose.pawRot * 0.45);
  ctx.beginPath();
  ctx.ellipse(-2.0, 0, 3.8, 2.5, 0, 0, Math.PI * 2);
  paintShape(ctx, "#cde4fc", LINE_COOL, 1.2);
  ctx.restore();

  ctx.save();
  ctx.translate(8.2, -12.0);
  ctx.rotate(-0.3 + pose.pawRot * 0.7);
  ctx.beginPath();
  ctx.ellipse(2.0, 0, 3.8, 2.5, 0, 0, Math.PI * 2);
  paintShape(ctx, "#d8ecff", LINE_COOL, 1.2);
  ctx.restore();

  // Cozy sky-blue & white striped knit scarf
  drawKnitScarf(ctx, {
    y: -17.4,
    w: 8.2,
    color: "#449be8",
    stripeColor: "#ffffff",
    stroke: LINE_COOL,
    tailSwing: pose.tailRot * 0.35,
  });

  // Oversized 3/4 fluffy snow-spirit head with cute ear-tufts & holly silk top hat!
  ctx.save();
  ctx.translate(0.5, -24.4 - pose.headY * 0.45);
  ctx.rotate(pose.headRot);

  // Fluffy snow-yeti cheek/ear tufts
  for (const sx of [-1, 1]) {
    ctx.beginPath();
    ctx.arc(sx * 9.8, -1.6, 3.0, 0, Math.PI * 2);
    paintShape(ctx, "#ffffff", LINE_COOL, 1.2);
  }

  drawMochiHead(ctx, {
    w: 11.2,
    h: 9.2,
    fill: "#ffffff",
    shade: "#d8e8fa",
    stroke: LINE_COOL,
  });

  drawChibiFace(ctx, {
    cx: 2.2,
    cy: 1.0,
    spread: 3.9,
    mood: pose.mood,
    irisGlow: "rgba(160, 212, 255, 0.45)",
    muzzle: pose.openMouth ? "o" : "smile",
    noseY: 1.8,
  });

  // Cute stubby outlined carrot-button nose
  ctx.beginPath();
  ctx.moveTo(2.4, 0.7);
  ctx.quadraticCurveTo(6.2, 0.8, 7.6, 1.8);
  ctx.quadraticCurveTo(6.2, 2.8, 2.4, 2.8);
  ctx.closePath();
  paintShape(ctx, "#ff8929", LINE_COOL, 1.05);

  // Jaunty tilted silk top hat with crimson ribbon & holly berries!
  ctx.save();
  ctx.translate(-0.6, -7.8);
  ctx.rotate(-0.14 + pose.earRot * 0.2);
  ctx.beginPath();
  ctx.roundRect(-8.8, -1.8, 17.6, 3.0, 1.5);
  paintShape(ctx, "#2c3448", LINE_COOL, 1.25);
  ctx.beginPath();
  ctx.roundRect(-5.6, -10.0, 11.2, 8.8, 2.0);
  paintShape(ctx, "#2c3448", LINE_COOL, 1.25);
  ctx.fillStyle = "#e23b45";
  ctx.fillRect(-5.0, -3.8, 10.0, 2.4);
  ctx.beginPath();
  ctx.ellipse(4.4, -3.2, 2.8, 1.4, -0.4, 0, Math.PI * 2);
  paintShape(ctx, "#269e54", LINE_COOL, 0.9);
  ctx.beginPath();
  ctx.arc(3.4, -2.8, 1.35, 0, Math.PI * 2);
  paintShape(ctx, "#ff4d57", LINE_COOL, 0.85);
  ctx.restore();

  ctx.restore();
  ctx.restore();
}
