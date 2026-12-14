import type { FxPool } from "../fx.ts";
import type { SnowballManager } from "../snowball.ts";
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

export function startShibaSpecial(c: Critter, world: World): boolean {
  const pile = c.pileId ? world.pileAt(c.pileId) : undefined;
  if (!pile) return false;
  c.state = "special";
  c.stateT = 1.25;
  c.special.phase = 0;
  return true;
}

export function stepShibaSpecial(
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
  c.y = pile.surfaceY(c.x);
  c.walkPhase += dt * 24;

  if (Math.random() < dt * 14) {
    fx.spawnSnowPuff(c.x - c.dir * 8, c.y - 3, 2, 70);
  }

  if (c.stateT <= 0) {
    if (snowballs.canCritterSpawnBall()) {
      const bx = Math.max(pile.x + 12, Math.min(pile.x + pile.w - 12, c.x - c.dir * 14));
      const b = snowballs.spawnBall(bx, pile.surfaceY(bx) - 7 + 1.5, 7, pile.id, "rest");
      b.vx = -c.dir * 95;
    }
    enterIdle(c, 0.9, 2.0);
  }
}

export function drawShiba(ctx: CanvasRenderingContext2D, c: Critter, t: number): void {
  const pose = computeRigPose(c, t);
  const digging = c.state === "special";
  const sq = c.squash + pose.breathSquash;

  ctx.save();
  ctx.translate(c.x, c.y);
  drawGroundShadow(ctx, 12);
  ctx.translate(0, -pose.bodyY);
  ctx.scale(c.dir * pose.scale * (1 + sq), pose.scale * (1 - sq));
  ctx.rotate(digging ? 0.18 : pose.bodyRot);

  // Wagging curled cinnamon-roll shiba tail
  ctx.save();
  ctx.translate(-8.6, -10.8);
  ctx.rotate(pose.tailRot * 1.4);
  ctx.beginPath();
  ctx.arc(-2.4, -3.2, 4.6, 0, Math.PI * 2);
  paintShape(ctx, "#f09c42", LINE_WARM, 1.25);
  ctx.fillStyle = "#fff7eb";
  ctx.beginPath();
  ctx.arc(-1.6, -2.6, 2.3, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Plump cream puppy paws
  ctx.beginPath();
  ctx.ellipse(-4.6 + pose.footL.x, -2.2 + pose.footL.y, 3.6, 2.3, 0, 0, Math.PI * 2);
  paintShape(ctx, "#f4e6d2", LINE_WARM, 1.2);
  ctx.beginPath();
  ctx.ellipse(4.6 + pose.footR.x, -2.2 + pose.footR.y, 3.6, 2.3, 0, 0, Math.PI * 2);
  paintShape(ctx, "#fff8ed", LINE_WARM, 1.2);

  // Stubby toasted-sesame shiba bean body + cream chest
  drawBeanBody(ctx, {
    w: 9.6,
    h: 8.2,
    y: -10.2,
    fill: "#f09c42",
    shade: "#d98229",
    bellyColor: "#fff8ed",
    stroke: LINE_WARM,
  });

  // Articulated front paw
  ctx.save();
  ctx.translate(6.6, -10.2);
  ctx.rotate(pose.pawRot * 0.65);
  ctx.beginPath();
  ctx.ellipse(2.0, 0.3, 3.3, 2.3, 0.15, 0, Math.PI * 2);
  paintShape(ctx, "#fff8ed", LINE_WARM, 1.2);
  ctx.restore();

  // Festive crimson triangle bandana + gold bell
  ctx.beginPath();
  ctx.moveTo(-7.2, -16.8);
  ctx.quadraticCurveTo(0.5, -14.8, 7.6, -16.8);
  ctx.lineTo(3.2, -9.8);
  ctx.closePath();
  paintShape(ctx, "#e23b45", LINE_WARM, 1.2);
  ctx.beginPath();
  ctx.arc(3.0, -13.6, 2.1, 0, Math.PI * 2);
  paintShape(ctx, "#ffd854", LINE_WARM, 1.05);

  // Oversized 3/4 mame-shiba mochi head!
  ctx.save();
  ctx.translate(1.0, -23.6 - pose.headY * 0.45);
  ctx.rotate(pose.headRot);

  // Rounded plush shiba ears
  drawPlushEar(ctx, {
    x: -6.2,
    y: -6.0,
    w: 3.8,
    h: 7.4,
    rot: -0.24 + pose.earRot,
    fill: "#f09c42",
    inner: "#ffeed6",
    stroke: LINE_WARM,
  });
  drawPlushEar(ctx, {
    x: 5.8,
    y: -6.0,
    w: 3.8,
    h: 7.4,
    rot: 0.22 - pose.earRot,
    fill: "#f09c42",
    inner: "#ffeed6",
    stroke: LINE_WARM,
  });

  drawMochiHead(ctx, {
    w: 11.8,
    h: 9.4,
    fill: "#f09c42",
    shade: "#dc852b",
    stroke: LINE_WARM,
  });

  // Smooth cream urajiro lower-cheek & muzzle mask clipped cleanly inside head
  ctx.save();
  traceMochiHead(ctx, 11.8, 9.4);
  ctx.clip();
  ctx.fillStyle = "#fff8ed";
  ctx.beginPath();
  ctx.ellipse(-6.2, 4.4, 6.8, 5.2, 0.15, 0, Math.PI * 2);
  ctx.ellipse(7.2, 4.4, 6.8, 5.2, -0.15, 0, Math.PI * 2);
  ctx.ellipse(2.2, 5.4, 6.2, 4.8, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  traceMochiHead(ctx, 11.8, 9.4);
  ctx.strokeStyle = LINE_WARM;
  ctx.lineWidth = 1.35;
  ctx.stroke();

  // Iconic plump cream mame-shiba eyebrow beans!
  ctx.fillStyle = "#fff8ed";
  ctx.beginPath();
  ctx.ellipse(-1.4, -2.5, 1.65, 1.05, -0.15, 0, Math.PI * 2);
  ctx.ellipse(6.0, -2.5, 1.65, 1.05, 0.15, 0, Math.PI * 2);
  ctx.fill();

  const showBlep = !pose.openMouth && (pose.mood === "happy" || c.state === "stroll");
  drawChibiFace(ctx, {
    cx: 2.3,
    cy: 1.2,
    spread: 4.1,
    mood: pose.mood,
    muzzle: pose.openMouth ? "o" : showBlep ? "blep" : "w",
    noseColor: "#2d1d18",
    noseY: 1.9,
    showBrows: false,
  });

  // Jaunty drooping Santa hat with fluffy white trim & pom-pom!
  ctx.save();
  ctx.translate(-0.6, -7.4);
  ctx.rotate(-0.14 + pose.earRot * 0.25);
  ctx.beginPath();
  ctx.moveTo(-7.2, 0.2);
  ctx.quadraticCurveTo(-2.5, -11.5, -10.5, -9.8);
  ctx.quadraticCurveTo(2.5, -8.5, 7.2, 0.2);
  ctx.closePath();
  paintShape(ctx, "#e23b45", LINE_WARM, 1.25);
  ctx.beginPath();
  ctx.roundRect(-8.0, -1.6, 16.0, 3.6, 1.8);
  paintShape(ctx, "#fffdf9", LINE_WARM, 1.25);
  ctx.beginPath();
  ctx.arc(-10.5, -9.8, 2.9, 0, Math.PI * 2);
  paintShape(ctx, "#fffdf9", LINE_WARM, 1.25);
  ctx.restore();

  ctx.restore();
  ctx.restore();
}
