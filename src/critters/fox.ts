import type { FxPool } from "../fx.ts";
import type { World } from "../world.ts";
import { enterIdle, type Critter } from "./base.ts";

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

  // 0..0.45s: pounce arc into snow
  if (c.special.phase < 0.45) {
    const u = c.special.phase / 0.45;
    c.x = c.special.startX + (c.special.targetX - c.special.startX) * u;
    const baseY = pile.surfaceY(c.x);
    c.y = baseY - Math.sin(u * Math.PI) * 32;
  } else if (c.special.phase < 1.45) {
    // Head stuck in snow, wiggling legs & fluffy tail!
    if (c.special.phase - dt < 0.45) {
      fx.spawnSnowPuff(c.x, pile.surfaceY(c.x) - 2, 10, 95);
    }
    c.x = c.special.targetX;
    c.y = pile.surfaceY(c.x);
  } else {
    // Pop out with snow on face for 2s
    if (c.special.phase - dt < 1.45) {
      c.special.snowFaceT = 2.2;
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
  const bob = c.state === "stroll" ? Math.abs(Math.sin(c.walkPhase)) * 2.5 : 0;
  const sx = c.dir * (1 + c.squash);
  const sy = 1 - c.squash;

  ctx.save();
  ctx.translate(c.x, c.y - bob);
  ctx.scale(sx, sy);

  // Head-down stuck in snow pose!
  if (c.state === "special" && c.special.phase >= 0.45 && c.special.phase < 1.45) {
    const wig = Math.sin(t * 22) * 0.16;
    ctx.rotate(wig);
    // Fluffy tail waving in the air
    ctx.fillStyle = "#eb6b2d";
    ctx.beginPath();
    ctx.ellipse(-3, -24, 5.5, 11, -0.25, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.arc(-5, -33, 4.2, 0, Math.PI * 2);
    ctx.fill();
    // Rear body sticking up
    ctx.fillStyle = "#eb6b2d";
    ctx.beginPath();
    ctx.ellipse(0, -10, 8.5, 10, 0, 0, Math.PI * 2);
    ctx.fill();
    // Wiggling back paws
    ctx.fillStyle = "#3a251c";
    ctx.beginPath();
    ctx.ellipse(-6, -15 + Math.sin(t * 26) * 2, 2.5, 4.5, -0.4, 0, Math.PI * 2);
    ctx.ellipse(6, -15 - Math.sin(t * 26) * 2, 2.5, 4.5, 0.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    return;
  }

  if (c.state === "hit") ctx.rotate(-0.2);

  // Big fluffy tail with white tip
  ctx.save();
  ctx.translate(-9, -8);
  ctx.rotate(Math.sin(t * 4 + c.id) * 0.15 - 0.3);
  ctx.fillStyle = "#eb6b2d";
  ctx.beginPath();
  ctx.ellipse(-5, -2, 8.5, 4.8, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#ffffff";
  ctx.beginPath();
  ctx.arc(-11.5, -2, 3.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Legs
  const swing = c.state === "stroll" ? Math.sin(c.walkPhase) * 2.5 : 0;
  ctx.fillStyle = "#3a251c";
  ctx.fillRect(-5.5 + swing, -6, 3, 6);
  ctx.fillRect(2.5 - swing, -6, 3, 6);

  // Body
  ctx.fillStyle = "#eb6b2d";
  ctx.beginPath();
  ctx.ellipse(0, -11, 9.5, 8.2, 0, 0, Math.PI * 2);
  ctx.fill();
  // Cream chest
  ctx.fillStyle = "#fff5e8";
  ctx.beginPath();
  ctx.ellipse(3.5, -10.5, 5, 6, 0, 0, Math.PI * 2);
  ctx.fill();

  // Green cozy winter scarf
  ctx.fillStyle = "#2e9e66";
  ctx.beginPath();
  ctx.roundRect(-7, -17.5, 14, 3.8, 1.8);
  ctx.fill();
  ctx.fillRect(-6, -15, 3.5, 7);

  // Head
  ctx.fillStyle = "#eb6b2d";
  ctx.beginPath();
  ctx.ellipse(2, -22, 8.5, 7, 0, 0, Math.PI * 2);
  ctx.fill();
  // White cheeks
  ctx.fillStyle = "#fff5e8";
  ctx.beginPath();
  ctx.ellipse(5, -20, 5.5, 3.6, 0, 0, Math.PI * 2);
  ctx.fill();

  // Pointy ears
  ctx.fillStyle = "#eb6b2d";
  ctx.beginPath();
  ctx.moveTo(-4, -26);
  ctx.lineTo(-1, -34);
  ctx.lineTo(3, -27);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(3, -27);
  ctx.lineTo(7, -34);
  ctx.lineTo(9, -26);
  ctx.closePath();
  ctx.fill();

  // Eye
  if (c.isBlinking || c.state === "hit") {
    ctx.strokeStyle = "#1c1512";
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(3.5, -22.5);
    ctx.lineTo(6.8, -22.5);
    ctx.stroke();
  } else {
    ctx.fillStyle = "#1c1512";
    ctx.beginPath();
    ctx.arc(5.2, -22.5, 1.7, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.arc(5.8, -23, 0.55, 0, Math.PI * 2);
    ctx.fill();
  }

  // Nose
  ctx.fillStyle = "#221814";
  ctx.beginPath();
  ctx.arc(10.5, -20.5, 1.6, 0, Math.PI * 2);
  ctx.fill();

  // Snow on face after diving!
  if (c.special.snowFaceT > 0) {
    ctx.fillStyle = "rgba(255, 255, 255, 0.92)";
    ctx.beginPath();
    ctx.arc(9.5, -21.5, 3.4, 0, Math.PI * 2);
    ctx.arc(6.5, -24.5, 2.2, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}
