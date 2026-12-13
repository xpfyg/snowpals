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

export function startFoxSpecial(c: Critter, world: World): boolean {
  const pile = c.pileId ? world.pileAt(c.pileId) : undefined;
  if (!pile || pile.heightAt(c.x) < 3) return false;
  c.state = "special";
  c.stateT = 1.65;
  c.special.phase = 0;
  c.special.startX = c.x;
  c.special.startY = pile.surfaceY(c.x);
  const targetX = Math.max(pile.x + 20, Math.min(pile.x + pile.w - 20, c.x + c.dir * 38));
  c.special.targetX = targetX;
  return true;
}

export function stepFoxSpecial(c: Critter, dt: number, world: World, fx: FxPool): void {
  const pile = c.pileId ? world.pileAt(c.pileId) : undefined;
  if (!pile) {
    c.state = "falling";
    return;
  }
  c.stateT -= dt;
  c.special.phase += dt;

  if (c.special.phase < 0.45) {
    const u = c.special.phase / 0.45;
    c.x = c.special.startX + (c.special.targetX - c.special.startX) * u;
    const baseY = pile.surfaceY(c.x);
    c.y = baseY - Math.sin(u * Math.PI) * 32;
  } else if (c.special.phase < 1.45) {
    if (c.special.phase - dt < 0.45) {
      fx.spawnSnowPuff(c.x, pile.surfaceY(c.x) - 2, 10, 95);
    }
    c.x = c.special.targetX;
    c.y = pile.surfaceY(c.x);
  } else {
    if (c.special.phase - dt < 1.45) {
      c.special.snowFaceT = 2.4;
      c.squash = -0.22;
      fx.spawnSnowPuff(c.x, pile.surfaceY(c.x) - 8, 7, 70);
    }
    c.y = pile.surfaceY(c.x);
  }

  if (c.stateT <= 0) {
    enterIdle(c, 1.0, 2.2);
  }
}

