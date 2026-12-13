import type { FxPool } from "../fx.ts";
import type { SnowballManager } from "../snowball.ts";
import type { CursorPos } from "../types.ts";
import type { World } from "../world.ts";
import {
  ALL_CRITTER_KINDS,
  createCritter,
  enterIdle,
  stepCritterPhysics,
  type Critter,
  type CritterKind,
} from "./base.ts";
import { drawBear, startBearSpecial, stepBearSpecial } from "./bear.ts";
import { drawBunny, startBunnySpecial, stepBunnySpecial } from "./bunny.ts";
import { drawFox, startFoxSpecial, stepFoxSpecial } from "./fox.ts";
import { drawOwl, startOwlSpecial, stepOwlSpecial } from "./owl.ts";
import { drawPenguin, startPenguinSpecial, stepPenguinSpecial } from "./penguin.ts";
import { drawReindeer, startReindeerSpecial, stepReindeerSpecial } from "./reindeer.ts";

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
  buildJobs: BuildJob[] = [];
  private nextId = 1;
  private socialTimer = 2.0;

  clear(): void {
    this.critters.length = 0;
    this.projectiles.length = 0;
    this.buildJobs.length = 0;
  }

  ensureSpawned(world: World, enabled: boolean, count = 4): void {
    if (!enabled) {
      if (this.critters.length > 0) this.clear();
      return;
    }
    if (this.critters.length > 0) return;

    // Prefer bar (Dock / taskbar), else ground
    const spawnPile = world.pileAt("bar") ?? world.pileAt("ground");
    if (!spawnPile) return;

    // Shuffle 6 kinds and pick `count`
    const pool: CritterKind[] = [...ALL_CRITTER_KINDS];
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    const chosen = pool.slice(0, Math.min(count, pool.length));
    const span = Math.max(40, spawnPile.w - 60);

    for (let i = 0; i < chosen.length; i++) {
      const frac = (i + 0.5) / chosen.length;
      const x = spawnPile.x + 30 + frac * span;
      const y = spawnPile.surfaceY(x);
      this.critters.push(createCritter(this.nextId++, chosen[i], x, y, spawnPile.id));
    }
  }

  shakePile(pileId: string): void {
    for (const c of this.critters) {
      if (c.pileId === pileId && c.state !== "dragged" && c.state !== "falling") {
        c.state = "falling";
        c.pileId = null;
        c.special.burrowed = false;
        c.fightTargetId = null;
        c.buildJobIdx = -1;
        c.vx = (Math.random() - 0.5) * 95;
        c.vy = -70 - Math.random() * 60;
      }
    }
    this.buildJobs = this.buildJobs.filter((j) => j.pileId !== pileId);
  }

  hitTestCritter(x: number, y: number): Critter | null {
    for (let i = this.critters.length - 1; i >= 0; i--) {
      const c = this.critters[i];
      if (c.special.burrowed) continue;
      const dx = x - c.x;
      const dy = y - (c.y - 16);
      if (dx * dx + dy * dy <= 20 * 20) return c;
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
          c.fightTargetId = null;
          c.retaliateT = 1.05;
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

  /** Pure helper: find two critters eligible to start a snowball fight. */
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
        if (dist < 60 || dist > 320) continue;
        const pa = world.pileAt(a.pileId!);
        const pb = world.pileAt(b.pileId!);
        if (!pa || !pb) continue;
        if (pa.heightAt(a.x) > 2 && pb.heightAt(b.x) > 2) {
          return [a, b];
        }
      }
    }
    return null;
  }

  /** Pure helper: find a bear (or critter) + helper eligible to build a snowman. */
  findBuildPair(world: World, snowballs: SnowballManager): { lead: Critter; helper: Critter; pileId: string; x: number } | null {
    if (snowballs.snowmen.length >= 3 || this.buildJobs.length >= 1) return null;
    const eligible = this.critters.filter(
      (c) => (c.state === "idle" || c.state === "stroll") && c.pileId !== null && c.kind !== "owl",
    );
    // Prefer polar bear cub as lead
    eligible.sort((a, b) => (a.kind === "bear" ? -1 : b.kind === "bear" ? 1 : 0));

    for (const lead of eligible) {
      const pile = world.pileAt(lead.pileId!);
      if (!pile || pile.avgHeight(lead.x - 36, lead.x + 36) <= 6) continue;
      if (snowballs.snowmen.some((sm) => Math.abs(sm.x - lead.x) < 220)) continue;
      const helper = eligible.find(
        (o) => o.id !== lead.id && o.pileId === lead.pileId && Math.abs(o.x - lead.x) < 200,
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
    world: World,
    snowballs: SnowballManager,
    fx: FxPool,
    cursor: CursorPos | null,
  ): void {
    this.updateHover(cursor);
    this.checkUserBallHits(snowballs, fx);

    // Step critters
    for (const c of this.critters) {
      // Retaliation countdown after user hits critter
      if (c.retaliateT > 0 && (c.state === "idle" || c.state === "stroll")) {
        c.retaliateT -= dt;
        if (c.retaliateT <= 0 && cursor) {
          c.dir = cursor.x >= c.x ? 1 : -1;
          c.squash = -0.18;
          this.launchProjectile(c, cursor.x, cursor.y, null, true, false);
        }
      }

      stepCritterPhysics(c, dt, world, fx, (cr) => this.startSpecial(cr, world));

      if (c.state === "special") {
        this.stepSpecial(c, dt, world, snowballs, fx);
      } else if (c.state === "fight") {
        this.stepFight(c, dt, world);
      }
    }

    // Step snowman build jobs
    this.stepBuildJobs(dt, world, snowballs, fx);

    // Step projectiles
    this.stepProjectiles(dt, fx);

    // Check greetings between strolling critters
    this.checkGreetings(fx);

    // Periodic social matchmaking (every 2.5s)
    this.socialTimer -= dt;
    if (this.socialTimer <= 0) {
      this.socialTimer = 2.5;
      this.runMatchmaking(world, snowballs);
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
    }
  }

  private runMatchmaking(world: World, snowballs: SnowballManager): void {
    // Try snowman build first (rarer, higher snow requirement)
    if (Math.random() < 0.4) {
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

    // Try snowball fight
    const pair = this.findFightPair(world);
    if (!pair) return;
    const [a, b] = pair;
    const throws = 3 + Math.floor(Math.random() * 4); // 3..6
    a.state = "fight";
    a.fightTargetId = b.id;
    a.fightThrowsLeft = throws;
    a.fightCooldown = 0.2;
    a.fightWindup = 0;
    a.dir = b.x >= a.x ? 1 : -1;

    b.state = "fight";
    b.fightTargetId = a.id;
    b.fightThrowsLeft = throws;
    b.fightCooldown = 0.9; // alternate
    b.fightWindup = 0;
    b.dir = a.x >= b.x ? 1 : -1;

    // 25% chance a 3rd nearby critter (even owl from perch!) joins the fight
    if (Math.random() < 0.25) {
      const third = this.critters.find(
        (c) =>
          c.id !== a.id &&
          c.id !== b.id &&
          (c.state === "idle" || c.state === "stroll") &&
          c.pileId !== null &&
          Math.hypot(c.x - a.x, c.y - a.y) < 340,
      );
      if (third) {
        const tgt = Math.random() < 0.5 ? a : b;
        third.state = "fight";
        third.fightTargetId = tgt.id;
        third.fightThrowsLeft = 2 + Math.floor(Math.random() * 3);
        third.fightCooldown = 1.2;
        third.fightWindup = 0;
        third.dir = tgt.x >= third.x ? 1 : -1;
      }
    }
  }

  private stepFight(c: Critter, dt: number, world: World): void {
    const target = this.critters.find((o) => o.id === c.fightTargetId);
    if (!target || target.state === "dragged" || c.fightThrowsLeft <= 0) {
      enterIdle(c, 1.0, 2.2);
      return;
    }
    c.dir = target.x >= c.x ? 1 : -1;

    if (c.fightWindup > 0) {
      c.fightWindup -= dt;
      c.squash = 0.14;
      if (c.fightWindup <= 0) {
        // Scoop snow from pile and throw!
        const pile = c.pileId ? world.pileAt(c.pileId) : undefined;
        pile?.take(c.x, 8, 1.4);
        const miss = Math.random() < 0.3;
        const tx = target.x + (miss ? (Math.random() < 0.5 ? -28 : 28) : 0);
        const ty = target.y - 16 + (miss ? -14 : 0);
        this.launchProjectile(c, tx, ty, target.id, false, miss);
        c.squash = -0.16;
        c.fightThrowsLeft -= 1;
        c.fightCooldown = 1.25 + Math.random() * 0.4;
      }
      return;
    }

    c.fightCooldown -= dt;
    if (c.fightCooldown <= 0) {
      c.fightWindup = 0.4;
    }
  }

  private launchProjectile(
    from: Critter,
    tx: number,
    ty: number,
    targetId: number | null,
    targetCursor: boolean,
    willMiss: boolean,
  ): void {
    const sx = from.x + from.dir * 8;
    const sy = from.y - 18;
    const dist = Math.hypot(tx - sx, ty - sy);
    const flightTime = Math.max(0.55, Math.min(0.9, 0.55 + dist / 900));
    const vx = (tx - sx) / flightTime;
    const vy = (ty - sy) / flightTime - 0.5 * PROJ_GRAVITY * flightTime;
    this.projectiles.push({
      x: sx,
      y: sy,
      vx,
      vy,
      r: 3.5,
      fromId: from.id,
      targetId,
      targetCursor,
      tx,
      ty,
      willMiss,
      age: 0,
      flightTime,
    });
  }

  private stepProjectiles(dt: number, fx: FxPool): void {
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.age += dt;
      p.vy += PROJ_GRAVITY * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;

      if (p.age >= p.flightTime) {
        if (p.targetCursor || p.willMiss) {
          fx.spawnSnowPuff(p.x, p.y, 8, 85);
        } else if (p.targetId !== null) {
          const target = this.critters.find((c) => c.id === p.targetId);
          if (target && target.state !== "dragged" && !target.special.burrowed) {
            target.state = "hit";
            target.stateT = 0.8;
            target.squash = 0.28;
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

      // Position builders flanking the snowman spot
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
        if (Math.abs(dx) < 24 && ((dx > 0 && a.dir === 1 && b.dir === -1) || (dx < 0 && a.dir === -1 && b.dir === 1))) {
          a.state = "greet";
          a.stateT = 1.2;
          b.state = "greet";
          b.stateT = 1.2;
          fx.spawnHearts((a.x + b.x) * 0.5, Math.min(a.y, b.y) - 30, 2);
        }
      }
    }
  }

  draw(ctx: CanvasRenderingContext2D, world: World, t: number): void {
    // Draw in-progress snowman builds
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

    // Draw critters
    for (const c of this.critters) {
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
      }
    }

    // Draw flying snowball projectiles
    for (const p of this.projectiles) {
      ctx.fillStyle = "#ffffff";
      ctx.strokeStyle = "rgba(170, 205, 238, 0.8)";
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  }
}
