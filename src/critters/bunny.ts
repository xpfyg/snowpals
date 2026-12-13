import type { FxPool } from "../fx.ts";
import type { World } from "../world.ts";
import { enterIdle, type Critter } from "./base.ts";
import {
  LINE_COOL,
  computeRigPose,
  drawBeanBody,
  drawChibiFace,
  drawGroundShadow,
  drawMochiHead,
  paintShape,
} from "./rig.ts";

export function startBunnySpecial(c: Critter, world: World): boolean {
  const pile = c.pileId ? world.pileAt(c.pileId) : undefined;
  if (!pile || pile.heightAt(c.x) < 3.5) return false;
  c.state = "special";
  c.stateT = 2.0;
  c.special.phase = 0;
  c.special.burrowed = true;
  c.special.burrowMoved = false;
  c.squash = 0.25;
  return true;
}

export function stepBunnySpecial(c: Critter, dt: number, world: World, fx: FxPool): void {
  const pile = c.pileId ? world.pileAt(c.pileId) : undefined;
  if (!pile) {
    c.special.burrowed = false;
    c.state = "falling";
    return;
  }
  c.stateT -= dt;
  c.special.phase += dt;
  c.y = pile.surfaceY(c.x);

  if (!c.special.burrowMoved && c.stateT <= 0.65) {
    c.special.burrowMoved = true;
    fx.spawnSnowPuff(c.x, c.y - 2, 6, 65);
    const minX = pile.x + 20;
    const maxX = pile.x + pile.w - 20;
    if (maxX > minX + 10) {
      const candidate = minX + Math.random() * (maxX - minX);
      if (!pile.isOccludedAt(candidate)) {
        c.x = candidate;
      }
    }
    c.y = pile.surfaceY(c.x);
    c.special.burrowed = false;
    c.squash = -0.25;
    fx.spawnSnowPuff(c.x, c.y - 4, 9, 85);
  }

  if (c.stateT <= 0) {
    c.special.burrowed = false;
    enterIdle(c, 1.0, 2.2);
  }
}

export function drawBunny(ctx: CanvasRenderingContext2D, c: Critter, t: number): void {
  const pose = computeRigPose(c, t);
  const hop = c.state === "stroll" ? Math.abs(Math.sin(c.walkPhase)) * 6.5 : 0;
  const sq = c.squash + pose.breathSquash;

  ctx.save();
  ctx.translate(c.x, c.y);

  if (c.special.burrowed) {
    ctx.scale(c.dir * pose.scale, pose.scale);
    const wig = Math.sin(t * 10) * 0.14;
    drawBunnyEar(ctx, -3.5, -2, -0.18 + wig, false);
    drawBunnyEar(ctx, 4.0, -2, 0.16 - wig, true);
    ctx.restore();
    return;
  }

  drawGroundShadow(ctx, Math.max(7, 11.5 - hop * 0.4));
  ctx.translate(0, -hop - pose.bodyY * 0.55);
  ctx.scale(c.dir * pose.scale * (1 + sq), pose.scale * (1 - sq));
  ctx.rotate(pose.bodyRot);

  // Fluffy cotton puff tail
  ctx.beginPath();
  ctx.arc(-9.2, -7.2, 4.2, 0, Math.PI * 2);
  paintShape(ctx, "#fffdf9", LINE_COOL, 1.25);

  // Chubby hind paws
  ctx.beginPath();
  ctx.ellipse(-4.2 + pose.footL.x, -2.2 + pose.footL.y, 3.8, 2.4, 0, 0, Math.PI * 2);
  paintShape(ctx, "#edf3fb", LINE_COOL, 1.25);
  ctx.beginPath();
  ctx.ellipse(4.4 + pose.footR.x, -2.2 + pose.footR.y, 3.8, 2.4, 0, 0, Math.PI * 2);
  paintShape(ctx, "#fffdf9", LINE_COOL, 1.25);

  // Compact cream-mochi bean body
  drawBeanBody(ctx, {
    w: 9.2,
    h: 8.2,
    y: -10.2,
    fill: "#fffdf9",
    shade: "#e5edf8",
    stroke: LINE_COOL,
  });

  // Articulated front paw
  ctx.save();
  ctx.translate(6.4, -10.2);
  ctx.rotate(pose.pawRot * 0.6);
  ctx.beginPath();
  ctx.ellipse(2.0, 0.4, 3.3, 2.3, 0.18, 0, Math.PI * 2);
  paintShape(ctx, "#fffdf9", LINE_COOL, 1.25);
  ctx.restore();

  // Festive crimson satin ribbon collar & gleaming gold bell
  ctx.beginPath();
  ctx.moveTo(-7.6, -16.8);
  ctx.quadraticCurveTo(0, -14.6, 7.6, -16.8);
  ctx.quadraticCurveTo(8.2, -14.4, 7.0, -13.6);
  ctx.quadraticCurveTo(0, -11.6, -7.0, -13.6);
  ctx.quadraticCurveTo(-8.2, -14.4, -7.6, -16.8);
  ctx.closePath();
  paintShape(ctx, "#e54362", LINE_COOL, 1.2);
  ctx.beginPath();
  ctx.arc(3.8, -12.6, 2.3, 0, Math.PI * 2);
  paintShape(ctx, "#ffd954", LINE_COOL, 1.1);

  // Oversized 3/4 mochi bunny head with asymmetric plush ears (one perky, one gently lop-bent!)
  ctx.save();
  ctx.translate(0.8, -23.0 - pose.headY * 0.45);
  ctx.rotate(pose.headRot);

  drawBunnyEar(ctx, -4.0, -7.2, -0.22 + pose.earRot, true);
  drawBunnyEar(ctx, 3.8, -7.6, 0.14 - pose.earRot, false);

  drawMochiHead(ctx, {
    w: 11.4,
    h: 9.2,
    fill: "#fffdf9",
    shade: "#e7eef9",
    stroke: LINE_COOL,
  });

  drawChibiFace(ctx, {
    cx: 2.2,
    cy: 1.3,
    spread: 4.1,
    mood: pose.mood,
    muzzle: pose.openMouth ? "o" : "w",
    noseColor: "#ff88a4",
    noseY: 1.9,
  });

  ctx.restore();
  ctx.restore();
}

function drawBunnyEar(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  angle: number,
  lopTip: boolean,
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);

  if (lopTip) {
    // Endearing gently folded ear tip!
    ctx.beginPath();
    ctx.moveTo(-2.8, 1.5);
    ctx.bezierCurveTo(-4.2, -6.5, -2.4, -13.2, 0.5, -13.5);
    ctx.bezierCurveTo(3.4, -13.8, 4.8, -9.8, 2.6, -5.8);
    ctx.quadraticCurveTo(3.4, -2.5, 2.6, 1.5);
    ctx.closePath();
    paintShape(ctx, "#fffdf9", LINE_COOL, 1.3);
    ctx.fillStyle = "#ffbfd0";
    ctx.beginPath();
    ctx.ellipse(-0.2, -6.2, 1.4, 4.4, -0.1, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.beginPath();
    ctx.ellipse(0, -6.8, 3.2, 8.2, 0, 0, Math.PI * 2);
    paintShape(ctx, "#fffdf9", LINE_COOL, 1.3);
    ctx.fillStyle = "#ffbfd0";
    ctx.beginPath();
    ctx.ellipse(0.1, -6.8, 1.5, 5.2, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}
