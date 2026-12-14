import type { FxPool } from "../fx.ts";
import { getSprites } from "../sprites.ts";
import type { World } from "../world.ts";

export type CritterKind =
  | "penguin"
  | "bunny"
  | "fox"
  | "bear"
  | "owl"
  | "reindeer"
  | "shiba"
  | "gingerbread"
  | "elf"
  | "cat"
  | "tuxcat"
  | "puppy"
  | "seal"
  | "yeti";

export type CritterState =
  | "idle"
  | "stroll"
  | "special"
  | "roll_ball"
  | "topple_snowman"
  | "emote"
  | "stockpile"
  | "fight"
  | "hit"
  | "build"
  | "greet"
  | "ladder"
  | "dragged"
  | "falling";

export type CritterPropKind = "cocoa" | "cookie" | "sled" | "sparkler";
export type CritterEmoteKind = "stretch" | "peek_sky" | "juggle" | "dance";

export interface LadderClimb {
  startX: number;
  startY: number;
  endX: number;
  endY: number;
  targetPileId: string;
  progress: number;
  duration: number;
}

export interface CritterSpecialData {
  phase: number;
  startX: number;
  startY: number;
  targetX: number;
  targetY: number;
  targetPileId: string | null;
  snowFaceT: number;
  noseGlowT: number;
  burrowed: boolean;
  burrowMoved: boolean;
  puffScale: number;
  spinAngle: number;
}

export interface Critter {
  id: number;
  kind: CritterKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  dir: 1 | -1;
  state: CritterState;
  stateT: number;
  walkPhase: number;
  blinkT: number;
  isBlinking: boolean;
  pileId: string | null;
  squash: number;
  hover: boolean;
  lookX: number;
  lookY: number;
  parachute: boolean;
  spinT: number;
  tapCount: number;
  lastTapT: number;
  reactionIdx: number;
  ladder: LadderClimb | null;
  ladderCooldown: number;
  idleMode: "none" | "nap" | "breath";
  idleTimer: number;
  bubble: { kind: "zzz" | "heart" | "note" | "excl"; age: number; life: number } | null;
  breathT: number;
  strideSnowAcc: number;
  sleighOverhead: boolean;
  special: CritterSpecialData;
  fightTargetId: number | null;
  fightThrowsLeft: number;
  fightWindup: number;
  fightCooldown: number;
  retaliateT: number;
  buildJobIdx: number;
  rollBallId: number | null;
  rollGoalR: number;
  rollBuildAfter: boolean;
  toppleTargetId: number | null;
  emoteKind: CritterEmoteKind;
  emoteCooldown: number;
  activeProp: { kind: CritterPropKind; timer: number } | null;
}

export const ALL_CRITTER_KINDS: readonly CritterKind[] = [
  "penguin",
  "bunny",
  "fox",
  "bear",
  "owl",
  "reindeer",
  "shiba",
  "gingerbread",
  "elf",
  "cat",
  "tuxcat",
  "puppy",
  "seal",
  "yeti",
];

const GRAVITY = 1400;

export function createCritter(
  id: number,
  kind: CritterKind,
  x: number,
  y: number,
  pileId: string | null,
): Critter {
  return {
    id,
    kind,
    x,
    y,
    vx: 0,
    vy: 0,
    dir: Math.random() < 0.5 ? 1 : -1,
    state: "idle",
    stateT: 0.7 + Math.random() * 1.4,
    walkPhase: Math.random() * Math.PI * 2,
    blinkT: 2 + Math.random() * 3,
    isBlinking: false,
    pileId,
    squash: 0,
    hover: false,
    lookX: x,
    lookY: y,
    parachute: false,
    spinT: 0,
    tapCount: 0,
    lastTapT: -10,
    reactionIdx: 0,
    ladder: null,
    ladderCooldown: 4 + Math.random() * 8,
    idleMode: "none",
    idleTimer: 0,
    bubble: null,
    breathT: 0,
    strideSnowAcc: 0,
    sleighOverhead: false,
    special: {
      phase: 0,
      startX: x,
      startY: y,
      targetX: x,
      targetY: y,
      targetPileId: null,
      snowFaceT: 0,
      noseGlowT: 0,
      burrowed: false,
      burrowMoved: false,
      puffScale: 1,
      spinAngle: 0,
    },
    fightTargetId: null,
    fightThrowsLeft: 0,
    fightWindup: 0,
    fightCooldown: 0,
    retaliateT: 0,
    buildJobIdx: -1,
    rollBallId: null,
    rollGoalR: 13,
    rollBuildAfter: false,
    toppleTargetId: null,
    emoteKind: "stretch",
    emoteCooldown: 12 + Math.random() * 16,
    activeProp: null,
  };
}

