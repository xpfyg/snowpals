import type { FxPool } from "../fx.ts";
import type { World } from "../world.ts";
import { enterIdle, type Critter } from "./base.ts";
import {
  LINE_COOL,
  computeRigPose,
  drawChibiFace,
  drawGroundShadow,
  paintShape,
} from "./rig.ts";

export function startSealSpecial(c: Critter, world: World): boolean {
  const pile = c.pileId ? world.pileAt(c.pileId) : undefined;
  if (!pile || pile.w < 80) return false;
  c.state = "special";
  c.stateT = 1.3;
  c.special.phase = 0;
  const leftRoom = c.x - (pile.x + 18);
  const rightRoom = pile.x + pile.w - 18 - c.x;
  c.dir = rightRoom >= leftRoom ? 1 : -1;
  return true;
}

export function stepSealSpecial(c: Critter, dt: number, world: World, fx: FxPool): void {
  const pile = c.pileId ? world.pileAt(c.pileId) : undefined;
  if (!pile) {
    c.state = "falling";
    return;
  }
  c.stateT -= dt;
  c.special.phase += dt;
  const speed = 78;
  const nx = c.x + c.dir * speed * dt;
  if (nx > pile.x + 18 && nx < pile.x + pile.w - 18 && !pile.isOccludedAt(nx)) {
    c.x = nx;
  } else {
    c.dir = c.dir === 1 ? -1 : 1;
  }
  const bounce = Math.abs(Math.sin(c.special.phase * 9)) * 7;
  c.y = pile.surfaceY(c.x) - bounce;
  if (Math.random() < dt * 10) {
    fx.spawnSnowPuff(c.x - c.dir * 8, pile.surfaceY(c.x) - 2, 1, 40);
  }
  if (c.stateT <= 0) {
    c.y = pile.surfaceY(c.x);
    enterIdle(c, 1.0, 2.2);
  }
}

export function drawSeal(ctx: CanvasRenderingContext2D, c: Critter, t: number): void {
  const pose = computeRigPose(c, t);
  const bob = c.state === "stroll" ? Math.abs(Math.sin(c.walkPhase)) * 3.4 : 0;
  const sq = c.squash + pose.breathSquash;

  ctx.save();
  ctx.translate(c.x, c.y);
  drawGroundShadow(ctx, 14.5);
  ctx.translate(0, -bob - pose.bodyY * 0.5);
  ctx.scale(c.dir * pose.scale * (1 + sq), pose.scale * (1 - sq));
  ctx.rotate(pose.bodyRot);

  // Wagging twin tail flippers
  ctx.save();
  ctx.translate(-12.5, -5.5);
  ctx.rotate(pose.tailRot);
  ctx.beginPath();
  ctx.ellipse(-3.5, -1.8, 5.2, 2.5, -0.42, 0, Math.PI * 2);
  paintShape(ctx, "#e4eef9", LINE_COOL, 1.25);
  ctx.beginPath();
  ctx.ellipse(-3.2, 1.4, 4.8, 2.3, 0.28, 0, Math.PI * 2);
  paintShape(ctx, "#fdfeff", LINE_COOL, 1.25);
  ctx.restore();

  // Seamless unified mochi-dumpling harp seal pup silhouette (zero neck seam!)
  const traceSeal = (): void => {
    ctx.beginPath();
    ctx.moveTo(4.0, -23.2);
    // Right forehead -> plump cheek -> chest
    ctx.bezierCurveTo(11.8, -23.2, 15.6, -16.8, 14.6, -9.2);
    // Chest -> flat-soft belly
    ctx.bezierCurveTo(13.8, -2.5, 7.2, -1.2, -1.5, -1.2);
    // Belly -> round tail rump
    ctx.bezierCurveTo(-10.5, -1.2, -14.6, -4.2, -13.6, -9.5);
    // Back slope -> seamless crown
    ctx.bezierCurveTo(-12.6, -14.8, -6.2, -16.2, -3.5, -19.5);
    ctx.bezierCurveTo(-1.8, -22.2, 0.8, -23.2, 4.0, -23.2);
    ctx.closePath();
  };

  traceSeal();
  ctx.fillStyle = "#fdfeff";
  ctx.fill();

  ctx.save();
  traceSeal();
  ctx.clip();
  // Soft cool ice belly bounce shadow
  ctx.fillStyle = "#dfeaf7";
  ctx.beginPath();
  ctx.ellipse(-1, -1.8, 16, 4.6, 0, 0, Math.PI * 2);
  ctx.fill();
  // Soft crown gloss
  ctx.fillStyle = "rgba(255, 255, 255, 0.6)";
  ctx.beginPath();
  ctx.ellipse(2.0, -19.8, 4.2, 1.8, -0.15, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  traceSeal();
  ctx.strokeStyle = LINE_COOL;
  ctx.lineWidth = 1.35;
  ctx.lineJoin = "round";
  ctx.stroke();

  // Clapping stubby front flipper!
  ctx.save();
  ctx.translate(2.6, -5.8);
  const clap =
    c.state === "special" || c.hover || c.sleighOverhead
      ? Math.sin(t * 18) * 0.65
      : pose.pawRot * 0.45;
  ctx.rotate(clap);
  ctx.beginPath();
  ctx.ellipse(0.6, 2.2, 4.8, 2.5, 0.28, 0, Math.PI * 2);
  paintShape(ctx, "#eef5fc", LINE_COOL, 1.25);
  ctx.restore();

  // Extra-large dewy seal pup face right on the plush rounded head!
  ctx.save();
  ctx.translate(4.8, -14.8 - pose.headY * 0.35);
  ctx.rotate(pose.headRot * 0.7);

  drawChibiFace(ctx, {
    cx: 2.2,
    cy: 0.6,
    spread: 3.9,
    mood: pose.mood,
    eyeRx: 2.15,
    eyeRy: 2.35,
    irisGlow: "rgba(170, 215, 255, 0.42)",
    muzzle: pose.openMouth ? "o" : "w",
    noseColor: "#263042",
    noseY: 1.5,
  });

  // Cute tiny whisker dots on muzzle
  ctx.fillStyle = "rgba(70, 86, 118, 0.42)";
  for (const [wx, wy] of [
    [-0.5, 2.6],
    [0.4, 3.3],
    [4.4, 2.6],
    [5.2, 3.3],
  ]) {
    ctx.beginPath();
    ctx.arc(wx, wy, 0.45, 0, Math.PI * 2);
    ctx.fill();
  }

  // Adorable tiny candy-cane striped pom-pom cap perched on top!
  ctx.save();
  ctx.translate(-1.0, -7.8);
  ctx.rotate(-0.18 + pose.earRot * 0.25);
  ctx.beginPath();
  ctx.arc(0, 0, 5.8, Math.PI, 0);
  ctx.closePath();
  paintShape(ctx, "#e53d48", LINE_COOL, 1.25);
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(-4.6, -3.4, 9.2, 1.8);
  ctx.beginPath();
  ctx.roundRect(-6.4, -1.2, 12.8, 2.7, 1.35);
  paintShape(ctx, "#fffdf9", LINE_COOL, 1.2);
  ctx.beginPath();
  ctx.arc(0, -6.8, 2.3, 0, Math.PI * 2);
  paintShape(ctx, "#fffdf9", LINE_COOL, 1.2);
  ctx.restore();

  ctx.restore();
  ctx.restore();
}
