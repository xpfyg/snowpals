import type { FxPool } from "../fx.ts";
import type { SnowballManager } from "../snowball.ts";
import type { CursorPos } from "../types.ts";
import type { World } from "../world.ts";
import {
  ALL_CRITTER_KINDS,
  createCritter,
  drawLadder,
  drawParachute,
  enterIdle,
  stepCritterPhysics,
  type Critter,
  type CritterKind,
  type CritterPropKind,
} from "./base.ts";
import { drawBear, startBearSpecial, stepBearSpecial } from "./bear.ts";
import { drawCritterOverlays } from "./rig.ts";
import { drawBunny, startBunnySpecial, stepBunnySpecial } from "./bunny.ts";
import { drawCat, startCatSpecial, stepCatSpecial } from "./cat.ts";
import { drawElf, startElfSpecial, stepElfSpecial } from "./elf.ts";
import { drawFox, startFoxSpecial, stepFoxSpecial } from "./fox.ts";
import { drawGingerbread, startGingerbreadSpecial, stepGingerbreadSpecial } from "./gingerbread.ts";
import { drawOwl, startOwlSpecial, stepOwlSpecial } from "./owl.ts";
import { drawPenguin, startPenguinSpecial, stepPenguinSpecial } from "./penguin.ts";
import { drawPuppy, startPuppySpecial, stepPuppySpecial } from "./puppy.ts";
import { drawReindeer, startReindeerSpecial, stepReindeerSpecial } from "./reindeer.ts";
import { drawSeal, startSealSpecial, stepSealSpecial } from "./seal.ts";
import { drawShiba, startShibaSpecial, stepShibaSpecial } from "./shiba.ts";
import { drawTuxcat, startTuxcatSpecial, stepTuxcatSpecial } from "./tuxcat.ts";
import { drawYeti, startYetiSpecial, stepYetiSpecial } from "./yeti.ts";

export const INITIAL_CRITTER_COUNT = 3;
export const MAX_CRITTER_COUNT = 6;

export interface SnowProjectile {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  fromId: number;
  targetId: number | null;
  targetCursor: boolean;
  tx: number;
  ty: number;
  willMiss: boolean;
  age: number;
  flightTime: number;
  isCannon: boolean;
  trail: { x: number; y: number }[];
}

export interface AmmoFort {
  ownerId: number;
  x: number;
  pileId: string;
  dir: 1 | -1;
  balls: number; // 1..6 visible snowball pyramid
  wallHp: number; // 0..2 mini curved snow wall
  life: number;
}

export interface ActiveCannon {
  x: number;
  y: number;
  pileId: string | null;
  dir: 1 | -1;
  age: number;
  life: number;
  fired: boolean;
  recoil: number;
}

export interface BuildJob {
  x: number;
  pileId: string;
  builderIds: number[];
  progress: number;
  duration: number;
}

const PROJ_GRAVITY = 680;

export class CritterDirector {
  critters: Critter[] = [];
  projectiles: SnowProjectile[] = [];
  forts: AmmoFort[] = [];
  cannons: ActiveCannon[] = [];
  buildJobs: BuildJob[] = [];
  private nextId = 1;
  private socialTimer = 11.0;
  private spawnedOnFallbackGround = false;

  clear(): void {
    this.critters.length = 0;
    this.projectiles.length = 0;
    this.forts.length = 0;
    this.cannons.length = 0;
    this.buildJobs.length = 0;
    this.spawnedOnFallbackGround = false;
  }

  ensureSpawned(world: World, enabled: boolean, count = INITIAL_CRITTER_COUNT): void {
    if (!enabled) {
      if (this.critters.length > 0) this.clear();
      return;
    }

    const bar = world.pileAt("bar");

    // If we initially had to fall back to ground and bar has now appeared, move initial critters onto Dock!
    if (this.critters.length > 0) {
      if (this.spawnedOnFallbackGround && bar) {
        this.relocateCrittersToBar(bar);
        this.spawnedOnFallbackGround = false;
      }
      return;
    }

    const spawnPile = bar ?? world.pileAt("ground");
    if (!spawnPile) return;
    this.spawnedOnFallbackGround = !bar;

    let chosen: CritterKind[];
    if (this.nextId === 1 && count >= 2) {
      const others = ALL_CRITTER_KINDS.filter((k) => k !== "tuxcat" && k !== "puppy");
      for (let i = others.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [others[i], others[j]] = [others[j], others[i]];
      }
      chosen = ["tuxcat", "puppy", ...others.slice(0, Math.max(0, count - 2))];
      for (let i = chosen.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [chosen[i], chosen[j]] = [chosen[j], chosen[i]];
      }
    } else {
      const pool: CritterKind[] = [...ALL_CRITTER_KINDS];
      for (let i = pool.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [pool[i], pool[j]] = [pool[j], pool[i]];
      }
      chosen = pool.slice(0, Math.min(count, pool.length));
    }
    const margin = Math.min(55, spawnPile.w * 0.12);
    const span = Math.max(40, spawnPile.w - margin * 2);

    for (let i = 0; i < chosen.length; i++) {
      const frac = (i + 0.5) / chosen.length;
      const x = spawnPile.x + margin + frac * span;
      const y = spawnPile.surfaceY(x);
      this.critters.push(createCritter(this.nextId++, chosen[i], x, y, spawnPile.id));
    }
  }

  private relocateCrittersToBar(bar: { id: string; x: number; w: number; surfaceY: (x: number) => number }): void {
    const margin = Math.min(55, bar.w * 0.12);
    const span = Math.max(40, bar.w - margin * 2);
    const n = this.critters.length;
    for (let i = 0; i < n; i++) {
      const c = this.critters[i];
      if (c.state === "dragged") continue;
      const frac = (i + 0.5) / n;
      c.x = bar.x + margin + frac * span;
      c.y = bar.surfaceY(c.x);
      c.pileId = bar.id;
      enterIdle(c, 0.5, 1.5);
    }
  }

