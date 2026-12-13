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
  drawPlushEar,
  paintShape,
  traceMochiHead,
} from "./rig.ts";

export function startTuxcatSpecial(c: Critter, world: World): boolean {
  const pile = c.pileId ? world.pileAt(c.pileId) : undefined;
  if (!pile || pile.w < 70) return false;
  c.state = "special";
  c.stateT = 0.95;
  c.special.phase = 0;
  c.special.startX = c.x;
  const leftRoom = c.x - (pile.x + 18);
  const rightRoom = pile.x + pile.w - 18 - c.x;
  c.dir = rightRoom >= leftRoom ? 1 : -1;
  c.special.targetX = Math.max(pile.x + 18, Math.min(pile.x + pile.w - 18, c.x + c.dir * 46));
  return true;
}

export function stepTuxcatSpecial(c: Critter, dt: number, world: World, fx: FxPool): void {
  const pile = c.pileId ? world.pileAt(c.pileId) : undefined;
  if (!pile) {
    c.state = "falling";
    return;
  }
  const prevPhase = c.special.phase;
  c.stateT -= dt;
  c.special.phase += dt;

  if (c.special.phase < 0.35) {
    // Playful butt-wiggle pounce windup!
    c.squash = 0.22 + Math.sin(c.special.phase * 36) * 0.06;
    c.y = pile.surfaceY(c.x);
  } else {
    const u = Math.min(1, (c.special.phase - 0.35) / 0.6);
    const prevU = Math.max(0, (prevPhase - 0.35) / 0.6);
    c.x = c.special.startX + (c.special.targetX - c.special.startX) * u;
    c.y = pile.surfaceY(c.x) - Math.sin(u * Math.PI) * 26;
    c.squash = -0.14 * Math.sin(u * Math.PI);
    if (u >= 0.5 && prevU < 0.5) {
      fx.spawnSparkles(c.x + c.dir * 6, c.y - 24, 5);
    }
  }

  if (c.stateT <= 0) {
    c.x = c.special.targetX;
    c.y = pile.surfaceY(c.x);
    c.squash = 0.24;
    c.bubble = { kind: "note", age: 0, life: 1.0 };
    fx.spawnSnowPuff(c.x, c.y - 4, 7, 72);
    enterIdle(c, 1.0, 2.2);
  }
}

