import type { FxPool } from "../fx.ts";
import type { World } from "../world.ts";
import { enterIdle, type Critter } from "./base.ts";
import {
  LINE_WARM,
  computeRigPose,
  drawChibiFace,
  drawGroundShadow,
  drawMochiHead,
  paintShape,
} from "./rig.ts";

export function startElfSpecial(c: Critter, world: World): boolean {
  const pile = c.pileId ? world.pileAt(c.pileId) : undefined;
  if (!pile) return false;
  c.state = "special";
  c.stateT = 1.2;
  c.special.phase = 0;
  return true;
}

export function stepElfSpecial(c: Critter, dt: number, world: World, fx: FxPool): void {
  const pile = c.pileId ? world.pileAt(c.pileId) : undefined;
  if (!pile) {
    c.state = "falling";
    return;
  }
  c.stateT -= dt;
  c.special.phase += dt;
  c.y = pile.surfaceY(c.x);

  if (Math.random() < dt * 10) {
    fx.spawnSparkles(c.x + c.dir * 14, c.y - 22, 2);
  }
  pile.add(c.x + c.dir * 16, dt * 4.5);

  if (c.stateT <= 0) {
    fx.spawnStars(c.x + c.dir * 14, c.y - 22, 4);
    enterIdle(c, 0.9, 2.2);
  }
}

