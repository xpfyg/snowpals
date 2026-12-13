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
  traceMochiHead,
} from "./rig.ts";

export function startPuppySpecial(c: Critter, world: World): boolean {
  const pile = c.pileId ? world.pileAt(c.pileId) : undefined;
  if (!pile) return false;
  c.state = "special";
  c.stateT = 1.05;
  c.special.phase = 0;
  c.special.startX = c.x;
  return true;
}

export function stepPuppySpecial(c: Critter, dt: number, world: World, fx: FxPool): void {
  const pile = c.pileId ? world.pileAt(c.pileId) : undefined;
  if (!pile) {
    c.state = "falling";
    return;
  }
  const prevPhase = c.special.phase;
  c.stateT -= dt;
  c.special.phase += dt;

  if (c.special.phase < 0.32) {
    // Excited puppy play-bow!
    c.squash = 0.24;
    c.walkPhase += dt * 22;
    c.y = pile.surfaceY(c.x);
  } else if (c.special.phase < 0.85) {
    // Bouncy mini zoomie hop-turn!
    if (c.special.phase >= 0.58 && prevPhase < 0.58) {
      c.dir = c.dir === 1 ? -1 : 1;
    }
    const nx = c.x + c.dir * 54 * dt;
    if (nx > pile.x + 18 && nx < pile.x + pile.w - 18 && !pile.isOccludedAt(nx)) {
      c.x = nx;
    } else {
      c.dir = c.dir === 1 ? -1 : 1;
    }
    const hop = Math.abs(Math.sin((c.special.phase - 0.32) * 12)) * 14;
    c.y = pile.surfaceY(c.x) - hop;
    c.walkPhase += dt * 24;
  } else {
    // Happy snow shake-off + hearts!
    c.y = pile.surfaceY(c.x);
    c.squash = Math.sin((c.special.phase - 0.85) * 40) * 0.14;
    if (prevPhase < 0.85) {
      fx.spawnSnowPuff(c.x, c.y - 12, 7, 75);
      fx.spawnHearts(c.x, c.y - 28, 2);
    }
  }

  if (c.stateT <= 0) {
    c.y = pile.surfaceY(c.x);
    enterIdle(c, 1.0, 2.2);
  }
}