export function drawFox(ctx: CanvasRenderingContext2D, c: Critter, t: number): void {
  const pose = computeRigPose(c, t);
  const sq = c.squash + pose.breathSquash;

  ctx.save();
  ctx.translate(c.x, c.y);

  // Head-down stuck in snow pose!
  if (c.state === "special" && c.special.phase >= 0.45 && c.special.phase < 1.45) {
    drawGroundShadow(ctx, 11);
    ctx.scale(c.dir * pose.scale, pose.scale);
    ctx.rotate(Math.sin(t * 22) * 0.16);
    ctx.beginPath();
    ctx.ellipse(-2.5, -24, 6.2, 11.2, -0.22, 0, Math.PI * 2);
    paintShape(ctx, "#f47b38", LINE_WARM, 1.3);
    ctx.beginPath();
    ctx.arc(-4.8, -33.5, 4.6, 0, Math.PI * 2);
    paintShape(ctx, "#fffaf2", LINE_WARM, 1.25);
    ctx.beginPath();
    ctx.ellipse(0, -10, 8.8, 9.6, 0, 0, Math.PI * 2);
    paintShape(ctx, "#f47b38", LINE_WARM, 1.3);
    ctx.beginPath();
    ctx.ellipse(-6, -15 + Math.sin(t * 26) * 2, 2.5, 4.4, -0.4, 0, Math.PI * 2);
    paintShape(ctx, "#4b2c22", LINE_WARM, 1.15);
    ctx.beginPath();
    ctx.ellipse(6, -15 - Math.sin(t * 26) * 2, 2.5, 4.4, 0.4, 0, Math.PI * 2);
    paintShape(ctx, "#4b2c22", LINE_WARM, 1.15);
    ctx.restore();
    return;
  }

  drawGroundShadow(ctx, 12.5);
  ctx.translate(0, -pose.bodyY);
  ctx.scale(c.dir * pose.scale * (1 + sq), pose.scale * (1 - sq));
  ctx.rotate(pose.bodyRot);

  // Giant cloud-like white-tipped S-curve brush tail
  ctx.save();
  ctx.translate(-8.0, -8.0);
  ctx.rotate(-0.3 + pose.tailRot);
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.bezierCurveTo(-5, -8.5, -14.5, -8.0, -16.5, -2.5);
  ctx.bezierCurveTo(-18.0, 2.5, -9.5, 5.5, 0, 1.8);
  ctx.closePath();
  ctx.fillStyle = "#f47b38";
  ctx.fill();
  ctx.save();
  ctx.clip();
  ctx.fillStyle = "#fffaf2";
  ctx.beginPath();
  ctx.arc(-14.2, -2.2, 5.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  ctx.strokeStyle = LINE_WARM;
  ctx.lineWidth = 1.3;
  ctx.lineJoin = "round";
  ctx.stroke();
  ctx.restore();

  // Dark cocoa little socks
  ctx.beginPath();
  ctx.ellipse(-4.2 + pose.footL.x, -2.2 + pose.footL.y, 3.4, 2.4, 0, 0, Math.PI * 2);
  paintShape(ctx, "#4b2c22", LINE_WARM, 1.2);
  ctx.beginPath();
  ctx.ellipse(4.5 + pose.footR.x, -2.2 + pose.footR.y, 3.4, 2.4, 0, 0, Math.PI * 2);
  paintShape(ctx, "#5c372b", LINE_WARM, 1.2);

  // Stubby apricot-tangerine bean torso with cream tummy
  drawBeanBody(ctx, {
    w: 9.2,
    h: 8.2,
    y: -10.2,
    fill: "#f47b38",
    shade: "#db6222",
    bellyColor: "#fff8ee",
    stroke: LINE_WARM,
  });

  // Articulated front paw with cocoa mitten
  ctx.save();
  ctx.translate(6.2, -10.6);
  ctx.rotate(pose.pawRot * 0.6);
  ctx.beginPath();
  ctx.ellipse(2.0, 0.2, 3.6, 2.3, 0.18, 0, Math.PI * 2);
  paintShape(ctx, "#5c372b", LINE_WARM, 1.2);
  ctx.restore();

  // Snug pine-green knit scarf with gold stripes
  drawKnitScarf(ctx, {
    y: -16.8,
    w: 8.0,
    color: "#228b54",
    stripeColor: "#ffd854",
    stroke: LINE_WARM,
    tailSwing: pose.tailRot * 0.35,
  });

  // Oversized 3/4 mochi fox head with curved velvet-tipped ears & cream cheek ruffs!
  ctx.save();
  ctx.translate(0.9, -23.4 - pose.headY * 0.45);
  ctx.rotate(pose.headRot);

  drawPlushEar(ctx, {
    x: -6.0,
    y: -6.2,
    w: 4.2,
    h: 8.4,
    rot: -0.26 + pose.earRot,
    fill: "#f47b38",
    tipColor: "#4b2c22",
    inner: "#fff5e6",
    stroke: LINE_WARM,
  });
  drawPlushEar(ctx, {
    x: 5.6,
    y: -6.2,
    w: 4.2,
    h: 8.4,
    rot: 0.22 - pose.earRot,
    fill: "#f47b38",
    tipColor: "#4b2c22",
    inner: "#fff5e6",
    stroke: LINE_WARM,
  });

  drawMochiHead(ctx, {
    w: 11.6,
    h: 9.2,
    fill: "#f47b38",
    shade: "#de6424",
    stroke: LINE_WARM,
  });

  // Smooth cream lower-cheek ruffs clipped cleanly inside mochi head
  ctx.save();
  traceMochiHead(ctx, 11.6, 9.2);
  ctx.clip();
  ctx.fillStyle = "#fff8ee";
  ctx.beginPath();
  ctx.ellipse(-6.2, 4.4, 6.8, 5.2, 0.2, 0, Math.PI * 2);
  ctx.ellipse(7.2, 4.4, 6.8, 5.2, -0.2, 0, Math.PI * 2);
  ctx.ellipse(2.2, 5.6, 6.4, 4.6, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Re-stroke head contour cleanly over cream ruffs
  traceMochiHead(ctx, 11.6, 9.2);
  ctx.strokeStyle = LINE_WARM;
  ctx.lineWidth = 1.35;
  ctx.stroke();

  drawChibiFace(ctx, {
    cx: 2.3,
    cy: 1.2,
    spread: 4.1,
    mood: pose.mood,
    muzzle: pose.openMouth ? "o" : "w",
    noseColor: "#2d1d18",
    noseY: 1.9,
  });

  // Fluffy snow powder on snout & crown after diving!
  if (c.special.snowFaceT > 0) {
    ctx.beginPath();
    ctx.arc(3.8, 1.5, 3.0, 0, Math.PI * 2);
    paintShape(ctx, "#ffffff", "#b8cce6", 1.0);
    ctx.beginPath();
    ctx.arc(-1.0, -5.2, 2.3, 0, Math.PI * 2);
    paintShape(ctx, "#ffffff", "#b8cce6", 1.0);
  }

  ctx.restore();
  ctx.restore();
}