export function drawTuxcat(ctx: CanvasRenderingContext2D, c: Critter, t: number): void {
  const pose = computeRigPose(c, t);
  const pouncing = c.state === "special" && c.special.phase >= 0.35;
  const sq = c.squash + pose.breathSquash;

  ctx.save();
  ctx.translate(c.x, c.y);
  drawGroundShadow(ctx, pouncing ? 9.5 : 11.5);
  ctx.translate(0, -pose.bodyY);
  ctx.scale(c.dir * pose.scale * (1 + sq), pose.scale * (1 - sq));
  ctx.rotate(pouncing ? 0.14 : pose.bodyRot);

  // Expressive curling midnight-charcoal tail with cream-white tip!
  ctx.save();
  ctx.translate(-8.2, -9.2);
  ctx.rotate(pose.tailRot * 1.45);
  ctx.lineCap = "round";
  ctx.strokeStyle = LINE_WARM;
  ctx.lineWidth = 6.2;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.quadraticCurveTo(-8.6, -5.2, -5.2, -14.4);
  ctx.stroke();
  ctx.strokeStyle = "#313344";
  ctx.lineWidth = 3.8;
  ctx.stroke();
  ctx.strokeStyle = "#fffdf8";
  ctx.lineWidth = 3.6;
  ctx.beginPath();
  ctx.moveTo(-6.0, -11.4);
  ctx.lineTo(-5.2, -14.4);
  ctx.stroke();
  ctx.restore();

  // Four cute snow-white sock paws
  ctx.beginPath();
  ctx.ellipse(-4.2 + pose.footL.x, -2.2 + pose.footL.y, 3.4, 2.2, 0, 0, Math.PI * 2);
  paintShape(ctx, "#eef2f8", LINE_WARM, 1.2);
  ctx.beginPath();
  ctx.ellipse(4.4 + pose.footR.x, -2.2 + pose.footR.y, 3.4, 2.2, 0, 0, Math.PI * 2);
  paintShape(ctx, "#fffdf8", LINE_WARM, 1.2);

  // Stubby midnight-charcoal tuxedo bean body + snow-white chest bib
  drawBeanBody(ctx, {
    w: 9.0,
    h: 8.0,
    y: -10.0,
    fill: "#313344",
    shade: "#232533",
    bellyColor: "#fffdf8",
    stroke: LINE_WARM,
  });

  // Articulated front paw with white mitten
  ctx.save();
  ctx.translate(6.4, pouncing ? -16.0 : -10.2);
  ctx.rotate(pouncing ? -0.85 : pose.pawRot * 0.65);
  ctx.beginPath();
  ctx.ellipse(2.0, 0, 3.4, 2.2, 0.1, 0, Math.PI * 2);
  paintShape(ctx, "#fffdf8", LINE_WARM, 1.2);
  ctx.restore();

  // Holly-green satin bow collar + gleaming golden jingle bell
  ctx.beginPath();
  ctx.moveTo(-7.2, -16.8);
  ctx.quadraticCurveTo(0, -14.6, 7.2, -16.8);
  ctx.quadraticCurveTo(7.8, -14.4, 6.6, -13.6);
  ctx.quadraticCurveTo(0, -11.6, -6.6, -13.6);
  ctx.quadraticCurveTo(-7.8, -14.4, -7.2, -16.8);
  ctx.closePath();
  paintShape(ctx, "#229456", LINE_WARM, 1.15);
  ctx.beginPath();
  ctx.ellipse(-0.2, -14.0, 3.4, 2.0, 0.25, 0, Math.PI * 2);
  paintShape(ctx, "#229456", LINE_WARM, 1.05);
  ctx.beginPath();
  ctx.ellipse(5.8, -14.0, 3.4, 2.0, -0.25, 0, Math.PI * 2);
  paintShape(ctx, "#229456", LINE_WARM, 1.05);
  ctx.beginPath();
  ctx.arc(2.8, -13.2, 2.2, 0, Math.PI * 2);
  paintShape(ctx, "#ffd854", LINE_WARM, 1.05);

  // Oversized 3/4 mochi tuxedo kitten head!
  ctx.save();
  ctx.translate(0.9, -23.4 - pose.headY * 0.45);
  ctx.rotate(pose.headRot);

  // Plump rounded charcoal ears with rose-pink insides
  drawPlushEar(ctx, {
    x: -6.0,
    y: -6.0,
    w: 3.9,
    h: 7.4,
    rot: -0.22 + pose.earRot,
    fill: "#313344",
    inner: "#ffbfd0",
    stroke: LINE_WARM,
  });
  drawPlushEar(ctx, {
    x: 5.8,
    y: -6.0,
    w: 3.9,
    h: 7.4,
    rot: 0.22 - pose.earRot,
    fill: "#313344",
    inner: "#ffbfd0",
    stroke: LINE_WARM,
  });

  drawMochiHead(ctx, {
    w: 11.4,
    h: 9.0,
    fill: "#313344",
    shade: "#242636",
    stroke: LINE_WARM,
  });

  // Inverted-heart snow-white lower-cheek & muzzle blaze clipped cleanly inside head
  ctx.save();
  traceMochiHead(ctx, 11.4, 9.0);
  ctx.clip();
  ctx.fillStyle = "#fffdf8";
  ctx.beginPath();
  ctx.moveTo(2.2, -0.8);
  ctx.quadraticCurveTo(6.8, 0.8, 12.2, 3.2);
  ctx.lineTo(12.2, 11.0);
  ctx.lineTo(-12.2, 11.0);
  ctx.lineTo(-12.2, 3.6);
  ctx.quadraticCurveTo(-2.4, 1.2, 2.2, -0.8);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  traceMochiHead(ctx, 11.4, 9.0);
  ctx.strokeStyle = LINE_WARM;
  ctx.lineWidth = 1.35;
  ctx.stroke();

  // Festive holly-leaf & twin red-berry sprig tucked by left ear!
  ctx.beginPath();
  ctx.ellipse(-4.6, -7.8, 3.2, 1.6, -0.42, 0, Math.PI * 2);
  paintShape(ctx, "#229456", LINE_WARM, 0.95);
  ctx.beginPath();
  ctx.ellipse(-1.2, -8.4, 2.8, 1.4, 0.35, 0, Math.PI * 2);
  paintShape(ctx, "#2ab068", LINE_WARM, 0.95);
  ctx.beginPath();
  ctx.arc(-3.0, -7.0, 1.45, 0, Math.PI * 2);
  paintShape(ctx, "#e63946", LINE_WARM, 0.85);
  ctx.beginPath();
  ctx.arc(-1.2, -6.5, 1.25, 0, Math.PI * 2);
  paintShape(ctx, "#ff4d57", LINE_WARM, 0.85);

  drawChibiFace(ctx, {
    cx: 2.2,
    cy: 1.1,
    spread: 4.1,
    mood: pose.mood,
    eyeColor: "#1b1a26",
    irisGlow: "rgba(130, 242, 182, 0.52)",
    muzzle: pose.openMouth ? "o" : "w",
    noseColor: "#ff8ca8",
    noseY: 1.8,
  });

  // Delicate cream-white whiskers visible cleanly against dark & white cheeks
  ctx.strokeStyle = "rgba(245, 242, 238, 0.78)";
  ctx.lineWidth = 0.95;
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
