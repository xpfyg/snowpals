import type { FxPool } from "../fx.ts";
import type { World } from "../world.ts";
import { enterIdle, type Critter } from "./base.ts";
import {
  LINE_COOL,
  computeRigPose,
  drawBeanBody,
  drawChibiFace,
  drawGroundShadow,
  drawKnitScarf,
  drawMochiHead,
  paintShape,
} from "./rig.ts";

export function startPenguinSpecial(c: Critter, world: World): boolean {
  const pile = c.pileId ? world.pileAt(c.pileId) : undefined;
  if (!pile || pile.w < 90) return false;
  c.state = "special";
  c.stateT = 1.25;
  c.special.phase = 0;
  const leftRoom = c.x - (pile.x + 18);
  const rightRoom = pile.x + pile.w - 18 - c.x;
  c.dir = rightRoom >= leftRoom ? 1 : -1;
  c.squash = 0.2;
  return true;
}

export function stepPenguinSpecial(c: Critter, dt: number, world: World, fx: FxPool): void {
  const pile = c.pileId ? world.pileAt(c.pileId) : undefined;
  if (!pile) {
    c.state = "falling";
    return;
  }
  c.stateT -= dt;
  c.special.phase += dt;

  if (c.stateT > 0.3) {
    const speed = 95;
    c.x += c.dir * speed * dt;
    const minX = pile.x + 16;
    const maxX = pile.x + pile.w - 16;
    if (c.x < minX || c.x > maxX || pile.isOccludedAt(c.x)) {
      c.x = Math.max(minX, Math.min(maxX, c.x));
      c.stateT = 0.25;
      c.squash = 0.28;
      fx.spawnSnowPuff(c.x, c.y - 4, 6, 70);
    }
    c.y = pile.surfaceY(c.x);
    if (Math.random() < dt * 16) {
      fx.spawnSnowPuff(c.x - c.dir * 10, c.y - 2, 1, 35);
    }
  } else {
    c.y = pile.surfaceY(c.x);
    c.squash = Math.sin(((0.3 - c.stateT) / 0.3) * Math.PI) * -0.18;
  }

  if (c.stateT <= 0) {
    enterIdle(c, 1.0, 2.2);
  }
}

export function drawPenguin(ctx: CanvasRenderingContext2D, c: Critter, t: number): void {
  const pose = computeRigPose(c, t);
  const sliding = c.state === "special" && c.stateT > 0.3;
  const sq = c.squash + pose.breathSquash;

  ctx.save();
  ctx.translate(c.x, c.y);
  drawGroundShadow(ctx, sliding ? 15 : 11.5);

  ctx.translate(0, -pose.bodyY);
  ctx.scale(c.dir * pose.scale * (1 + sq), pose.scale * (1 - sq));
  if (sliding) {
    ctx.translate(0, -8);
    ctx.rotate(0.44 * Math.PI);
  } else {
    ctx.rotate(pose.bodyRot);
  }

  // Plump webbed tangerine feet
  ctx.beginPath();
  ctx.ellipse(-4.2 + pose.footL.x, -2.0 + pose.footL.y, 4.0, 2.2, 0, 0, Math.PI * 2);
  paintShape(ctx, "#f28e2b", LINE_COOL, 1.25);
  ctx.beginPath();
  ctx.ellipse(4.4 + pose.footR.x, -2.0 + pose.footR.y, 4.0, 2.2, 0, 0, Math.PI * 2);
  paintShape(ctx, "#ffa43b", LINE_COOL, 1.25);

  // Back flipper
  ctx.save();
  ctx.translate(-8.2, -12.5);
  ctx.rotate(0.32 - pose.pawRot * 0.45);
  ctx.beginPath();
  ctx.ellipse(0, 2.8, 3.0, 5.6, 0.12, 0, Math.PI * 2);
  paintShape(ctx, "#26375c", LINE_COOL, 1.25);
  ctx.restore();

  // Stubby navy-slate pear-bean body with cream belly
  drawBeanBody(ctx, {
    w: 9.6,
    h: 8.8,
    y: -10.8,
    fill: "#2e416a",
    shade: "#223254",
    bellyColor: "#fffdf8",
    stroke: LINE_COOL,
  });

  // Cozy crimson & gold ribbed muffler
  drawKnitScarf(ctx, {
    y: -17.2,
    w: 8.2,
    color: "#e23b45",
    stripeColor: "#ffd854",
    stroke: LINE_COOL,
    tailSwing: pose.tailRot * 0.35,
  });

  // Articulated front flipper
  ctx.save();
  ctx.translate(6.8, -12.2);
  ctx.rotate(-0.32 + pose.pawRot * 0.72);
  ctx.beginPath();
  ctx.ellipse(2.0, 2.0, 3.0, 5.5, -0.35, 0, Math.PI * 2);
  paintShape(ctx, "#2e416a", LINE_COOL, 1.25);
  ctx.restore();

  // Oversized 3/4 mochi penguin chick head!
  ctx.save();
  ctx.translate(0.4, -24.4 - pose.headY * 0.45);
  ctx.rotate(pose.headRot);

  drawMochiHead(ctx, {
    w: 11.2,
    h: 9.4,
    fill: "#2e416a",
    shade: "#233457",
    stroke: LINE_COOL,
  });

  // Seamless cream heart/figure-8 chick face mask
  ctx.fillStyle = "#fffdf8";
  ctx.beginPath();
  ctx.ellipse(-1.2, 2.0, 5.4, 5.5, 0, 0, Math.PI * 2);
  ctx.ellipse(5.4, 2.0, 5.3, 5.5, 0, 0, Math.PI * 2);
  ctx.ellipse(2.1, 4.2, 6.4, 4.2, 0, 0, Math.PI * 2);
  ctx.fill();

  drawChibiFace(ctx, {
    cx: 2.3,
    cy: 1.4,
    spread: 4.0,
    mood: pose.mood,
    muzzle: "none",
    showBrows: false,
  });

  // Plump candy-corn golden beak nestled right between the eyes
  ctx.beginPath();
  ctx.moveTo(0.4, 1.9);
  ctx.quadraticCurveTo(2.8, 0.3, 5.6, 2.2);
  ctx.quadraticCurveTo(2.8, 4.6, 0.4, 1.9);
  ctx.closePath();
  paintShape(ctx, "#ffa133", LINE_COOL, 1.1);
  ctx.fillStyle = "rgba(255, 255, 255, 0.55)";
  ctx.beginPath();
  ctx.ellipse(2.3, 1.7, 1.0, 0.45, -0.2, 0, Math.PI * 2);
  ctx.fill();

  // Snug ribbed berry-red knit beanie + fluffy cream cuff & tilted pom-pom
  ctx.save();
  ctx.translate(-0.4, -6.2);
  ctx.rotate(-0.08 + pose.earRot * 0.25);
  ctx.beginPath();
  ctx.arc(0, 0, 8.6, Math.PI * 1.04, -0.04);
  ctx.closePath();
  paintShape(ctx, "#e23b45", LINE_COOL, 1.3);
  ctx.beginPath();
  ctx.roundRect(-9.2, -1.5, 18.4, 3.8, 1.9);
  paintShape(ctx, "#fffdf8", LINE_COOL, 1.25);
  ctx.beginPath();
  ctx.arc(0, -9.8, 3.1, 0, Math.PI * 2);
  paintShape(ctx, "#fffdf8", LINE_COOL, 1.25);
  ctx.restore();

  ctx.restore();
  ctx.restore();
}
