import type { FxPool } from "../fx.ts";
import type { World } from "../world.ts";

export type CritterKind = "penguin" | "bunny" | "fox" | "bear" | "owl" | "reindeer";

export type CritterState =
  | "idle"
  | "stroll"
  | "special"
  | "fight"
  | "hit"
  | "build"
  | "greet"
  | "dragged"
  | "falling";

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
  special: CritterSpecialData;
  fightTargetId: number | null;
  fightThrowsLeft: number;
  fightWindup: number;
  fightCooldown: number;
  retaliateT: number;
  buildJobIdx: number;
}

export const ALL_CRITTER_KINDS: readonly CritterKind[] = [
  "penguin",
  "bunny",
  "fox",
  "bear",
  "owl",
  "reindeer",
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
    stateT: 0.8 + Math.random() * 1.4,
    walkPhase: Math.random() * Math.PI * 2,
    blinkT: 2 + Math.random() * 3,
    isBlinking: false,
    pileId,
    squash: 0,
    hover: false,
    lookX: x,
    lookY: y,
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
    },
    fightTargetId: null,
    fightThrowsLeft: 0,
    fightWindup: 0,
    fightCooldown: 0,
    retaliateT: 0,
    buildJobIdx: -1,
  };
}

export function enterIdle(c: Critter, minT = 1.0, maxT = 2.6): void {
  c.state = "idle";
  c.stateT = minT + Math.random() * (maxT - minT);
  c.vx = 0;
  c.vy = 0;
  c.fightTargetId = null;
  c.fightThrowsLeft = 0;
  c.buildJobIdx = -1;
  c.special.burrowed = false;
}

export function stepCritterPhysics(
  c: Critter,
  dt: number,
  world: World,
  fx: FxPool,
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

  if (c.special.snowFaceT > 0) c.special.snowFaceT = Math.max(0, c.special.snowFaceT - dt);
  if (c.special.noseGlowT > 0) c.special.noseGlowT = Math.max(0, c.special.noseGlowT - dt);

  if (c.state === "dragged") {
    c.walkPhase += dt * 18;
    c.squash = Math.sin(c.walkPhase) * 0.12;
    return;
  }

  if (c.state === "falling") {
    const prevY = c.y;
    c.vy += GRAVITY * dt;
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
        c.y = hit.y;
        c.pileId = hit.pile.id;
        c.vx = 0;
        c.vy = 0;
        c.squash = 0.28;
        fx.spawnSnowPuff(c.x, c.y - 2, 10, 95);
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

  // Keep grounded on pile surface
  if (c.state !== "special") {
    c.y = pile.surfaceY(c.x);
  }

  if (c.state === "hit") {
    c.stateT -= dt;
    c.walkPhase += dt * 16;
    if (c.stateT <= 0) {
      fx.spawnSnowPuff(c.x, c.y - 14, 6, 65);
      enterIdle(c, 0.8, 1.6);
    }
    return;
  }

  if (c.state === "greet") {
    c.stateT -= dt;
    c.walkPhase += dt * 6;
    if (c.stateT <= 0) {
      enterIdle(c, 0.8, 1.8);
    }
    return;
  }

  if (c.state === "fight" || c.state === "build" || c.state === "special") {
    return;
  }

  // Hover reaction: face cursor and pause strolling
  if (c.hover) {
    c.dir = c.lookX >= c.x ? 1 : -1;
    c.walkPhase += dt * 8;
    return;
  }

  c.stateT -= dt;

  if (c.state === "idle") {
    c.walkPhase += dt * 2.5;
    if (c.stateT <= 0) {
      const r = Math.random();
      if (r < 0.26 && onStartSpecial(c)) {
        return;
      }
      // Start strolling
      c.state = "stroll";
      c.stateT = 2.0 + Math.random() * 3.5;
      const speed = c.kind === "bunny" ? 36 : c.kind === "reindeer" ? 38 : 28 + Math.random() * 10;
      c.vx = c.dir * speed;
    }
    return;
  }

  if (c.state === "stroll") {
    const speed = Math.abs(c.vx) || 30;
    c.x += c.dir * speed * dt;
    c.walkPhase += dt * (c.kind === "bunny" ? 11 : 8.5);

    const margin = 14;
    const minX = pile.x + margin;
    const maxX = pile.x + pile.w - margin;

    if (c.x < minX) {
      c.x = minX;
      if (!tryJumpToNearbyPile(c, world)) {
        c.dir = 1;
        c.vx = speed;
      }
    } else if (c.x > maxX) {
      c.x = maxX;
      if (!tryJumpToNearbyPile(c, world)) {
        c.dir = -1;
        c.vx = -speed;
      }
    } else if (pile.isOccludedAt(c.x + c.dir * 8)) {
      c.dir = c.dir === 1 ? -1 : 1;
      c.vx = c.dir * speed;
    }

    // Reindeer sneezes when wading through deep snow
    if (c.kind === "reindeer" && pile.heightAt(c.x) > 10 && Math.random() < dt * 0.28) {
      c.special.noseGlowT = 1.4;
      c.squash = 0.22;
      fx.spawnSnowPuff(c.x + c.dir * 12, c.y - 16, 7, 75);
    }

    if (c.stateT <= 0) {
      if (Math.random() < 0.22) {
        c.dir = c.dir === 1 ? -1 : 1;
      }
      enterIdle(c, 1.0, 2.8);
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