  resetToDefault(world: World, fx: FxPool): void {
    const prevKinds = new Set(this.critters.map((c) => c.kind));
    this.clear();
    const bar = world.pileAt("bar");
    const spawnPile = bar ?? world.pileAt("ground");
    if (!spawnPile) return;
    this.spawnedOnFallbackGround = !bar;

    const fresh = ALL_CRITTER_KINDS.filter((k) => !prevKinds.has(k));
    const rest = ALL_CRITTER_KINDS.filter((k) => prevKinds.has(k));
    for (const arr of [fresh, rest]) {
      for (let i = arr.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [arr[i], arr[j]] = [arr[j], arr[i]];
      }
    }
    const chosen = [...fresh, ...rest].slice(0, INITIAL_CRITTER_COUNT);
    const margin = Math.min(64, spawnPile.w * 0.14);
    const span = Math.max(40, spawnPile.w - margin * 2);

    for (let i = 0; i < chosen.length; i++) {
      const frac = (i + 0.5) / chosen.length;
      const x = spawnPile.x + margin + frac * span;
      const y = spawnPile.surfaceY(x);
      this.critters.push(createCritter(this.nextId++, chosen[i], x, y, spawnPile.id));
    }
    for (const c of this.critters) {
      fx.spawnHearts(c.x, c.y - 24, 2);
    }
  }

  /** Spawn a brand-new critter jumping out of an unboxed gift! */
  spawnUnboxedCritter(x: number, y: number, _pileId: string | null, fx: FxPool): Critter | null {
    if (this.critters.length >= MAX_CRITTER_COUNT) return null;
    const present = new Set(this.critters.map((c) => c.kind));
    const missing = ALL_CRITTER_KINDS.filter((k) => !present.has(k));
    const candidates = missing.length > 0 ? missing : ALL_CRITTER_KINDS;
    const kind = candidates[Math.floor(Math.random() * candidates.length)];

    const c = createCritter(this.nextId++, kind, x, y - 6, null);
    c.state = "falling";
    c.vy = -340;
    c.vx = (Math.random() < 0.5 ? -1 : 1) * (40 + Math.random() * 45);
    c.squash = -0.25;
    c.bubble = { kind: "heart", age: 0, life: 1.2 };
    this.critters.push(c);
    fx.spawnHearts(x, y - 24, 3);
    fx.spawnSparkles(x, y - 16, 6);
    return c;
  }

  /** Equip a critter with an interactive prop (hot cocoa, cookie, sled, sparkler)! */
  givePropToCritter(c: Critter, kind: CritterPropKind, duration: number, fx: FxPool): void {
    c.activeProp = { kind, timer: duration };
    c.squash = -0.22;
    c.bubble = { kind: kind === "cookie" || kind === "sled" ? "note" : "heart", age: 0, life: 1.3 };
    fx.spawnHearts(c.x, c.y - 26, 2);
    fx.spawnSparkles(c.x, c.y - 20, 5);
  }

  /** Trigger a festive cheer-jump across all grounded critters! */
  cheerJumpAll(fx: FxPool): void {
    for (const c of this.critters) {
      if (c.state !== "dragged" && c.state !== "ladder" && c.state !== "falling") {
        c.state = "falling";
        c.pileId = null;
        c.vy = -245 - Math.random() * 50;
        c.vx = (Math.random() - 0.5) * 40;
        c.squash = -0.2;
        fx.spawnHearts(c.x, c.y - 26, 2);
      }
    }
  }

  /** Single / triple-click reaction on a critter! */
  handleTap(c: Critter, simTime: number, fx: FxPool): void {
    if (simTime - c.lastTapT < 2.0) {
      c.tapCount += 1;
    } else {
      c.tapCount = 1;
    }
    c.lastTapT = simTime;

    if (c.tapCount >= 3) {
      c.tapCount = 0;
      c.bubble = { kind: "heart", age: 0, life: 1.2 };
      fx.spawnFirework(c.x, c.y - 54, 28);
      this.cheerJumpAll(fx);
      return;
    }

    c.bubble = { kind: "heart", age: 0, life: 0.9 };

    c.reactionIdx = (c.reactionIdx + 1) % 3;
    if (c.reactionIdx === 0) {
      // Happy 360° flip jump + hearts
      c.state = "falling";
      c.pileId = null;
      c.vy = -270;
      c.vx = 0;
      c.spinT = 0.46;
      fx.spawnHearts(c.x, c.y - 26, 3);
    } else if (c.reactionIdx === 1) {
      // Jelly bounce + snow kick
      c.squash = 0.32;
      fx.spawnSnowPuff(c.x, c.y - 8, 10, 105);
      fx.spawnSparkles(c.x, c.y - 22, 5);
    } else {
      // Hop and toss a playful snowball forward!
      c.state = "falling";
      c.pileId = null;
      c.vy = -205;
      c.vx = c.dir * 25;
      this.launchProjectile(c, c.x + c.dir * 165, c.y - 12, null, false, true, false);
      fx.spawnHearts(c.x, c.y - 24, 2);
    }
  }

  /** Spawn a temporary red-gold snowball cannon firing a giant snowball! */
  spawnCannon(x: number, y: number, pileId: string | null, dir: 1 | -1, world: World, fx: FxPool): void {
    const cannon: ActiveCannon = {
      x,
      y,
      pileId,
      dir,
      age: 0,
      life: 2.6,
      fired: false,
      recoil: 0,
    };
    this.cannons.push(cannon);
    fx.spawnSparkles(x, y - 14, 6);
    // Keep world referenced cleanly if needed later
    void world;
  }

  shakePile(pileId: string): void {
    for (const c of this.critters) {
      if (c.pileId === pileId && c.state !== "dragged" && c.state !== "falling" && c.state !== "ladder") {
        c.state = "falling";
        c.pileId = null;
        c.special.burrowed = false;
        c.fightTargetId = null;
        c.buildJobIdx = -1;
        c.rollBallId = null;
        c.rollBuildAfter = false;
        c.toppleTargetId = null;
        c.vx = (Math.random() - 0.5) * 95;
        c.vy = -70 - Math.random() * 60;
      }
    }
    this.forts = this.forts.filter((f) => f.pileId !== pileId);
    this.buildJobs = this.buildJobs.filter((j) => j.pileId !== pileId);
  }

  hitTestCritter(x: number, y: number): Critter | null {
    for (let i = this.critters.length - 1; i >= 0; i--) {
      const c = this.critters[i];
      if (c.special.burrowed) continue;
      const dx = x - c.x;
      const dy = y - (c.y - 16);
      if (dx * dx + dy * dy <= 21 * 21) return c;
    }
    return null;
  }

