import type { FxPool } from "../fx.ts";
import type { World } from "../world.ts";
import { enterIdle, type Critter } from "./base.ts";
import {
  LINE_WARM,
  computeRigPose,
  drawBeanBody,
  drawChibiFace,
  drawGroundShadow,
  drawKnitScarf,
  drawMochiHead,
  drawPlushEar,
  paintShape,
  traceMochiHead,
} from "./rig.ts";

export function startCatSpecial(c: Critter, world: World): boolean {
  const pile = c.pileId ? world.pileAt(c.pileId) : undefined;
  if (!pile) return false;
  c.state = "special";
  c.stateT = 0.85;
  c.special.phase = 0;
  return true;
}

export function stepCatSpecial(c: Critter, dt: number, world: World, fx: FxPool): void {
  const pile = c.pileId ? world.pileAt(c.pileId) : undefined;
  if (!pile) {
    c.state = "falling";
    return;
  }
  c.stateT -= dt;
  c.special.phase += dt;
  const u = Math.min(1, c.special.phase / 0.85);
  c.y = pile.surfaceY(c.x) - Math.sin(u * Math.PI) * 30;
  if (u >= 0.45 && u - dt / 0.85 < 0.45) {
    fx.spawnSparkles(c.x + c.dir * 8, c.y - 28, 4);
  }
  if (c.stateT <= 0) {
    c.y = pile.surfaceY(c.x);
    c.squash = 0.22;
    enterIdle(c, 1.0, 2.2);
  }
}

export function drawCat(ctx: CanvasRenderingContext2D, c: Critter, t: number): void {
  const pose = computeRigPose(c, t);
  const leaping = c.state === "special";
  const sq = c.squash + pose.breathSquash;

  ctx.save();
  ctx.translate(c.x, c.y);
  drawGroundShadow(ctx, 11.5);
  ctx.translate(0, -pose.bodyY);
  ctx.scale(c.dir * pose.scale * (1 + sq), pose.scale * (1 - sq));
  ctx.rotate(pose.bodyRot);

  // Expressive curling two-tone calico tail with warm contour!
  ctx.save();
  ctx.translate(-8.2, -9.2);
  ctx.rotate(pose.tailRot * 1.3);
  ctx.lineCap = "round";
  ctx.strokeStyle = LINE_WARM;
  ctx.lineWidth = 6.2;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.quadraticCurveTo(-8.2, -5.0, -4.8, -14.0);
  ctx.stroke();
  ctx.strokeStyle = "#f49d49";
  ctx.lineWidth = 3.8;
  ctx.stroke();
  ctx.strokeStyle = "#fffaf2";
  ctx.lineWidth = 3.6;
  ctx.beginPath();
  ctx.moveTo(-5.6, -11.2);
  ctx.lineTo(-4.8, -14.0);
  ctx.stroke();
  ctx.restore();

  // Chubby cream paws
  ctx.beginPath();
  ctx.ellipse(-4.2 + pose.footL.x, -2.2 + pose.footL.y, 3.4, 2.2, 0, 0, Math.PI * 2);
  paintShape(ctx, "#f0e8de", LINE_WARM, 1.2);
  ctx.beginPath();
  ctx.ellipse(4.4 + pose.footR.x, -2.2 + pose.footR.y, 3.4, 2.2, 0, 0, Math.PI * 2);
  paintShape(ctx, "#fffaf2", LINE_WARM, 1.2);

  // Compact milk-cream calico kitten bean body + apricot back spot
  drawBeanBody(ctx, {
    w: 9.0,
    h: 8.0,
    y: -10.0,
    fill: "#fffaf2",
    shade: "#eee6dc",
    stroke: LINE_WARM,
  });
  ctx.fillStyle = "#f49d49";
  ctx.beginPath();
  ctx.ellipse(-3.4, -11.8, 4.2, 3.0, -0.25, 0, Math.PI * 2);
  ctx.fill();

  // Articulated front paw (shows pink paw bean when leaping!)
  ctx.save();
  ctx.translate(6.4, leaping ? -17.5 : -10.2);
  ctx.rotate(leaping ? -0.9 : pose.pawRot * 0.65);
  ctx.beginPath();
  ctx.ellipse(2.0, 0, 3.4, 2.2, 0.1, 0, Math.PI * 2);
  paintShape(ctx, "#fffaf2", LINE_WARM, 1.2);
  if (leaping) {
    ctx.fillStyle = "#ff9bb3";
    ctx.beginPath();
    ctx.arc(3.4, 0, 1.25, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // Chunky berry-red knitted scarf
  drawKnitScarf(ctx, {
    y: -16.6,
    w: 7.8,
    color: "#e23b4c",
    stripeColor: "#ffe4b5",
    stroke: LINE_WARM,
    tailSwing: pose.tailRot * 0.3,
  });

  // Oversized 3/4 mochi calico kitten head!
  ctx.save();
  ctx.translate(0.9, -23.4 - pose.headY * 0.45);
  ctx.rotate(pose.headRot);

  // Plump curved calico ears (one apricot, one milk-cream)
  drawPlushEar(ctx, {
    x: -6.0,
    y: -6.0,
    w: 3.9,
    h: 7.2,
    rot: -0.22 + pose.earRot,
    fill: "#f49d49",
    inner: "#ffbfd0",
    stroke: LINE_WARM,
  });
  drawPlushEar(ctx, {
    x: 5.8,
    y: -6.0,
    w: 3.9,
    h: 7.2,
    rot: 0.22 - pose.earRot,
    fill: "#fffaf2",
    inner: "#ffbfd0",
    stroke: LINE_WARM,
  });

  drawMochiHead(ctx, {
    w: 11.4,
    h: 9.0,
    fill: "#fffaf2",
    shade: "#efe7dd",
    stroke: LINE_WARM,
  });

  // Soft calico forehead patches clipped cleanly inside head
  ctx.save();
  traceMochiHead(ctx, 11.4, 9.0);
  ctx.clip();
  ctx.fillStyle = "#f49d49";
  ctx.beginPath();
  ctx.ellipse(-4.6, -6.2, 5.2, 3.8, -0.25, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#7d563c";
  ctx.beginPath();
  ctx.ellipse(1.6, -7.2, 3.4, 2.6, 0.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  traceMochiHead(ctx, 11.4, 9.0);
  ctx.strokeStyle = LINE_WARM;
  ctx.lineWidth = 1.35;
  ctx.stroke();

  drawChibiFace(ctx, {
    cx: 2.2,
    cy: 1.2,
    spread: 4.1,
    mood: pose.mood,
    muzzle: pose.openMouth ? "o" : "w",
    noseColor: "#ff88a6",
    noseY: 1.8,
  });

  // Delicate curved kitten whiskers on both cheeks
  ctx.strokeStyle = "rgba(95, 72, 70, 0.58)";
  ctx.lineWidth = 0.9;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(-6.2, 2.0);
  ctx.quadraticCurveTo(-8.8, 1.4, -10.8, 1.0);
  ctx.moveTo(-6.2, 3.3);
  ctx.quadraticCurveTo(-8.8, 3.6, -10.5, 4.0);
  ctx.moveTo(9.4, 2.0);
  ctx.quadraticCurveTo(11.6, 1.4, 13.4, 1.0);
  ctx.moveTo(9.4, 3.3);
  ctx.quadraticCurveTo(11.6, 3.6, 13.2, 4.0);
  ctx.stroke();

  ctx.restore();
  ctx.restore();
}
