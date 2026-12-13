import type { FxPool } from "../fx.ts";
import { getSprites } from "../sprites.ts";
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

export function startReindeerSpecial(c: Critter, world: World): boolean {
  const pile = c.pileId ? world.pileAt(c.pileId) : undefined;
  if (!pile) return false;
  c.state = "special";
  c.stateT = 1.15;
  c.special.phase = 0;
  c.special.noseGlowT = 1.5;
  return true;
}

export function stepReindeerSpecial(c: Critter, dt: number, world: World, fx: FxPool): void {
  const pile = c.pileId ? world.pileAt(c.pileId) : undefined;
  if (!pile) {
    c.state = "falling";
    return;
  }
  c.stateT -= dt;
  c.special.phase += dt;

  const speed = 52;
  const nextX = c.x + c.dir * speed * dt;
  if (nextX > pile.x + 16 && nextX < pile.x + pile.w - 16 && !pile.isOccludedAt(nextX)) {
    c.x = nextX;
  } else {
    c.dir = c.dir === 1 ? -1 : 1;
  }
  const hop = Math.abs(Math.sin(c.special.phase * 10)) * 10;
  c.y = pile.surfaceY(c.x) - hop;

  if (c.special.phase >= 0.55 && c.special.phase - dt < 0.55) {
    fx.spawnSparkles(c.x + c.dir * 13, c.y - 22, 5);
    fx.spawnSnowPuff(c.x + c.dir * 13, c.y - 18, 5, 65);
  }

  if (c.stateT <= 0) {
    c.y = pile.surfaceY(c.x);
    enterIdle(c, 1.0, 2.2);
  }
}