  updateHover(cursor: CursorPos | null): void {
    for (const c of this.critters) {
      if (!cursor) {
        c.hover = false;
        continue;
      }
      const dx = cursor.x - c.x;
      const dy = cursor.y - (c.y - 16);
      c.hover = dx * dx + dy * dy <= 28 * 28;
      if (c.hover) {
        c.lookX = cursor.x;
        c.lookY = cursor.y;
      }
    }
  }

  /** User-thrown falling snowballs hitting critters trigger hit + retaliation! */
  checkUserBallHits(snowballs: SnowballManager, fx: FxPool): void {
    const hitIds: number[] = [];
    for (const b of snowballs.balls) {
      if (b.state !== "fall") continue;
      for (const c of this.critters) {
        if (c.state === "dragged" || c.state === "hit" || c.special.burrowed) continue;
        const dx = b.x - c.x;
        const dy = b.y - (c.y - 15);
        const rad = b.r + 14;
        if (dx * dx + dy * dy <= rad * rad) {
          c.state = "hit";
          c.stateT = 0.85;
          c.squash = 0.3;
          if (c.kind === "yeti") c.special.puffScale = 1.28;
          c.fightTargetId = null;
          c.retaliateT = 1.0;
          fx.spawnStars(c.x, c.y - 28, 5);
          fx.spawnSnowPuff(b.x, b.y, 10, 90);
          hitIds.push(b.id);
          break;
        }
      }
    }
    for (const id of hitIds) {
      snowballs.removeBall(id);
    }
  }

  /** Pure helper: find two critters eligible to stockpile snowballs & start a snowball fight! */
  findFightPair(world: World): [Critter, Critter] | null {
    const eligible = this.critters.filter(
      (c) => (c.state === "idle" || c.state === "stroll") && c.pileId !== null && c.kind !== "owl",
    );
    for (let i = 0; i < eligible.length; i++) {
      for (let j = i + 1; j < eligible.length; j++) {
        const a = eligible[i];
        const b = eligible[j];
        const samePile = a.pileId === b.pileId;
        const barGroundPair =
          (a.pileId === "bar" && b.pileId === "ground") ||
          (a.pileId === "ground" && b.pileId === "bar");
        if (!samePile && !barGroundPair) continue;
        const dist = Math.abs(a.x - b.x);
        if (dist < 50 || dist > 420) continue;
        if (!world.pileAt(a.pileId!) || !world.pileAt(b.pileId!)) continue;
        return [a, b];
      }
    }
    return null;
  }

  /** Pure helper: find a bear (or critter) + helper eligible to build a snowman. */
  findBuildPair(
    world: World,
    snowballs: SnowballManager,
  ): { lead: Critter; helper: Critter; pileId: string; x: number } | null {
    if (!snowballs.canCritterBuildSnowman() || this.buildJobs.length >= 1) return null;
    const eligible = this.critters.filter(
      (c) => (c.state === "idle" || c.state === "stroll") && c.pileId !== null && c.kind !== "owl",
    );
    eligible.sort((a, b) => (a.kind === "bear" ? -1 : b.kind === "bear" ? 1 : 0));

    for (const lead of eligible) {
      const pile = world.pileAt(lead.pileId!);
      if (!pile || pile.avgHeight(lead.x - 36, lead.x + 36) < 1.2) continue;
      if (snowballs.snowmen.some((sm) => Math.abs(sm.x - lead.x) < 220)) continue;
      const helper = eligible.find(
        (o) => o.id !== lead.id && o.pileId === lead.pileId && Math.abs(o.x - lead.x) < 220,
      );
      if (helper) {
        const midX = Math.max(pile.x + 28, Math.min(pile.x + pile.w - 28, (lead.x + helper.x) * 0.5));
        return { lead, helper, pileId: pile.id, x: midX };
      }
    }
    return null;
  }

  step(
    dt: number,
    simTime: number,
    world: World,
    snowballs: SnowballManager,
    fx: FxPool,
    cursor: CursorPos | null,
    sleighOverhead = false,
  ): void {
    this.updateHover(cursor);
    this.checkUserBallHits(snowballs, fx);

    const barCount = this.critters.filter((c) => c.pileId === "bar").length;

    for (const c of this.critters) {
      c.sleighOverhead = sleighOverhead;
      if (c.retaliateT > 0 && (c.state === "idle" || c.state === "stroll")) {
        c.retaliateT -= dt;
        if (c.retaliateT <= 0 && cursor) {
          c.dir = cursor.x >= c.x ? 1 : -1;
          c.squash = -0.18;
          this.launchProjectile(c, cursor.x, cursor.y, null, true, false, false);
        }
      }

      stepCritterPhysics(c, dt, simTime, world, fx, barCount, (cr) => this.startSpecial(cr, world));

      if (c.state === "special") {
        this.stepSpecial(c, dt, world, snowballs, fx);
      } else if (c.state === "roll_ball") {
        this.stepRollBall(c, dt, world, snowballs, fx);
      } else if (c.state === "topple_snowman") {
        this.stepToppleSnowman(c, dt, world, snowballs, fx);
      } else if (c.state === "emote") {
        this.stepEmote(c, dt, fx);
      } else if (c.state === "stockpile") {
        this.stepStockpile(c, dt, world, fx);
      } else if (c.state === "fight") {
        this.stepFight(c, dt, world);
      }
    }

    this.stepForts(dt, world);
    this.stepCannons(dt, world, fx);
    this.stepBuildJobs(dt, world, snowballs, fx);
    this.stepProjectiles(dt, world, fx);
    this.checkGreetings(fx);
    this.separateIdleCritters(world);

    // Calm autonomous social/activity cadence (every 20-34s, cycling build -> topple / roll -> melt)
    this.socialTimer -= dt;
    if (this.socialTimer <= 0) {
      this.socialTimer = 20 + Math.random() * 14;
      this.runMatchmaking(world, snowballs, fx);
    }
  }

