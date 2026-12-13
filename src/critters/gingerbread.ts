import type { FxPool } from "../fx.ts";
import type { World } from "../world.ts";
import { enterIdle, type Critter } from "./base.ts";
import {
  LINE_WARM,
  computeRigPose,
  drawBeanBody,
  drawChibiFace,
  drawGroundShadow,
  drawMochiHead,
  paintShape,
} from "./rig.ts";

export function startGingerbreadSpecial(c: Critter, world: World): boolean {
  const pile = c.pileId ? world.pileAt(c.pileId) : undefined;
  if (!pile) return false;
  c.state = "special";
  c.stateT = 0.72;
  c.special.phase = 0;
  c.special.startY = pile.surfaceY(c.x);
  return true;
}

export function stepGingerbreadSpecial(c: Critter, dt: number, world: World, fx: FxPool): void {
  const pile = c.pileId ? world.pileAt(c.pileId) : undefined;
  if (!pile) {
    c.state = "falling";
    return;
  }
  c.stateT -= dt;
  c.special.phase += dt;
  const u = Math.min(1, c.special.phase / 0.72);
  c.y = pile.surfaceY(c.x) - Math.sin(u * Math.PI) * 34;
  c.special.spinAngle = -u * Math.PI * 2;

  if (u >= 0.5 && u - dt / 0.72 < 0.5) {
    fx.spawnSparkles(c.x, c.y - 16, 6);
  }

  if (c.stateT <= 0) {
    c.y = pile.surfaceY(c.x);
    c.special.spinAngle = 0;
    c.squash = 0.25;
    fx.spawnHearts(c.x, c.y - 26, 2);
    enterIdle(c, 0.9, 2.0);
  }
}