export function enterIdle(c: Critter, minT = 1.6, maxT = 3.8): void {
  c.state = "idle";
  c.stateT = minT + Math.random() * (maxT - minT);
  c.idleMode = "none";
  c.idleTimer = 0;
  c.vx = 0;
  c.vy = 0;
  c.parachute = false;
  c.ladder = null;
  c.fightTargetId = null;
  c.fightThrowsLeft = 0;
  c.buildJobIdx = -1;
  c.rollBallId = null;
  c.rollBuildAfter = false;
  c.toppleTargetId = null;
  c.special.burrowed = false;
  c.special.spinAngle = 0;
}

export function startLadderClimb(
  c: Critter,
  endX: number,
  endY: number,
  targetPileId: string,
): void {
  c.state = "ladder";
  c.pileId = null;
  c.vx = 0;
  c.vy = 0;
  c.dir = endX >= c.x ? 1 : -1;
  c.ladderCooldown = 16;
  c.ladder = {
    startX: c.x,
    startY: c.y,
    endX,
    endY,
    targetPileId,
    progress: 0,
    duration: 1.1,
  };
}

export function stepCritterPhysics(
  c: Critter,
  dt: number,
  simTime: number,
  world: World,
  fx: FxPool,
  barCritterCount: number,
  onStartSpecial: (c: Critter) => boolean,
): void {
  // Blink timer
  c.blinkT -= dt;
  if (c.blinkT <= 0) {
    if (c.isBlinking) {
      c.isBlinking = false;
      c.blinkT = 2.6 + Math.random() * 2.8;
    } else {
      c.isBlinking = true;
      c.blinkT = 0.13;
    }
  }

  // Squash spring back
  c.squash *= Math.pow(0.0008, dt);
  if (Math.abs(c.squash) < 0.002) c.squash = 0;

  if (c.spinT > 0) c.spinT = Math.max(0, c.spinT - dt);
  if (c.ladderCooldown > 0) c.ladderCooldown = Math.max(0, c.ladderCooldown - dt);
  if (c.breathT > 0) c.breathT = Math.max(0, c.breathT - dt);
  if (c.emoteCooldown > 0) c.emoteCooldown = Math.max(0, c.emoteCooldown - dt);
  if (c.activeProp) {
    c.activeProp.timer -= dt;
    if (c.activeProp.timer <= 0) {
      c.activeProp = null;
    } else if (c.activeProp.kind === "sparkler" && Math.random() < dt * 7) {
      fx.spawnSparkles(c.x + c.dir * 14, c.y - 26, 1);
    } else if (c.activeProp.kind === "cocoa" && Math.random() < dt * 2.2) {
      c.breathT = 0.85;
    }
  }
  if (c.bubble) {
    c.bubble.age += dt;
    if (c.bubble.age >= c.bubble.life) c.bubble = null;
  }
  if (c.special.snowFaceT > 0) c.special.snowFaceT = Math.max(0, c.special.snowFaceT - dt);
  if (c.special.noseGlowT > 0) c.special.noseGlowT = Math.max(0, c.special.noseGlowT - dt);
  if (c.special.puffScale > 1.001) {
    c.special.puffScale += (1 - c.special.puffScale) * Math.min(1, dt * 2.2);
  } else {
    c.special.puffScale = 1;
  }

  if (c.state === "dragged") {
    c.parachute = false;
    c.ladder = null;
    c.walkPhase += dt * 18;
    c.squash = Math.sin(c.walkPhase) * 0.12;
    return;
  }

  if (c.state === "ladder") {
    const lad = c.ladder;
    if (!lad) {
      c.state = "falling";
      return;
    }
    lad.progress += dt / lad.duration;
    const u = Math.min(1, lad.progress);
    const ease = u * u * (3 - 2 * u);
    c.x = lad.startX + (lad.endX - lad.startX) * ease;
    c.y = lad.startY + (lad.endY - lad.startY) * ease - Math.abs(Math.sin(u * Math.PI * 5)) * 2.5;
    c.walkPhase += dt * 16;
    if (u >= 1) {
      const target = world.pileAt(lad.targetPileId);
      if (target && target.containsX(lad.endX) && !target.isOccludedAt(lad.endX)) {
        c.pileId = target.id;
        c.x = lad.endX;
        c.y = target.surfaceY(c.x);
        fx.spawnSparkles(c.x, c.y - 16, 4);
        enterIdle(c, 0.7, 1.8);
      } else {
        c.ladder = null;
        c.state = "falling";
      }
    }
    return;
  }

  if (c.state === "falling") {
    const prevY = c.y;

    // Auto-deploy Christmas parachute on high drop!
    if (!c.parachute && c.vy > 190) {
      const below = world.surfaceBelow(c.x, c.y);
      const dropGap = below ? below.y - c.y : world.screenH - c.y;
      if (dropGap > 140) {
        c.parachute = true;
        fx.spawnSparkles(c.x, c.y - 34, 5);
      }
    }

    if (c.parachute) {
      c.vy += (85 - c.vy) * Math.min(1, dt * 6.5);
      c.vx = Math.sin(simTime * 4.2 + c.id) * 38;
    } else {
      c.vy += GRAVITY * dt;
    }

    c.x += c.vx * dt;
    c.y += c.vy * dt;
    c.walkPhase += dt * 12;

    if (c.x < 18) {
      c.x = 18;
      c.vx = Math.abs(c.vx) * 0.5;
    } else if (c.x > world.screenW - 18) {
      c.x = world.screenW - 18;
      c.vx = -Math.abs(c.vx) * 0.5;
    }

    if (c.vy > 0) {
      const hit = world.surfaceBelow(c.x, prevY - 2);
      if (hit && c.y >= hit.y) {
        const hadChute = c.parachute;
        c.y = hit.y;
        c.pileId = hit.pile.id;
        c.vx = 0;
        c.vy = 0;
        c.parachute = false;
        c.squash = hadChute ? 0.16 : 0.28;
        if (hadChute) {
          fx.spawnSparkles(c.x, c.y - 28, 5);
        }
        hit.pile.dent(c.x, hadChute ? 1.2 : 2.2);
        fx.spawnSnowPuff(c.x, c.y - 2, hadChute ? 6 : 10, 95);
        enterIdle(c, 0.7, 1.5);
        return;
      }
    }

    if (c.y > world.screenH + 40) {
      const ground = world.pileAt("ground");
      c.y = ground ? ground.surfaceY(c.x) : world.screenH;
      c.pileId = "ground";
      c.vx = 0;
      c.vy = 0;
      c.parachute = false;
      c.squash = 0.25;
      fx.spawnSnowPuff(c.x, c.y - 2, 8, 85);
      enterIdle(c, 0.7, 1.5);
    }
    return;
  }

  // Owl flying in special does not require a standing pile
  if (c.state === "special" && c.kind === "owl") {
    return;
  }

  // Verify standing pile still exists and is not occluded
  const pile = c.pileId ? world.pileAt(c.pileId) : undefined;
  if (!pile || !pile.containsX(c.x) || pile.isOccludedAt(c.x)) {
    c.state = "falling";
    c.pileId = null;
    c.special.burrowed = false;
    c.vy = Math.min(c.vy, 0);
    return;
  }

  if (c.state !== "special") {
    c.y = pile.surfaceY(c.x);
  }

  // Active mini-sled prop: zoom happily along the snow pile!
  if (c.activeProp?.kind === "sled" && c.state !== "hit") {
    const sledStep = 96 * dt;
    c.x += c.dir * sledStep;
    c.walkPhase += dt * 14;
    const minX = pile.x + 18;
    const maxX = pile.x + pile.w - 18;
    if (c.x < minX) {
      c.x = minX;
      c.dir = 1;
    } else if (c.x > maxX) {
      c.x = maxX;
      c.dir = -1;
    } else if (pile.isOccludedAt(c.x + c.dir * 8)) {
      c.dir = c.dir === 1 ? -1 : 1;
    }
    c.y = pile.surfaceY(c.x);
    if (Math.random() < dt * 9) {
      pile.dent(c.x, 0.9);
      fx.spawnSnowPuff(c.x - c.dir * 9, c.y - 2, 2, 55);
    }
    return;
  }

  if (c.state === "hit") {
    c.stateT -= dt;
    c.walkPhase += dt * 16;
    if (c.stateT <= 0) {
      fx.spawnSnowPuff(c.x, c.y - 14, 6, 65);
      enterIdle(c, 0.7, 1.5);
    }
    return;
  }

  if (c.state === "greet") {
    c.stateT -= dt;
    c.walkPhase += dt * 6;
    if (c.stateT <= 0) {
      enterIdle(c, 0.7, 1.6);
    }
    return;
  }

  if (
    c.state === "stockpile" ||
    c.state === "fight" ||
    c.state === "build" ||
    c.state === "special" ||
    c.state === "roll_ball" ||
    c.state === "topple_snowman" ||
    c.state === "emote"
  ) {
    return;
  }

  if (c.hover) {
    if (c.idleMode === "nap") {
      c.idleMode = "none";
      c.squash = -0.22;
      c.bubble = { kind: "excl", age: 0, life: 0.85 };
    }
    c.dir = c.lookX >= c.x ? 1 : -1;
    c.walkPhase += dt * 8;
    return;
  }

  c.stateT -= dt;

  if (c.state === "idle") {
    c.walkPhase += dt * 2.5;
    c.idleTimer += dt;
    if (!c.sleighOverhead && c.idleTimer > 1.4 && c.idleMode === "none" && Math.random() < dt * 0.55) {
      if (Math.random() < 0.52) {
        c.idleMode = "nap";
        c.stateT = Math.max(c.stateT, 3.4);
        c.bubble = { kind: "zzz", age: 0, life: 1.3 };
      } else {
        c.idleMode = "breath";
        c.breathT = 0.9;
        c.stateT = Math.max(c.stateT, 1.6);
      }
    }
    if (c.idleMode === "nap" && !c.bubble) {
      c.bubble = { kind: "zzz", age: 0, life: 1.35 };
    }
    if (c.stateT <= 0) {
      c.idleMode = "none";
      const r = Math.random();
      if (c.emoteCooldown <= 0 && r < 0.2) {
        const kinds: readonly CritterEmoteKind[] = ["stretch", "peek_sky", "juggle", "dance"];
        c.state = "emote";
        c.emoteKind = kinds[Math.floor(Math.random() * kinds.length)];
        c.stateT = 2.0 + Math.random() * 0.9;
        c.emoteCooldown = 20 + Math.random() * 16;
        if (c.emoteKind === "dance") {
          c.bubble = { kind: "note", age: 0, life: 1.6 };
        }
        return;
      }
      if (r < 0.34 && onStartSpecial(c)) {
        return;
      }
      c.state = "stroll";
      c.stateT = 2.4 + Math.random() * 3.8;
      if (Math.random() < 0.14) {
        c.bubble = { kind: "note", age: 0, life: 1.1 };
      }
      const speed =
        c.kind === "bunny" || c.kind === "gingerbread"
          ? 38
          : c.kind === "reindeer" || c.kind === "shiba" || c.kind === "puppy"
            ? 40
            : c.kind === "tuxcat"
              ? 37
              : 29 + Math.random() * 10;
      c.vx = c.dir * speed;
    }
    return;
  }

  if (c.state === "stroll") {
    const speed = Math.abs(c.vx) || 32;
    const stepDist = speed * dt;
    c.x += c.dir * stepDist;
    c.walkPhase += dt * (c.kind === "bunny" || c.kind === "gingerbread" ? 11.5 : 8.5);
    c.strideSnowAcc += stepDist;
    if (c.strideSnowAcc >= 16) {
      c.strideSnowAcc = 0;
      if (pile.heightAt(c.x) > 3.5) {
        pile.dent(c.x, 1.1);
        fx.spawnSnowPuff(c.x - c.dir * 5, c.y - 2, 2, 42);
      }
    }

    const margin = 16;
    const minX = pile.x + margin;
    const maxX = pile.x + pile.w - margin;

    // Ground critter near Dock edge -> 80% chance to climb UP onto Dock via bow ladder!
    const bar = world.pileAt("bar");
    if (pile.id === "ground" && bar && bar.y < world.screenH - 20 && c.ladderCooldown <= 0) {
      const nearLeft = Math.abs(c.x - (bar.x - 26)) < 14;
      const nearRight = Math.abs(c.x - (bar.x + bar.w + 26)) < 14;
      if ((nearLeft || nearRight) && Math.random() < 0.8) {
        const endX = nearLeft ? bar.x + 22 : bar.x + bar.w - 22;
        startLadderClimb(c, endX, bar.surfaceY(endX), "bar");
        return;
      }
    }

    if (c.x < minX || c.x > maxX) {
      const hitLeft = c.x < minX;
      c.x = hitLeft ? minX : maxX;

      // Dock edge -> 22% chance to climb down to ground via bow ladder if > 3 critters stay on Dock
      if (
        pile.id === "bar" &&
        barCritterCount > 2 &&
        pile.y < world.screenH - 20 &&
        c.ladderCooldown <= 0 &&
        Math.random() < 0.22
      ) {
        const ground = world.pileAt("ground");
        const endX = hitLeft
          ? Math.max(24, pile.x - 26)
          : Math.min(world.screenW - 24, pile.x + pile.w + 26);
        if (ground && !ground.isOccludedAt(endX)) {
          startLadderClimb(c, endX, ground.surfaceY(endX), "ground");
          return;
        }
      }

      if (!tryJumpToNearbyPile(c, world)) {
        c.dir = hitLeft ? 1 : -1;
        c.vx = c.dir * speed;
      }
    } else if (pile.isOccludedAt(c.x + c.dir * 8)) {
      c.dir = c.dir === 1 ? -1 : 1;
      c.vx = c.dir * speed;
    }

    // Reindeer sneezes when wading through deep snow
    if (c.kind === "reindeer" && pile.heightAt(c.x) > 9 && Math.random() < dt * 0.28) {
      c.special.noseGlowT = 1.4;
      c.squash = 0.22;
      fx.spawnSnowPuff(c.x + c.dir * 12, c.y - 16, 7, 75);
    }

    if (c.stateT <= 0) {
      if (Math.random() < 0.24) {
        c.dir = c.dir === 1 ? -1 : 1;
      }
      enterIdle(c, 0.9, 2.4);
    }
  }
}