  /** Start a critter autonomously rolling a real snowball (and optionally building a snowman afterward). */
  startAutonomousRoll(
    c: Critter,
    world: World,
    snowballs: SnowballManager,
    buildAfter: boolean,
  ): boolean {
    if (!c.pileId || c.kind === "owl") return false;
    if (buildAfter && !snowballs.canCritterBuildSnowman()) return false;
    if (!buildAfter && !snowballs.canCritterSpawnBall()) return false;
    const pile = world.pileAt(c.pileId);
    if (!pile || pile.w < 130) return false;

    const dir: 1 | -1 = pile.x + pile.w * 0.5 >= c.x ? 1 : -1;
    let ball = snowballs.balls.find(
      (b) =>
        b.state === "rest" &&
        b.stackedOnId === null &&
        b.pileId === pile.id &&
        b.r < 14 &&
        Math.abs(b.x - c.x) <= 28,
    );
    if (!ball) {
      if (snowballs.balls.length >= 6 || (!buildAfter && !snowballs.canCritterSpawnBall())) return false;
      const bx = Math.max(pile.x + 18, Math.min(pile.x + pile.w - 18, c.x + dir * 13));
      ball = snowballs.spawnBall(bx, pile.surfaceY(bx) - 5 + 1.2, 5, pile.id, "rest");
    }

    c.state = "roll_ball";
    c.stateT = 2.6 + Math.random() * 1.4;
    c.dir = dir;
    c.rollBallId = ball.id;
    c.rollGoalR = buildAfter ? 12.5 : 10.5 + Math.random() * 3.5;
    c.rollBuildAfter = buildAfter;
    return true;
  }

  /** Start a critter running over to playfully push down a resting snowman. */
  startToppleSnowman(
    c: Critter,
    smId: number,
    world: World,
    snowballs: SnowballManager,
  ): boolean {
    if (!c.pileId || c.kind === "owl") return false;
    const sm = snowballs.snowmen.find(
      (s) => s.id === smId && s.state === "rest" && s.pileId === c.pileId,
    );
    if (!sm || !world.pileAt(c.pileId)) return false;
    c.state = "topple_snowman";
    c.toppleTargetId = sm.id;
    c.stateT = 5.5;
    c.dir = sm.x >= c.x ? 1 : -1;
    return true;
  }

  private stepToppleSnowman(
    c: Critter,
    dt: number,
    world: World,
    snowballs: SnowballManager,
    fx: FxPool,
  ): void {
    const pile = c.pileId ? world.pileAt(c.pileId) : undefined;
    const sm =
      c.toppleTargetId !== null
        ? snowballs.snowmen.find((s) => s.id === c.toppleTargetId && s.state === "rest")
        : undefined;
    if (!pile || !sm || sm.pileId !== pile.id) {
      enterIdle(c);
      return;
    }

    const dx = sm.x - c.x;
    c.dir = dx >= 0 ? 1 : -1;
    c.stateT -= dt;

    if (Math.abs(dx) > 20 && c.stateT > 0) {
      const nextX = c.x + c.dir * Math.min(Math.abs(dx), 48 * dt);
      if (nextX > pile.x + 12 && nextX < pile.x + pile.w - 12 && !pile.isOccludedAt(nextX)) {
        c.x = nextX;
      }
      c.y = pile.surfaceY(c.x);
      c.walkPhase += dt * 12;
      return;
    }

    const pushDir: 1 | -1 = dx >= 0 ? 1 : -1;
    snowballs.toppleSnowman(sm.id, pushDir);
    c.squash = 0.28;
    c.bubble = { kind: "excl", age: 0, life: 0.95 };
    fx.spawnSnowPuff(sm.x, sm.y - 14, 10, 95);
    enterIdle(c, 2.0, 3.8);
  }

  private stepRollBall(
    c: Critter,
    dt: number,
    world: World,
    snowballs: SnowballManager,
    fx: FxPool,
  ): void {
    const pile = c.pileId ? world.pileAt(c.pileId) : undefined;
    const ball =
      c.rollBallId !== null
        ? snowballs.balls.find(
            (b) => b.id === c.rollBallId && b.state === "rest" && b.stackedOnId === null,
          )
        : undefined;
    if (!pile || !ball || ball.pileId !== pile.id) {
      enterIdle(c);
      return;
    }

    const stepX = c.dir * 26 * dt;
    const nextBallX = ball.x + stepX;
    const minBallX = pile.x + ball.r + 16;
    const maxBallX = pile.x + pile.w - ball.r - 16;
    const hitEdge = nextBallX < minBallX || nextBallX > maxBallX || pile.isOccludedAt(nextBallX);

    if (!hitEdge) {
      const snowArea = pile.sweepTake(ball.x, nextBallX, ball.r);
      const gained = snowArea * 0.85 + Math.abs(stepX) * 1.45;
      ball.r = Math.min(18, Math.sqrt((Math.PI * ball.r * ball.r + gained) / Math.PI));
      ball.x = nextBallX;
      ball.spin += stepX / Math.max(4, ball.r);
      ball.y = pile.surfaceY(ball.x) - ball.r + Math.min(2.8, 0.9 + ball.r * 0.09);
      ball.pushHold = 0.08;
      ball.age = 0;
      ball.melting = false;

      c.x = Math.max(pile.x + 12, Math.min(pile.x + pile.w - 12, ball.x - c.dir * (ball.r + 9)));
      c.y = pile.surfaceY(c.x);
      c.walkPhase += dt * 9.5;
      if (Math.random() < dt * 4.5) {
        fx.spawnSnowPuff(ball.x - c.dir * ball.r * 0.6, ball.y + ball.r * 0.7, 1, 35);
      }
    }

    c.stateT -= dt;
    if (ball.r >= c.rollGoalR || hitEdge || c.stateT <= 0) {
      const wantsSnowman =
        c.rollBuildAfter &&
        snowballs.canCritterBuildSnowman() &&
        this.buildJobs.length < 1 &&
        !snowballs.snowmen.some((sm) => Math.abs(sm.x - ball.x) < 160);

      if (wantsSnowman) {
        const bx = ball.x;
        snowballs.removeBall(ball.id);
        const helper = this.critters.find(
          (o) =>
            o.id !== c.id &&
            o.pileId === pile.id &&
            (o.state === "idle" || o.state === "stroll") &&
            o.kind !== "owl" &&
            Math.abs(o.x - bx) < 180,
        );
        const jobIdx = this.buildJobs.length;
        const builderIds = helper ? [c.id, helper.id] : [c.id];
        this.buildJobs.push({
          x: bx,
          pileId: pile.id,
          builderIds,
          progress: 1.15,
          duration: 3.4,
        });
        c.state = "build";
        c.buildJobIdx = jobIdx;
        c.rollBallId = null;
        c.rollBuildAfter = false;
        c.dir = bx >= c.x ? 1 : -1;
        if (helper) {
          helper.state = "build";
          helper.buildJobIdx = jobIdx;
          helper.dir = bx >= helper.x ? 1 : -1;
        }
      } else {
        ball.vx = c.dir * 26;
        ball.pushHold = 0;
        c.squash = -0.18;
        c.bubble = { kind: "heart", age: 0, life: 1.0 };
        enterIdle(c, 1.8, 3.6);
      }
    }
  }