export function drawElf(ctx: CanvasRenderingContext2D, c: Critter, t: number): void {
  const pose = computeRigPose(c, t);
  const sq = c.squash + pose.breathSquash;

  ctx.save();
  ctx.translate(c.x, c.y);
  drawGroundShadow(ctx, 11.2);
  ctx.translate(0, -pose.bodyY);
  ctx.scale(c.dir * pose.scale * (1 + sq), pose.scale * (1 - sq));
  ctx.rotate(pose.bodyRot);

  // Cute stubby cocoa elf boots
  ctx.beginPath();
  ctx.ellipse(-4.0 + pose.footL.x, -2.2 + pose.footL.y, 3.8, 2.2, 0, 0, Math.PI * 2);
  paintShape(ctx, "#663a22", LINE_WARM, 1.2);
  ctx.beginPath();
  ctx.ellipse(4.4 + pose.footR.x, -2.2 + pose.footR.y, 4.0, 2.2, 0, 0, Math.PI * 2);
  paintShape(ctx, "#7d482a", LINE_WARM, 1.2);

  // Cozy bell-shaped forest-green Christmas tunic with fluffy white fur hem
  ctx.beginPath();
  ctx.moveTo(-6.6, -17.5);
  ctx.quadraticCurveTo(-9.6, -10.5, -9.8, -4.4);
  ctx.quadraticCurveTo(0, -3.2, 9.8, -4.4);
  ctx.quadraticCurveTo(9.6, -10.5, 6.6, -17.5);
  ctx.closePath();
  paintShape(ctx, "#1f8c4d", LINE_WARM, 1.3);

  // Fluffy white fur coat hem
  ctx.beginPath();
  ctx.roundRect(-10.0, -6.2, 20.0, 2.8, 1.4);
  paintShape(ctx, "#fffdf9", LINE_WARM, 1.15);

  // Belt & shiny gold buckle
  ctx.beginPath();
  ctx.roundRect(-8.4, -11.4, 16.8, 3.0, 1.2);
  paintShape(ctx, "#322b36", LINE_WARM, 1.1);
  ctx.beginPath();
  ctx.roundRect(-0.8, -11.9, 4.2, 4.0, 1.0);
  paintShape(ctx, "#ffd854", LINE_WARM, 1.1);

  // Scalloped crimson elf collar
  ctx.beginPath();
  ctx.ellipse(0, -17.2, 8.2, 3.0, 0, 0, Math.PI * 2);
  paintShape(ctx, "#e23b45", LINE_WARM, 1.2);

  // Articulated arm with red mitten + glowing star wand during special!
  ctx.save();
  ctx.translate(6.6, -13.6);
  ctx.rotate(c.state === "special" ? -0.8 + Math.sin(t * 16) * 0.35 : pose.pawRot * 0.7);
  ctx.beginPath();
  ctx.ellipse(2.0, 0, 3.4, 2.2, 0.1, 0, Math.PI * 2);
  paintShape(ctx, "#1f8c4d", LINE_WARM, 1.2);
  ctx.beginPath();
  ctx.arc(5.0, 0, 2.3, 0, Math.PI * 2);
  paintShape(ctx, "#e23b45", LINE_WARM, 1.15);
  if (c.state === "special") {
    ctx.strokeStyle = "#b87a2e";
    ctx.lineWidth = 1.8;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(5.0, 0);
    ctx.lineTo(13, -7);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(13, -7, 3.2, 0, Math.PI * 2);
    paintShape(ctx, "#ffe166", LINE_WARM, 1.0);
  }
  ctx.restore();

  // Oversized 3/4 rosy mochi elf head!
  ctx.save();
  ctx.translate(0.5, -24.8 - pose.headY * 0.45);
  ctx.rotate(pose.headRot);

  // Cute rounded-tip pixie ears
  const skin = "#ffe5cc";
  for (const sx of [-1, 1]) {
    ctx.save();
    ctx.translate(sx * 9.0, 0.2);
    ctx.rotate(sx * -pose.earRot * 0.7);
    ctx.beginPath();
    ctx.moveTo(0, -2.2);
    ctx.quadraticCurveTo(sx * 6.2, -4.8, sx * 5.2, -0.8);
    ctx.quadraticCurveTo(sx * 3.2, 2.0, 0, 2.0);
    ctx.closePath();
    paintShape(ctx, skin, LINE_WARM, 1.2);
    ctx.restore();
  }

  drawMochiHead(ctx, {
    w: 10.8,
    h: 9.0,
    fill: skin,
    shade: "#f2ccb0",
    stroke: LINE_WARM,
  });

  // Fluffy chestnut-gold bangs peeking under hat
  ctx.beginPath();
  ctx.moveTo(-8.8, -3.5);
  ctx.quadraticCurveTo(-5.5, -1.0, -3.2, -4.0);
  ctx.quadraticCurveTo(0, -0.5, 3.2, -4.0);
  ctx.quadraticCurveTo(6.2, -1.0, 8.8, -3.5);
  ctx.quadraticCurveTo(6.5, -8.2, 0, -8.2);
  ctx.quadraticCurveTo(-6.5, -8.2, -8.8, -3.5);
  ctx.closePath();
  paintShape(ctx, "#a86634", LINE_WARM, 1.15);

  drawChibiFace(ctx, {
    cx: 2.0,
    cy: 1.2,
    spread: 3.8,
    mood: pose.mood,
    muzzle: pose.openMouth ? "o" : "smile",
    noseY: 1.9,
  });

  // Big curved red-and-green slouchy elf hat with gleaming gold jingle bell!
  ctx.save();
  ctx.translate(0, -5.8);
  ctx.rotate(pose.earRot * 0.22);
  ctx.beginPath();
  ctx.moveTo(-8.6, 0);
  ctx.quadraticCurveTo(-2.5, -13.5, -11.5, -11.5);
  ctx.quadraticCurveTo(3.5, -10.0, 8.6, 0);
  ctx.closePath();
  paintShape(ctx, "#1f8c4d", LINE_WARM, 1.3);
  ctx.beginPath();
  ctx.roundRect(-9.2, -2.0, 18.4, 3.8, 1.9);
  paintShape(ctx, "#e23b45", LINE_WARM, 1.25);
  ctx.beginPath();
  ctx.arc(-11.5, -11.5, 2.8, 0, Math.PI * 2);
  paintShape(ctx, "#ffd854", LINE_WARM, 1.2);
  ctx.restore();

  ctx.restore();
  ctx.restore();
}