export function drawGingerbread(ctx: CanvasRenderingContext2D, c: Critter, t: number): void {
  const pose = computeRigPose(c, t);
  const hop = c.state === "stroll" ? Math.abs(Math.sin(c.walkPhase)) * 4.2 : 0;
  const sq = c.squash + pose.breathSquash;

  ctx.save();
  ctx.translate(c.x, c.y);
  drawGroundShadow(ctx, 11.2);
  ctx.translate(0, -hop - pose.bodyY * 0.55);
  ctx.scale(c.dir * pose.scale * (1 + sq), pose.scale * (1 - sq));

  if (c.special.spinAngle !== 0) {
    ctx.translate(0, -16);
    ctx.rotate(c.special.spinAngle);
    ctx.translate(0, 16);
  } else {
    ctx.rotate(pose.bodyRot);
  }

  const cookie = "#c97a3b";
  const cookieShade = "#ad6128";
  const icing = "#fffdf8";

  // Plump stubby cookie legs with wavy royal-icing cuffs
  ctx.beginPath();
  ctx.ellipse(-4.2 + pose.footL.x, -3.0 + pose.footL.y, 3.6, 3.0, 0, 0, Math.PI * 2);
  paintShape(ctx, cookieShade, LINE_WARM, 1.25);
  ctx.beginPath();
  ctx.ellipse(4.2 + pose.footR.x, -3.0 + pose.footR.y, 3.6, 3.0, 0, 0, Math.PI * 2);
  paintShape(ctx, cookie, LINE_WARM, 1.25);
  ctx.strokeStyle = icing;
  ctx.lineWidth = 1.6;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(2.0 + pose.footR.x, -2.8 + pose.footR.y);
  ctx.lineTo(6.4 + pose.footR.x, -2.8 + pose.footR.y);
  ctx.stroke();

  // Chubby gingerbread bean torso
  drawBeanBody(ctx, {
    w: 9.4,
    h: 8.6,
    y: -10.8,
    fill: cookie,
    shade: cookieShade,
    stroke: LINE_WARM,
  });

  // Jewel-like gumdrop buttons (ruby & emerald with candy shine)
  for (const [by, col] of [
    [-12.6, "#e63946"],
    [-7.6, "#24a159"],
  ] as [number, string][]) {
    ctx.beginPath();
    ctx.arc(2.2, by, 2.2, 0, Math.PI * 2);
    paintShape(ctx, col, LINE_WARM, 1.0);
    ctx.fillStyle = "rgba(255, 255, 255, 0.8)";
    ctx.beginPath();
    ctx.arc(1.5, by - 0.7, 0.7, 0, Math.PI * 2);
    ctx.fill();
  }

  // Articulated waving cookie arm with royal-icing cuff
  ctx.save();
  ctx.translate(7.2, -12.2);
  ctx.rotate(pose.pawRot * 0.7);
  ctx.beginPath();
  ctx.ellipse(2.2, 0, 3.8, 2.5, 0.15, 0, Math.PI * 2);
  paintShape(ctx, cookie, LINE_WARM, 1.25);
  ctx.strokeStyle = icing;
  ctx.lineWidth = 1.55;
  ctx.beginPath();
  ctx.moveTo(3.4, -1.6);
  ctx.lineTo(3.4, 1.6);
  ctx.stroke();
  ctx.restore();

  // Festive holly-green bow-tie with ruby berry knot
  ctx.beginPath();
  ctx.ellipse(-1.4, -17.8, 3.8, 2.2, 0.22, 0, Math.PI * 2);
  paintShape(ctx, "#229152", LINE_WARM, 1.1);
  ctx.beginPath();
  ctx.ellipse(4.8, -17.8, 3.8, 2.2, -0.22, 0, Math.PI * 2);
  paintShape(ctx, "#229152", LINE_WARM, 1.1);
  ctx.beginPath();
  ctx.arc(1.7, -17.8, 1.9, 0, Math.PI * 2);
  paintShape(ctx, "#e63946", LINE_WARM, 1.0);

  // Oversized 3/4 mochi gingerbread head with glossy royal-icing hair swirl!
  ctx.save();
  ctx.translate(0.6, -24.8 - pose.headY * 0.45);
  ctx.rotate(pose.headRot);

  drawMochiHead(ctx, {
    w: 11.4,
    h: 9.4,
    fill: cookie,
    shade: cookieShade,
    stroke: LINE_WARM,
  });

  // Piped scalloped royal-icing frosting dollop on top
  ctx.beginPath();
  ctx.moveTo(-8.2, -4.8);
  ctx.quadraticCurveTo(-5.8, -10.5, 0, -10.2);
  ctx.quadraticCurveTo(5.8, -10.5, 8.2, -4.8);
  ctx.quadraticCurveTo(5.2, -3.2, 2.6, -5.2);
  ctx.quadraticCurveTo(0, -3.0, -2.6, -5.2);
  ctx.quadraticCurveTo(-5.2, -3.2, -8.2, -4.8);
  ctx.closePath();
  paintShape(ctx, icing, LINE_WARM, 1.2);

  // Cute holly berry garnish on icing!
  ctx.beginPath();
  ctx.ellipse(5.8, -7.8, 2.6, 1.3, -0.4, 0, Math.PI * 2);
  paintShape(ctx, "#249956", LINE_WARM, 0.9);
  ctx.beginPath();
  ctx.arc(4.8, -7.2, 1.35, 0, Math.PI * 2);
  paintShape(ctx, "#e63946", LINE_WARM, 0.85);

  drawChibiFace(ctx, {
    cx: 2.0,
    cy: 1.0,
    spread: 3.9,
    mood: pose.mood,
    eyeColor: "#2a1710",
    muzzle: pose.openMouth ? "o" : "none",
    noseY: 1.8,
  });

  // Sweet cream-white piped icing smile
  if (!pose.openMouth) {
    ctx.strokeStyle = icing;
    ctx.lineWidth = 1.65;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.arc(2.2, 1.9, 2.5, 0.14 * Math.PI, 0.86 * Math.PI);
    ctx.stroke();
  }

  ctx.restore();
  ctx.restore();
}