  private stepEmote(c: Critter, dt: number, fx: FxPool): void {
    const prevT = c.stateT;
    c.stateT -= dt;
    c.walkPhase += dt * 7;
    if (prevT > 1.0 && c.stateT <= 1.0) {
      if (c.emoteKind === "peek_sky") {
        c.squash = -0.18;
        fx.spawnSparkles(c.x + c.dir * 4, c.y - 30, 3);
      } else if (c.emoteKind === "stretch") {
        c.breathT = 0.85;
      }
    }
    if (c.stateT <= 0) {
      enterIdle(c, 1.8, 3.8);
    }
  }

  private startSpecial(c: Critter, world: World): boolean {
    switch (c.kind) {
      case "penguin":
        return startPenguinSpecial(c, world);
      case "bunny":
        return startBunnySpecial(c, world);
      case "fox":
        return startFoxSpecial(c, world);
      case "bear":
        return startBearSpecial(c, world);
      case "owl":
        return startOwlSpecial(c, world);
      case "reindeer":
        return startReindeerSpecial(c, world);
      case "shiba":
        return startShibaSpecial(c, world);
      case "gingerbread":
        return startGingerbreadSpecial(c, world);
      case "elf":
        return startElfSpecial(c, world);
      case "cat":
        return startCatSpecial(c, world);
      case "tuxcat":
        return startTuxcatSpecial(c, world);
      case "puppy":
        return startPuppySpecial(c, world);
      case "seal":
        return startSealSpecial(c, world);
      case "yeti":
        return startYetiSpecial(c, world);
    }
  }

  private stepSpecial(
    c: Critter,
    dt: number,
    world: World,
    snowballs: SnowballManager,
    fx: FxPool,
  ): void {
    switch (c.kind) {
      case "penguin":
        stepPenguinSpecial(c, dt, world, fx);
        break;
      case "bunny":
        stepBunnySpecial(c, dt, world, fx);
        break;
      case "fox":
        stepFoxSpecial(c, dt, world, fx);
        break;
      case "bear":
        stepBearSpecial(c, dt, world, snowballs, fx);
        break;
      case "owl":
        stepOwlSpecial(c, dt, world, fx);
        break;
      case "reindeer":
        stepReindeerSpecial(c, dt, world, fx);
        break;
      case "shiba":
        stepShibaSpecial(c, dt, world, snowballs, fx);
        break;
      case "gingerbread":
        stepGingerbreadSpecial(c, dt, world, fx);
        break;
      case "elf":
        stepElfSpecial(c, dt, world, fx);
        break;
      case "cat":
        stepCatSpecial(c, dt, world, fx);
        break;
      case "tuxcat":
        stepTuxcatSpecial(c, dt, world, fx);
        break;
      case "puppy":
        stepPuppySpecial(c, dt, world, fx);
        break;
      case "seal":
        stepSealSpecial(c, dt, world, fx);
        break;
      case "yeti":
        stepYetiSpecial(c, dt, world, fx);
        break;
    }
  }

  private runMatchmaking(world: World, snowballs: SnowballManager, fx: FxPool): void {
    // 1. Snowman clear/topple phase: when snowmen hit cap (2) or one has stood long enough, topple it!
    const toppleCandidates = snowballs.snowmen.filter(
      (sm) => sm.state === "rest" && (snowballs.snowmanCycleClearing || sm.age >= 22),
    );
    for (const sm of toppleCandidates) {
      const toppler = this.critters.find(
        (c) =>
          (c.state === "idle" || c.state === "stroll") &&
          c.pileId === sm.pileId &&
          c.kind !== "owl",
      );
      if (toppler && this.startToppleSnowman(toppler, sm.id, world, snowballs)) {
        return;
      }
    }

    const rollChoice = Math.random();

    // 2. Build snowman phase (only while below cap and not in clearing phase)
    if (snowballs.canCritterBuildSnowman() && rollChoice < 0.42) {
      if (Math.random() < 0.65) {
        const rollers = this.critters.filter(
          (c) => (c.state === "idle" || c.state === "stroll") && c.pileId !== null && c.kind !== "owl",
        );
        if (rollers.length > 0) {
          const picked = rollers[Math.floor(Math.random() * rollers.length)];
          if (this.startAutonomousRoll(picked, world, snowballs, true)) {
            return;
          }
        }
      }
      const build = this.findBuildPair(world, snowballs);
      if (build) {
        const jobIdx = this.buildJobs.length;
        this.buildJobs.push({
          x: build.x,
          pileId: build.pileId,
          builderIds: [build.lead.id, build.helper.id],
          progress: 0,
          duration: 4.0,
        });
        for (const cr of [build.lead, build.helper]) {
          cr.state = "build";
          cr.buildJobIdx = jobIdx;
          cr.dir = build.x >= cr.x ? 1 : -1;
        }
        return;
      }
    }

    // 3. Autonomous snowball roll phase (only while below snowball cap and not in melt phase)
    if (snowballs.canCritterSpawnBall() && rollChoice < 0.72) {
      const rollers = this.critters.filter(
        (c) => (c.state === "idle" || c.state === "stroll") && c.pileId !== null && c.kind !== "owl",
      );
      if (rollers.length > 0) {
        const picked = rollers[Math.floor(Math.random() * rollers.length)];
        if (this.startAutonomousRoll(picked, world, snowballs, false)) {
          return;
        }
      }
    }

    // 4. Occasional friendly snowball fight (~50% chance when caps are full or idle)
    if (Math.random() > 0.5) return;
    const pair = this.findFightPair(world);
    if (!pair) return;
    const [a, b] = pair;
    const throws = 4 + Math.floor(Math.random() * 3); // 4..6

    this.beginFighterStockpile(a, b, throws, 0.25);
    this.beginFighterStockpile(b, a, throws, 0.85);

    // 20% chance one fighter wheels out a Red-Gold Snowball Cannon!
    if (Math.random() < 0.2 && this.cannons.length < 2) {
      const shooter = Math.random() < 0.5 ? a : b;
      const target = shooter === a ? b : a;
      const dir: 1 | -1 = target.x >= shooter.x ? 1 : -1;
      this.spawnCannon(shooter.x + dir * 24, shooter.y, shooter.pileId, dir, world, fx);
    }

    // 35% chance a 3rd nearby critter joins the team snowball fight!
    if (Math.random() < 0.35) {
      const third = this.critters.find(
        (c) =>
          c.id !== a.id &&
          c.id !== b.id &&
          (c.state === "idle" || c.state === "stroll") &&
          c.pileId !== null &&
          Math.hypot(c.x - a.x, c.y - a.y) < 380,
      );
      if (third) {
        const tgt = Math.random() < 0.5 ? a : b;
        this.beginFighterStockpile(third, tgt, 3 + Math.floor(Math.random() * 3), 1.1);
      }
    }
  }