export function drawPuppy(ctx: CanvasRenderingContext2D, c: Critter, t: number): void {
  const pose = computeRigPose(c, t);
  const specialZoom = c.state === "special";
  const sq = c.squash + pose.breathSquash;

  ctx.save();
  ctx.translate(c.x, c.y);
  drawGroundShadow(ctx, 12.2);
  ctx.translate(0, -pose.bodyY);
  ctx.scale(c.dir * pose.scale * (1 + sq), pose.scale * (1 - sq));
  ctx.rotate(specialZoom && c.special.phase < 0.32 ? 0.16 : pose.bodyRot);

  // Fast-wagging fluffy honey-caramel plumed puppy tail!
  ctx.save();
  ctx.translate(-8.6, -10.0);
  ctx.rotate(pose.tailRot * (specialZoom ? 2.6 : 1.8) - 0.35);
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.bezierCurveTo(-4.5, -6.5, -10.5, -6.5, -10.8, -1.5);
  ctx.bezierCurveTo(-11.0, 2.5, -5.5, 4.2, 0, 1.6);
  ctx.closePath();
  ctx.fillStyle = "#d4965a";
  ctx.fill();
  ctx.save();
  ctx.clip();
  ctx.fillStyle = "#fffaf0";
  ctx.beginPath();
  ctx.arc(-9.2, -1.5, 3.8, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  ctx.strokeStyle = LINE_WARM;
  ctx.lineWidth = 1.25;
  ctx.lineJoin = "round";
  ctx.stroke();
  ctx.restore();

  // Chubby cream puppy paws
  ctx.beginPath();
  ctx.ellipse(-4.5 + pose.footL.x, -2.2 + pose.footL.y, 3.6, 2.4, 0, 0, Math.PI * 2);
  paintShape(ctx, "#f4e6d2", LINE_WARM, 1.2);
  ctx.beginPath();
  ctx.ellipse(4.6 + pose.footR.x, -2.2 + pose.footR.y, 3.6, 2.4, 0, 0, Math.PI * 2);
  paintShape(ctx, "#fffaf0", LINE_WARM, 1.2);

  // Stubby honey-latte bean body + cream tummy
  drawBeanBody(ctx, {
    w: 9.6,
    h: 8.2,
    y: -10.2,
    fill: "#ecc18e",
    shade: "#d6a36c",
    bellyColor: "#fffaf0",
    stroke: LINE_WARM,
  });

  // Articulated front paw
  ctx.save();
  ctx.translate(6.6, -10.2);
  ctx.rotate(pose.pawRot * 0.65);
  ctx.beginPath();
  ctx.ellipse(2.0, 0.3, 3.3, 2.3, 0.15, 0, Math.PI * 2);
  paintShape(ctx, "#fffaf0", LINE_WARM, 1.2);
  ctx.restore();

  // Sky-blue winter collar + gleaming golden jingle bell
  ctx.beginPath();
  ctx.moveTo(-7.4, -16.8);
  ctx.quadraticCurveTo(0.4, -14.6, 7.6, -16.8);
  ctx.quadraticCurveTo(8.2, -14.4, 7.0, -13.6);
  ctx.quadraticCurveTo(0.4, -11.6, -6.8, -13.6);
  ctx.closePath();
  paintShape(ctx, "#48a0eb", LINE_WARM, 1.2);
  ctx.beginPath();
  ctx.arc(3.6, -12.6, 2.4, 0, Math.PI * 2);
  paintShape(ctx, "#ffd854", LINE_WARM, 1.1);

  // Oversized 3/4 mochi floppy-eared honey puppy head!
  ctx.save();
  ctx.translate(1.0, -23.6 - pose.headY * 0.45);
  ctx.rotate(pose.headRot);

  // Cozy crimson earmuff headband arching over the crown
  ctx.strokeStyle = LINE_WARM;
  ctx.lineWidth = 4.2;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.arc(0, -1.5, 11.2, Math.PI * 1.12, Math.PI * 1.88);
  ctx.stroke();
  ctx.strokeStyle = "#e23b45";
  ctx.lineWidth = 2.0;
  ctx.stroke();

  // Signature bouncy drooping caramel lop ears!
  drawLopEar(ctx, -10.2, -1.8, 0.24 + pose.earRot * 1.4, -1);
  drawLopEar(ctx, 9.8, -1.8, -0.22 - pose.earRot * 1.4, 1);

  drawMochiHead(ctx, {
    w: 11.5,
    h: 9.2,
    fill: "#ecc18e",
    shade: "#d9a771",
    stroke: LINE_WARM,
  });

  // Soft cream lower-cheek & muzzle patch clipped cleanly inside head
  ctx.save();
  traceMochiHead(ctx, 11.5, 9.2);
  ctx.clip();
  ctx.fillStyle = "#fffaf0";
  ctx.beginPath();
  ctx.ellipse(2.4, 4.4, 7.2, 4.8, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  traceMochiHead(ctx, 11.5, 9.2);
  ctx.strokeStyle = LINE_WARM;
  ctx.lineWidth = 1.35;
  ctx.stroke();

  // Cute curly 3-puff honey forelock tuft on top of head
  ctx.beginPath();
  ctx.arc(-2.6, -8.2, 2.4, 0, Math.PI * 2);
  ctx.arc(0.4, -9.0, 2.8, 0, Math.PI * 2);
  ctx.arc(3.2, -8.0, 2.2, 0, Math.PI * 2);
  paintShape(ctx, "#ecc18e", LINE_WARM, 1.15);

  // Fluffy red-and-cream plush Christmas earmuff puffs hugging the sides of the head!
  for (const sx of [-1, 1]) {
    ctx.beginPath();
    ctx.ellipse(sx * 10.6, -1.8, 2.8, 3.6, 0, 0, Math.PI * 2);
    paintShape(ctx, "#fffdf9", LINE_WARM, 1.15);
    ctx.beginPath();
    ctx.ellipse(sx * 11.2, -1.8, 1.7, 2.5, 0, 0, Math.PI * 2);
    paintShape(ctx, "#e23b45", LINE_WARM, 1.0);
  }

  drawChibiFace(ctx, {
    cx: 2.3,
    cy: 1.1,
    spread: 4.1,
    mood: pose.mood,
    irisGlow: "rgba(255, 188, 125, 0.45)",
    muzzle: pose.openMouth ? "o" : "blep",
    noseColor: "#331f1a",
    noseY: 1.8,
  });

  ctx.restore();
  ctx.restore();
}

function drawLopEar(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  angle: number,
  side: -1 | 1,
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.beginPath();
  ctx.moveTo(0, -2.0);
  ctx.bezierCurveTo(side * 4.8, -1.2, side * 5.6, 6.2, side * 2.2, 9.2);
  ctx.bezierCurveTo(side * -0.5, 11.0, side * -3.6, 8.2, side * -2.2, 2.4);
  ctx.closePath();
  paintShape(ctx, "#c78850", LINE_WARM, 1.3);
  ctx.restore();
}