function tryJumpToNearbyPile(c: Critter, world: World): boolean {
  if (Math.random() > 0.35) return false;
  for (const other of world.getAllPiles()) {
    if (other.id === c.pileId) continue;
    const targetX = Math.max(other.x + 18, Math.min(other.x + other.w - 18, c.x + c.dir * 75));
    if (!other.containsX(targetX) || other.isOccludedAt(targetX)) continue;
    const dx = targetX - c.x;
    const dy = other.surfaceY(targetX) - c.y;
    if (Math.abs(dx) <= 140 && Math.abs(dy) <= 160 && Math.abs(dx) > 18) {
      const flight = 0.45;
      c.state = "falling";
      c.pileId = null;
      c.vx = dx / flight;
      c.vy = dy / flight - 0.5 * GRAVITY * flight;
      c.dir = dx >= 0 ? 1 : -1;
      c.squash = -0.2;
      return true;
    }
  }
  return false;
}

/** Draw red-and-cream striped Christmas dome parachute above a falling critter. */
export function drawParachute(ctx: CanvasRenderingContext2D, c: Critter, t: number): void {
  if (!c.parachute) return;
  const { parachuteDome } = getSprites();
  const sway = Math.sin(t * 4.2 + c.id) * 0.14;
  ctx.save();
  ctx.translate(c.x, c.y - 26);
  ctx.rotate(sway);

  // Suspension strings
  ctx.strokeStyle = "rgba(120, 88, 68, 0.78)";
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.moveTo(-4, 4);
  ctx.lineTo(-15, -18);
  ctx.moveTo(0, 4);
  ctx.lineTo(0, -19);
  ctx.moveTo(4, 4);
  ctx.lineTo(15, -18);
  ctx.stroke();

  // Pre-baked scalloped storybook parachute canopy
  ctx.drawImage(parachuteDome, -20, -18 - 24, 40, 28);

  ctx.restore();
}