  private beginFighterStockpile(c: Critter, target: Critter, throws: number, cooldown: number): void {
    c.state = "stockpile";
    c.stateT = 1.05;
    c.fightTargetId = target.id;
    c.fightThrowsLeft = throws;
    c.fightCooldown = cooldown;
    c.fightWindup = 0;
    c.dir = target.x >= c.x ? 1 : -1;
    // Create/refresh their snowball ammo pyramid + mini snow wall!
    this.forts = this.forts.filter((f) => f.ownerId !== c.id);
    if (c.pileId) {
      this.forts.push({
        ownerId: c.id,
        x: c.x + c.dir * 16,
        pileId: c.pileId,
        dir: c.dir,
        balls: 1,
        wallHp: 2,
        life: 16,
      });
    }
  }

  private stepStockpile(c: Critter, dt: number, world: World, fx: FxPool): void {
    const pile = c.pileId ? world.pileAt(c.pileId) : undefined;
    if (!pile) {
      c.state = "falling";
      return;
    }
    c.y = pile.surfaceY(c.x);
    c.stateT -= dt;
    c.walkPhase += dt * 18;
    c.squash = Math.sin(c.walkPhase) * 0.14;

    const fort = this.forts.find((f) => f.ownerId === c.id);
    if (fort) {
      fort.x = Math.max(pile.x + 12, Math.min(pile.x + pile.w - 12, c.x + c.dir * 16));
      const u = Math.max(0, Math.min(1, 1 - c.stateT / 1.05));
      fort.balls = Math.max(1, Math.min(c.fightThrowsLeft, Math.ceil(u * c.fightThrowsLeft)));
    }
    if (Math.random() < dt * 7) {
      fx.spawnSnowPuff(c.x + c.dir * 12, c.y - 4, 2, 45);
    }

    if (c.stateT <= 0) {
      c.state = "fight";
    }
  }

  private stepFight(c: Critter, dt: number, world: World): void {
    const target = this.critters.find((o) => o.id === c.fightTargetId);
    if (!target || target.state === "dragged" || c.fightThrowsLeft <= 0) {
      this.forts = this.forts.filter((f) => f.ownerId !== c.id);
      enterIdle(c, 0.9, 2.0);
      return;
    }
    c.dir = target.x >= c.x ? 1 : -1;

    if (c.fightWindup > 0) {
      c.fightWindup -= dt;
      c.squash = 0.16;
      if (c.fightWindup <= 0) {
        const pile = c.pileId ? world.pileAt(c.pileId) : undefined;
        pile?.take(c.x, 8, 1.0);
        const fort = this.forts.find((f) => f.ownerId === c.id);
        if (fort && fort.balls > 0) fort.balls -= 1;

        const miss = Math.random() < 0.25;
        const tx = target.x + (miss ? (Math.random() < 0.5 ? -26 : 26) : 0);
        const ty = target.y - 16 + (miss ? -12 : 0);
        this.launchProjectile(c, tx, ty, target.id, false, miss, false);
        c.squash = -0.18;
        c.fightThrowsLeft -= 1;
        c.fightCooldown = 1.0 + Math.random() * 0.4;
      }
      return;
    }

    c.fightCooldown -= dt;
    if (c.fightCooldown <= 0) {
      c.fightWindup = 0.35;
    }
  }

  private launchProjectile(
    from: Critter,
    tx: number,
    ty: number,
    targetId: number | null,
    targetCursor: boolean,
    willMiss: boolean,
    isCannon: boolean,
  ): void {
    const sx = from.x + from.dir * 8;
    const sy = from.y - 18;
    const dist = Math.hypot(tx - sx, ty - sy);
    const flightTime = Math.max(0.5, Math.min(0.88, 0.5 + dist / 950));
    const vx = (tx - sx) / flightTime;
    const vy = (ty - sy) / flightTime - 0.5 * PROJ_GRAVITY * flightTime;
    this.projectiles.push({
      x: sx,
      y: sy,
      vx,
      vy,
      r: isCannon ? 9 : 4.5,
      fromId: from.id,
      targetId,
      targetCursor,
      tx,
      ty,
      willMiss,
      age: 0,
      flightTime,
      isCannon,
      trail: [{ x: sx, y: sy }],
    });
  }

  private stepForts(dt: number, world: World): void {
    for (let i = this.forts.length - 1; i >= 0; i--) {
      const f = this.forts[i];
      f.life -= dt;
      if (f.life <= 0 || !world.pileAt(f.pileId) || (f.balls <= 0 && f.wallHp <= 0)) {
        this.forts.splice(i, 1);
      }
    }
  }

  private stepCannons(dt: number, world: World, fx: FxPool): void {
    for (let i = this.cannons.length - 1; i >= 0; i--) {
      const cn = this.cannons[i];
      cn.age += dt;
      if (cn.recoil > 0) cn.recoil = Math.max(0, cn.recoil - dt * 28);
      if (cn.pileId) {
        const p = world.pileAt(cn.pileId);
        if (p) cn.y = p.surfaceY(cn.x);
      }
      if (!cn.fired && cn.age >= 0.45) {
        cn.fired = true;
        cn.recoil = 8;
        const sx = cn.x + cn.dir * 16;
        const sy = cn.y - 14;
        const tx = Math.max(40, Math.min(world.screenW - 40, sx + cn.dir * 240));
        const ty = cn.y - 12;
        const flightTime = 0.72;
        const vx = (tx - sx) / flightTime;
        const vy = (ty - sy) / flightTime - 0.5 * PROJ_GRAVITY * flightTime;
        this.projectiles.push({
          x: sx,
          y: sy,
          vx,
          vy,
          r: 9,
          fromId: -1,
          targetId: null,
          targetCursor: false,
          tx,
          ty,
          willMiss: false,
          age: 0,
          flightTime,
          isCannon: true,
          trail: [{ x: sx, y: sy }],
        });
        fx.spawnSnowPuff(sx + cn.dir * 6, sy, 12, 130);
        fx.spawnStars(sx + cn.dir * 6, sy - 4, 4);
      }
      if (cn.age >= cn.life) {
        fx.spawnSparkles(cn.x, cn.y - 10, 4);
        this.cannons.splice(i, 1);
      }
    }
  }