export function drawReindeer(ctx: CanvasRenderingContext2D, c: Critter, t: number): void {
  const pose = computeRigPose(c, t);
  const hop = c.state === "stroll" ? Math.abs(Math.sin(c.walkPhase)) * 3.8 : 0;
  const sq = c.squash + pose.breathSquash;

  ctx.save();
  ctx.translate(c.x, c.y);
  drawGroundShadow(ctx, 12.2);
  ctx.translate(0, -hop - pose.bodyY * 0.65);
  ctx.scale(c.dir * pose.scale * (1 + sq), pose.scale * (1 - sq));
  ctx.rotate(pose.bodyRot);

  // Fluffy cream fawn tail
  ctx.beginPath();
  ctx.arc(-9.6, -10.5, 3.6, 0, Math.PI * 2);
  paintShape(ctx, "#fcf1e1", LINE_WARM, 1.25);

  // Stubby dark hooves
  ctx.beginPath();
  ctx.ellipse(-4.6 + pose.footL.x, -2.5 + pose.footL.y, 3.1, 2.8, 0, 0, Math.PI * 2);
  paintShape(ctx, "#45291c", LINE_WARM, 1.2);
  ctx.beginPath();
  ctx.ellipse(4.8 + pose.footR.x, -2.5 + pose.footR.y, 3.1, 2.8, 0, 0, Math.PI * 2);
  paintShape(ctx, "#573424", LINE_WARM, 1.2);

  // Plump milk-chocolate fawn bean body + cream belly & cute fawn back spots
  drawBeanBody(ctx, {
    w: 9.8,
    h: 8.2,
    y: -10.4,
    fill: "#b57445",
    shade: "#995c32",
    bellyColor: "#fcf1e1",
    stroke: LINE_WARM,
  });
  ctx.fillStyle = "rgba(255, 244, 224, 0.85)";
  ctx.beginPath();
  ctx.arc(-4.6, -13.0, 1.4, 0, Math.PI * 2);
  ctx.arc(-1.8, -14.4, 1.1, 0, Math.PI * 2);
  ctx.fill();

  // Articulated front hoof
  ctx.save();
  ctx.translate(6.6, -10.0);
  ctx.rotate(pose.pawRot * 0.55);
  ctx.beginPath();
  ctx.ellipse(2.0, 0.4, 3.2, 2.3, 0.18, 0, Math.PI * 2);
  paintShape(ctx, "#b57445", LINE_WARM, 1.2);
  ctx.restore();

  // Holly-green collar + gleaming golden bell
  ctx.beginPath();
  ctx.moveTo(-7.2, -17.0);
  ctx.quadraticCurveTo(0.5, -14.6, 7.6, -17.0);
  ctx.quadraticCurveTo(8.4, -14.6, 7.0, -13.6);
  ctx.quadraticCurveTo(0.5, -11.4, -6.6, -13.6);
  ctx.closePath();
  paintShape(ctx, "#229152", LINE_WARM, 1.2);
  ctx.beginPath();
  ctx.arc(4.8, -12.8, 2.6, 0, Math.PI * 2);
  paintShape(ctx, "#ffd854", LINE_WARM, 1.15);
  ctx.fillStyle = "#fff8d6";
  ctx.beginPath();
  ctx.arc(4.1, -13.5, 0.85, 0, Math.PI * 2);
  ctx.fill();

  // Oversized 3/4 mochi baby reindeer head!
  ctx.save();
  ctx.translate(1.2, -24.0 - pose.headY * 0.45);
  ctx.rotate(pose.headRot);

  // Plush rounded golden antlers (filled & outlined, never thin sticks!)
  for (const sx of [-1, 1]) {
    ctx.save();
    ctx.translate(sx * 4.4, -7.8);
    ctx.scale(sx, 1);
    ctx.beginPath();
    ctx.moveTo(-1.8, 1.5);
    ctx.quadraticCurveTo(-2.2, -4.5, 0.5, -9.2);
    ctx.arc(2.0, -9.2, 1.6, Math.PI, 0);
    ctx.quadraticCurveTo(3.4, -6.8, 2.8, -5.2);
    ctx.quadraticCurveTo(5.2, -6.8, 6.2, -5.5);
    ctx.arc(5.8, -4.2, 1.4, -Math.PI * 0.4, Math.PI * 0.6);
    ctx.quadraticCurveTo(3.6, -3.5, 2.0, -2.5);
    ctx.quadraticCurveTo(1.8, 0.2, 1.6, 1.5);
    ctx.closePath();
    paintShape(ctx, "#ebc77c", LINE_WARM, 1.2);
    ctx.restore();
  }

  // Floppy fawn ears with cream-pink insides
  for (const [ex, rot] of [
    [-9.2, -0.35 + pose.earRot],
    [8.8, 0.35 - pose.earRot],
  ]) {
    ctx.save();
    ctx.translate(ex, -3.5);
    ctx.rotate(rot);
    ctx.beginPath();
    ctx.ellipse(0, 0, 4.4, 2.6, 0, 0, Math.PI * 2);
    paintShape(ctx, "#b57445", LINE_WARM, 1.25);
    ctx.fillStyle = "#f7d5bc";
    ctx.beginPath();
    ctx.ellipse(0, 0.2, 2.4, 1.3, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  drawMochiHead(ctx, {
    w: 11.4,
    h: 9.2,
    fill: "#b57445",
    shade: "#995c32",
    stroke: LINE_WARM,
  });

  // Heart-shaped cream snout & cheek mask
  ctx.save();
  traceMochiHead(ctx, 11.4, 9.2);
  ctx.clip();
  ctx.fillStyle = "#fcf1e1";
  ctx.beginPath();
  ctx.ellipse(2.6, 4.2, 6.4, 4.6, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  traceMochiHead(ctx, 11.4, 9.2);
  ctx.strokeStyle = LINE_WARM;
  ctx.lineWidth = 1.35;
  ctx.stroke();

  drawChibiFace(ctx, {
    cx: 2.2,
    cy: 0.9,
    spread: 4.0,
    mood: pose.mood,
    muzzle: pose.openMouth ? "o" : "smile",
    noseY: 1.8,
  });

  // Glowing ruby Rudolph nose with soft pre-baked halo + white gloss dot!
  const { redGlow } = getSprites();
  const glowSz = c.special.noseGlowT > 0 ? 18 + Math.sin(t * 22) * 3 : 13 + Math.sin(t * 3.5) * 2;
  ctx.drawImage(redGlow, 3.8 - glowSz * 0.5, 1.7 - glowSz * 0.5, glowSz, glowSz);
  ctx.beginPath();
  ctx.arc(3.8, 1.7, 2.7, 0, Math.PI * 2);
  paintShape(ctx, "#f0323c", LINE_WARM, 1.1);
  ctx.fillStyle = "rgba(255, 232, 232, 0.9)";
  ctx.beginPath();
  ctx.arc(3.0, 1.0, 0.9, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
  ctx.restore();
}