/** Draw Christmas bow magic ladder behind a climbing critter. */
export function drawLadder(ctx: CanvasRenderingContext2D, c: Critter): void {
  const lad = c.ladder;
  if (c.state !== "ladder" || !lad) return;

  const dx = lad.endX - lad.startX;
  const dy = lad.endY - lad.startY;
  const len = Math.hypot(dx, dy);
  if (len < 6) return;
  const nx = (-dy / len) * 6;
  const ny = (dx / len) * 6;

  ctx.save();
  ctx.lineCap = "round";
  // Side rails (warm gold-brown)
  ctx.strokeStyle = "#d99b3c";
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(lad.startX + nx, lad.startY + ny);
  ctx.lineTo(lad.endX + nx, lad.endY + ny);
  ctx.moveTo(lad.startX - nx, lad.startY - ny);
  ctx.lineTo(lad.endX - nx, lad.endY - ny);
  ctx.stroke();

  // Rungs
  const rungs = Math.max(4, Math.floor(len / 13));
  ctx.strokeStyle = "#f2c86b";
  ctx.lineWidth = 2;
  ctx.beginPath();
  for (let i = 1; i < rungs; i++) {
    const u = i / rungs;
    const rx = lad.startX + dx * u;
    const ry = lad.startY + dy * u;
    ctx.moveTo(rx + nx, ry + ny);
    ctx.lineTo(rx - nx, ry - ny);
  }
  ctx.stroke();

  // Cute Christmas red bows at top & bottom ends
  for (const [bx, by] of [
    [lad.startX, lad.startY - 2],
    [lad.endX, lad.endY - 2],
  ]) {
    ctx.fillStyle = "#2b9656";
    ctx.beginPath();
    ctx.ellipse(bx - 5, by + 2, 4, 2, -0.4, 0, Math.PI * 2);
    ctx.ellipse(bx + 5, by + 2, 4, 2, 0.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#e63946";
    ctx.beginPath();
    ctx.ellipse(bx - 4, by, 4, 2.5, 0.2, 0, Math.PI * 2);
    ctx.ellipse(bx + 4, by, 4, 2.5, -0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#ffd95a";
    ctx.beginPath();
    ctx.arc(bx, by, 1.8, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}