  private stepProjectiles(dt: number, world: World, fx: FxPool): void {
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.age += dt;
      p.vy += PROJ_GRAVITY * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.trail.push({ x: p.x, y: p.y });
      if (p.trail.length > 5) p.trail.shift();

      if (p.age >= p.flightTime) {
        if (p.isCannon) {
          fx.spawnSnowPuff(p.x, p.y, 18, 160);
          fx.spawnStars(p.x, p.y - 8, 6);
          // Splash-hit nearby critters
          for (const c of this.critters) {
            if (Math.hypot(c.x - p.x, c.y - p.y) < 38 && c.state !== "dragged") {
              c.state = "hit";
              c.stateT = 0.85;
              c.squash = 0.32;
              if (c.kind === "yeti") c.special.puffScale = 1.3;
              fx.spawnStars(c.x, c.y - 28, 4);
            }
          }
        } else if (p.targetCursor || p.willMiss) {
          fx.spawnSnowPuff(p.x, p.y, 8, 85);
        } else if (p.targetId !== null) {
          const target = this.critters.find((c) => c.id === p.targetId);
          // Mini snow wall fort can block incoming shots!
          const fort = target ? this.forts.find((f) => f.ownerId === target.id && f.wallHp > 0) : undefined;
          if (fort && Math.random() < 0.45) {
            fort.wallHp -= 1;
            const pile = world.pileAt(fort.pileId);
            const fy = pile ? pile.surfaceY(fort.x) - 8 : p.y;
            fx.spawnSnowPuff(fort.x, fy, 10, 95);
          } else if (target && target.state !== "dragged" && !target.special.burrowed) {
            target.state = "hit";
            target.stateT = 0.78;
            target.squash = 0.28;
            if (target.kind === "yeti") target.special.puffScale = 1.26;
            fx.spawnStars(target.x, target.y - 28, 4);
            fx.spawnSnowPuff(target.x, target.y - 16, 8, 75);
          } else {
            fx.spawnSnowPuff(p.x, p.y, 6, 70);
          }
        }
        this.projectiles.splice(i, 1);
      }
    }
  }

  private stepBuildJobs(dt: number, world: World, snowballs: SnowballManager, fx: FxPool): void {
    for (let i = this.buildJobs.length - 1; i >= 0; i--) {
      const job = this.buildJobs[i];
      const pile = world.pileAt(job.pileId);
      const builders = job.builderIds
        .map((id) => this.critters.find((c) => c.id === id))
        .filter((c): c is Critter => !!c && c.state === "build");

      if (!pile || builders.length === 0) {
        for (const b of builders) enterIdle(b);
        this.buildJobs.splice(i, 1);
        continue;
      }

      builders.forEach((b, idx) => {
        const desiredX = job.x + (idx === 0 ? -24 : 24);
        const clamped = Math.max(pile.x + 14, Math.min(pile.x + pile.w - 14, desiredX));
        const dx = clamped - b.x;
        if (Math.abs(dx) > 2) {
          b.x += Math.sign(dx) * Math.min(Math.abs(dx), 45 * dt);
          b.walkPhase += dt * 9;
        }
        b.y = pile.surfaceY(b.x);
        b.dir = job.x >= b.x ? 1 : -1;
      });

      job.progress += dt;
      pile.take(job.x, 18, dt * 0.6);

      if (job.progress >= job.duration) {
        snowballs.addBuiltSnowman(job.x, job.pileId, world, [14, 10, 7]);
        fx.spawnHearts(job.x, pile.surfaceY(job.x) - 36, 4);
        fx.spawnSparkles(job.x, pile.surfaceY(job.x) - 24, 6);
        for (const b of builders) {
          b.squash = -0.2;
          enterIdle(b, 1.2, 2.4);
        }
        this.buildJobs.splice(i, 1);
      }
    }
  }

  private checkGreetings(fx: FxPool): void {
    for (let i = 0; i < this.critters.length; i++) {
      const a = this.critters[i];
      if (a.state !== "stroll" || !a.pileId) continue;
      for (let j = i + 1; j < this.critters.length; j++) {
        const b = this.critters[j];
        if (b.state !== "stroll" || b.pileId !== a.pileId) continue;
        const dx = b.x - a.x;
        if (
          Math.abs(dx) < 24 &&
          ((dx > 0 && a.dir === 1 && b.dir === -1) || (dx < 0 && a.dir === -1 && b.dir === 1))
        ) {
          a.state = "greet";
          a.stateT = 1.2;
          b.state = "greet";
          b.stateT = 1.2;
          fx.spawnHearts((a.x + b.x) * 0.5, Math.min(a.y, b.y) - 30, 2);
        }
      }
    }
  }

  /** Gentle personal-space anti-overlap so idle critters never park stacked on top of each other. */
  private separateIdleCritters(world: World): void {
    for (let i = 0; i < this.critters.length; i++) {
      const a = this.critters[i];
      if (a.state !== "idle" || !a.pileId || a.hover || a.idleMode === "nap") continue;
      for (let j = i + 1; j < this.critters.length; j++) {
        const b = this.critters[j];
        if (b.state !== "idle" || b.pileId !== a.pileId || b.hover || b.idleMode === "nap") continue;
        const dx = b.x - a.x;
        if (Math.abs(dx) < 34) {
          const mover = b.id >= a.id ? b : a;
          const other = mover === b ? a : b;
          const pile = world.pileAt(mover.pileId!);
          if (!pile) continue;
          let pushDir: 1 | -1 = mover.x >= other.x ? 1 : -1;
          if (pushDir === 1 && mover.x > pile.x + pile.w - 36) pushDir = -1;
          else if (pushDir === -1 && mover.x < pile.x + 36) pushDir = 1;
          mover.state = "stroll";
          mover.stateT = 0.7 + Math.random() * 0.6;
          mover.dir = pushDir;
          mover.vx = pushDir * 34;
          break;
        }
      }
    }
  }

  drawForts(ctx: CanvasRenderingContext2D, world: World): void {
    for (const f of this.forts) {
      const pile = world.pileAt(f.pileId);
      if (!pile) continue;
      const baseY = pile.surfaceY(f.x);
      ctx.save();
      ctx.translate(f.x, baseY);
      ctx.scale(f.dir, 1);

      // Mini curved snow fort wall in front
      if (f.wallHp > 0) {
        const h = f.wallHp >= 2 ? 11 : 6.5;
        ctx.fillStyle = "rgba(244, 250, 255, 0.95)";
        ctx.strokeStyle = "rgba(170, 204, 236, 0.85)";
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(2, 1);
        ctx.quadraticCurveTo(8, -h, 13, 1);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }

      // Pyramid stack of spare snowballs (up to 6)
      const slots: [number, number][] = [
        [-6, -3],
        [0, -3],
        [6, -3],
        [-3, -8],
        [3, -8],
        [0, -13],
      ];
      const count = Math.min(f.balls, slots.length);
      ctx.fillStyle = "#ffffff";
      ctx.strokeStyle = "rgba(165, 200, 235, 0.85)";
      ctx.lineWidth = 0.8;
      for (let i = 0; i < count; i++) {
        const [bx, by] = slots[i];
        ctx.beginPath();
        ctx.arc(bx - 3, by, 3.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }

      ctx.restore();
    }
  }

  draw(ctx: CanvasRenderingContext2D, world: World, t: number): void {
    // 1. In-progress snowman builds
    for (const job of this.buildJobs) {
      const pile = world.pileAt(job.pileId);
      if (!pile) continue;
      const baseY = pile.surfaceY(job.x);
      const u = Math.min(1, job.progress / job.duration);
      const r0 = Math.min(14, u * 3 * 14);
      const r1 = u > 0.33 ? Math.min(10, (u - 0.33) * 3 * 10) : 0;
      const r2 = u > 0.66 ? Math.min(7, (u - 0.66) * 3 * 7) : 0;
      ctx.fillStyle = "#f5faff";
      ctx.strokeStyle = "rgba(175, 205, 235, 0.75)";
      ctx.lineWidth = 1;
      if (r0 > 1) {
        ctx.beginPath();
        ctx.arc(job.x, baseY - r0 + 2, r0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      if (r1 > 1) {
        ctx.beginPath();
        ctx.arc(job.x, baseY - r0 * 2 - r1 + 5, r1, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      if (r2 > 1) {
        ctx.beginPath();
        ctx.arc(job.x, baseY - r0 * 2 - r1 * 2 - r2 + 7.5, r2, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    }

    // 2. Ladders behind climbing critters
    for (const c of this.critters) {
      drawLadder(ctx, c);
    }

    // 3. Critters + parachutes
    for (const c of this.critters) {
      drawParachute(ctx, c, t);
      ctx.save();
      if (c.spinT > 0) {
        ctx.translate(c.x, c.y - 16);
        ctx.rotate((1 - c.spinT / 0.46) * Math.PI * 2 * c.dir);
        ctx.translate(-c.x, -(c.y - 16));
      }
      switch (c.kind) {
        case "penguin":
          drawPenguin(ctx, c, t);
          break;
        case "bunny":
          drawBunny(ctx, c, t);
          break;
        case "fox":
          drawFox(ctx, c, t);
          break;
        case "bear":
          drawBear(ctx, c, t);
          break;
        case "owl":
          drawOwl(ctx, c, t);
          break;
        case "reindeer":
          drawReindeer(ctx, c, t);
          break;
        case "shiba":
          drawShiba(ctx, c, t);
          break;
        case "gingerbread":
          drawGingerbread(ctx, c, t);
          break;
        case "elf":
          drawElf(ctx, c, t);
          break;
        case "cat":
          drawCat(ctx, c, t);
          break;
        case "tuxcat":
          drawTuxcat(ctx, c, t);
          break;
        case "puppy":
          drawPuppy(ctx, c, t);
          break;
        case "seal":
          drawSeal(ctx, c, t);
          break;
        case "yeti":
          drawYeti(ctx, c, t);
          break;
      }
      ctx.restore();
      drawCritterOverlays(ctx, c, t);
    }

    // 4. Red-gold snowball cannons
    for (const cn of this.cannons) {
      drawCannon(ctx, cn);
    }

    // 5. Flying snowball projectiles with soft white trail
    for (const p of this.projectiles) {
      if (p.trail.length >= 2) {
        ctx.strokeStyle = "rgba(255, 255, 255, 0.45)";
        ctx.lineWidth = Math.max(1.5, p.r * 0.7);
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(p.trail[0].x, p.trail[0].y);
        for (let i = 1; i < p.trail.length; i++) {
          ctx.lineTo(p.trail[i].x, p.trail[i].y);
        }
        ctx.stroke();
      }
      ctx.fillStyle = "#ffffff";
      ctx.strokeStyle = "rgba(165, 200, 238, 0.85)";
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  }
}

function drawCannon(ctx: CanvasRenderingContext2D, cn: ActiveCannon): void {
  const alpha = cn.age > cn.life - 0.35 ? Math.max(0, (cn.life - cn.age) / 0.35) : 1;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(cn.x - cn.dir * cn.recoil, cn.y);
  ctx.scale(cn.dir, 1);

  // Barrel (festive red with gold bands)
  ctx.save();
  ctx.translate(0, -11);
  ctx.rotate(-0.32);
  ctx.fillStyle = "#d92b34";
  ctx.beginPath();
  ctx.roundRect(-10, -6, 24, 11, 4);
  ctx.fill();
  ctx.fillStyle = "#ffd64a";
  ctx.fillRect(-5, -6.5, 3, 12);
  ctx.fillRect(10, -7, 4, 13);
  ctx.restore();

  // Spoked gold-trimmed wheel
  ctx.fillStyle = "#6e4220";
  ctx.strokeStyle = "#ffd64a";
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.arc(-2, -6, 6, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = "#ffd64a";
  ctx.beginPath();
  ctx.arc(-2, -6, 2, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}
