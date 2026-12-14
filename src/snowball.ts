import type { Pile } from "./pile.ts";
import { getSprites } from "./sprites.ts";
import type { World } from "./world.ts";

export type BallState = "rest" | "fall" | "drag";

export interface Ball {
  id: number;
  x: number;
  y: number;
  r: number;
  vx: number;
  vy: number;
  state: BallState;
  pileId: string | null;
  spin: number;
  dropStartY: number;
  stackedOnId: number | null;
  pushHold: number;
  age: number;
  melting: boolean;
}

export interface Snowman {
  id: number;
  x: number;
  y: number; // bottom contact y
  pileId: string | null;
  radii: [number, number, number]; // [bottom, mid, head] descending
  state: "rest" | "fall" | "topple";
  vx: number;
  vy: number;
  dropStartY: number;
  age: number;
  toppleAngle: number;
  toppleDir: 1 | -1;
}

export interface SnowballCallbacks {
  onShatter?: (x: number, y: number, r: number) => void;
  onSnowmanBuilt?: (x: number, y: number) => void;
  onRollSpray?: (x: number, y: number, vx: number) => void;
}

export const MAX_CRITTER_BALLS = 3;
export const MAX_SNOWMEN = 2;

const GRAVITY = 1400;
const MIN_BALL_R = 4.5;
const MAX_BALL_R = 24;

function snowSink(r: number): number {
  return Math.min(2.8, 0.9 + r * 0.09);
}

export class SnowballManager {
  balls: Ball[] = [];
  snowmen: Snowman[] = [];
  activeBallId: number | null = null;
  ballCycleMelting = false;
  snowmanCycleClearing = false;
  private nextId = 1;
  private spawnCooldown = 0;
  private rollSprayCarry = 0;

  clear(): void {
    this.balls.length = 0;
    this.snowmen.length = 0;
    this.activeBallId = null;
    this.ballCycleMelting = false;
    this.snowmanCycleClearing = false;
    this.rollSprayCarry = 0;
  }

  restingUnstackedBallCount(): number {
    let n = 0;
    for (const b of this.balls) {
      if (b.state === "rest" && b.stackedOnId === null && !this.hasChildStacked(b.id)) {
        n++;
      }
    }
    return n;
  }

  canCritterSpawnBall(): boolean {
    return !this.ballCycleMelting && this.balls.length < MAX_CRITTER_BALLS;
  }

  canCritterBuildSnowman(): boolean {
    return !this.snowmanCycleClearing && this.snowmen.length < MAX_SNOWMEN;
  }

  toppleSnowman(id: number, dir: 1 | -1 = 1): boolean {
    const sm = this.snowmen.find((s) => s.id === id && s.state === "rest");
    if (!sm) return false;
    sm.state = "topple";
    sm.toppleDir = dir;
    sm.toppleAngle = 0;
    return true;
  }

  isActivelyRolling(): boolean {
    return this.activeBallId !== null;
  }

  clearActiveRoll(): void {
    this.activeBallId = null;
  }

  removeBall(id: number): void {
    const idx = this.balls.findIndex((b) => b.id === id);
    if (idx !== -1) this.balls.splice(idx, 1);
    if (this.activeBallId === id) this.activeBallId = null;
  }

  spawnBall(x: number, y: number, r: number, pileId: string | null, state: BallState = "rest"): Ball {
    const b: Ball = {
      id: this.nextId++,
      x,
      y,
      r,
      vx: 0,
      vy: 0,
      state,
      pileId,
      spin: 0,
      dropStartY: y,
      stackedOnId: null,
      pushHold: 0,
      age: 0,
      melting: false,
    };
    this.balls.push(b);
    return b;
  }

  addBuiltSnowman(x: number, pileId: string, world: World, radii: [number, number, number] = [14, 10, 7]): Snowman | null {
    const pile = world.pileAt(pileId);
    if (!pile) return null;
    const sm: Snowman = {
      id: this.nextId++,
      x,
      y: pile.surfaceY(x),
      pileId,
      radii,
      state: "rest",
      vx: 0,
      vy: 0,
      dropStartY: pile.surfaceY(x),
      age: 0,
      toppleAngle: 0,
      toppleDir: 1,
    };
    this.snowmen.push(sm);
    if (this.snowmen.length >= MAX_SNOWMEN) {
      this.snowmanCycleClearing = true;
    }
    if (this.snowmen.length > MAX_SNOWMEN + 1) {
      this.toppleSnowman(this.snowmen[0].id, 1);
    }
    return sm;
  }

  shakePile(pileId: string): void {
    for (const b of this.balls) {
      if (b.state === "rest" && this.rootPileId(b) === pileId) {
        b.state = "fall";
        b.pileId = null;
        b.stackedOnId = null;
        b.dropStartY = b.y;
        b.vx = (Math.random() - 0.5) * 140;
        b.vy = -80 - Math.random() * 90;
      }
    }
    for (const sm of this.snowmen) {
      if (sm.state === "rest" && sm.pileId === pileId) {
        sm.state = "fall";
        sm.pileId = null;
        sm.dropStartY = sm.y;
        sm.vx = (Math.random() - 0.5) * 90;
        sm.vy = -60 - Math.random() * 60;
      }
    }
  }

  private rootPileId(b: Ball): string | null {
    let cur: Ball | undefined = b;
    let guard = 0;
    while (cur && cur.stackedOnId !== null && guard++ < 5) {
      cur = this.balls.find((o) => o.id === cur!.stackedOnId);
    }
    return cur?.pileId ?? null;
  }

  private stackChain(top: Ball): Ball[] {
    const chain: Ball[] = [top];
    let cur: Ball | undefined = top;
    let guard = 0;
    while (cur && cur.stackedOnId !== null && guard++ < 5) {
      const parent = this.balls.find((o) => o.id === cur!.stackedOnId);
      if (!parent) break;
      chain.push(parent);
      cur = parent;
    }
    return chain;
  }

  private hasChildStacked(ballId: number): boolean {
    return this.balls.some((c) => c.state === "rest" && c.stackedOnId === ballId);
  }

  private findRollPile(cx: number, cy: number, world: World): Pile | null {
    // 1. Keep generous hand-wobble comfort band for the currently rolled ball
    if (this.activeBallId !== null) {
      const ab = this.balls.find((b) => b.id === this.activeBallId);
      if (ab && ab.state === "rest" && ab.stackedOnId === null && ab.pileId && !this.hasChildStacked(ab.id)) {
        const p = world.pileAt(ab.pileId);
        if (p && cx >= p.x - ab.r - 28 && cx <= p.x + p.w + ab.r + 28) {
          const h = p.containsX(cx) ? p.heightAt(cx) : 0;
          const topBand = p.y - Math.max(h + 34, ab.r * 2.6 + 22);
          if (cy >= topBand && cy <= p.y + 22) return p;
        }
      }
    }

    // 2. Hovering over an existing unstacked resting ball counts as its pile
    for (const b of this.balls) {
      if (b.state !== "rest" || b.stackedOnId !== null || !b.pileId || this.hasChildStacked(b.id)) continue;
      const p = world.pileAt(b.pileId);
      if (p && Math.abs(cx - b.x) <= b.r + 14 && cy <= p.y + 12 && cy >= p.y - b.r * 2.2 - 14) {
        return p;
      }
    }

    // 3. Front-to-back surfaces: bar -> windows -> ground
    const bar = world.pileAt("bar");
    if (bar) {
      if (bar.containsX(cx) && !bar.isOccludedAt(cx) && cy >= bar.surfaceY(cx) - 18 && cy <= bar.y + 10) {
        return bar;
      }
      if (
        world.barRect &&
        cx >= world.barRect.x &&
        cx <= world.barRect.x + world.barRect.w &&
        cy > world.barRect.y + 10 &&
        cy <= world.barRect.y + world.barRect.h
      ) {
        return null;
      }
    }

    for (const w of world.lastWindows) {
      const p = world.pileAt(`w:${w.id}`);
      if (p && p.containsX(cx) && !p.isOccludedAt(cx) && cy >= p.surfaceY(cx) - 18 && cy <= p.y + 10) {
        return p;
      }
      if (cx >= w.x && cx <= w.x + w.w && cy > w.y + 10 && cy <= w.y + w.h) {
        return null;
      }
    }

    const ground = world.pileAt("ground");
    if (
      ground &&
      ground.containsX(cx) &&
      !ground.isOccludedAt(cx) &&
      cy >= ground.surfaceY(cx) - 20 &&
      cy <= ground.y + 12
    ) {
      return ground;
    }

    return null;
  }

  private rollBallTo(b: Ball, pile: Pile, newX: number, cb?: SnowballCallbacks): number {
    const moved = newX - b.x;
    if (Math.abs(moved) <= 0.01) return 0;

    if (b.r < MAX_BALL_R) {
      const snowArea = pile.sweepTake(b.x, newX, b.r);
      if (snowArea > 0) {
        const area = Math.PI * b.r * b.r + snowArea * 0.85;
        b.r = Math.min(MAX_BALL_R, Math.sqrt(area / Math.PI));
      }
    }

    b.x = newX;
    b.spin += moved / Math.max(3.5, b.r);
    if (pile.containsX(b.x) && !pile.isOccludedAt(b.x)) {
      b.y = pile.surfaceY(b.x) - b.r + snowSink(b.r);
    }

    this.rollSprayCarry += Math.abs(moved);
    if (this.rollSprayCarry >= 18) {
      this.rollSprayCarry = 0;
      const dir = moved > 0 ? 1 : -1;
      cb?.onRollSpray?.(
        b.x - dir * b.r * 0.65,
        b.y + b.r * 0.72,
        -dir * (35 + Math.min(90, Math.abs(b.vx) * 0.25)),
      );
    }
    return moved;
  }

  private pushAheadBalls(
    pusher: Ball,
    oldX: number,
    dir: 1 | -1,
    pile: Pile,
    world: World,
    cb?: SnowballCallbacks,
  ): void {
    const ahead: Ball[] = [];
    for (const o of this.balls) {
      if (
        o.id !== pusher.id &&
        o.state === "rest" &&
        o.stackedOnId === null &&
        o.pileId === pile.id &&
        (o.x - oldX) * dir > 0
      ) {
        ahead.push(o);
      }
    }
    ahead.sort((a, c) => Math.abs(a.x - oldX) - Math.abs(c.x - oldX));

    const clamped = pile.kind === "ground" || pile.w >= world.screenW - 8;
    let curPusher = pusher;
    for (const o of ahead) {
      const need = curPusher.x + dir * (curPusher.r + o.r);
      if ((need - o.x) * dir <= 0) break;
      if (this.hasChildStacked(o.id)) {
        // Don't push a partial snowman base; stop gently against it
        curPusher.vx = 0;
        break;
      }
      if (clamped) {
        const lo = pile.x + o.r;
        const hi = pile.x + pile.w - o.r;
        const nextX = lo < hi ? Math.max(lo, Math.min(hi, need)) : o.x;
        this.rollBallTo(o, pile, nextX, cb);
        o.vx = curPusher.vx * 0.75;
        o.pushHold = 0.03;
      } else if (!pile.containsX(need) || pile.isOccludedAt(need)) {
        o.x = need;
        o.state = "fall";
        o.pileId = null;
        o.dropStartY = o.y;
        o.vx = dir * Math.max(110, Math.abs(curPusher.vx) * 0.75);
        o.vy = -35;
      } else {
        this.rollBallTo(o, pile, need, cb);
        o.vx = curPusher.vx * 0.75;
        o.pushHold = 0.03;
      }
      curPusher = o;
    }
  }

  /** Called when user moves mouse horizontally over snow without dragging. */
  handleCursorSweep(
    cx: number,
    cy: number,
    cvx: number,
    cdx: number,
    world: World,
    cb?: SnowballCallbacks,
  ): void {
    const pile = this.findRollPile(cx, cy, world);
    if (!pile) {
      this.activeBallId = null;
      return;
    }
    if (Math.abs(cdx) <= 0.25) return;

    let b: Ball | null = null;

    // 1. Keep rolling the active ball if cursor stays within reach
    if (this.activeBallId !== null) {
      const ab = this.balls.find((x) => x.id === this.activeBallId);
      if (
        ab &&
        ab.state === "rest" &&
        ab.stackedOnId === null &&
        ab.pileId === pile.id &&
        !this.hasChildStacked(ab.id) &&
        Math.abs(ab.x - (cx - cdx)) <= ab.r + 64
      ) {
        b = ab;
      }
    }

    // 2. Otherwise pick up a resting ball under cursor, or start a fresh one
    if (!b) {
      const resting = this.balls.find(
        (x) => x.state === "rest" && x.pileId === pile.id && Math.abs(x.x - cx) <= x.r + 14,
      );
      if (resting) {
        if (resting.stackedOnId !== null || this.hasChildStacked(resting.id)) {
          this.activeBallId = null;
          return;
        }
        b = resting;
      } else if (
        this.spawnCooldown <= 0 &&
        this.balls.length < 18 &&
        Math.abs(cdx) >= 1.1 &&
        pile.containsX(cx) &&
        !pile.isOccludedAt(cx) &&
        pile.heightAt(cx) > 1.6
      ) {
        const r0 = MIN_BALL_R;
        pile.take(cx, 6, 1.4);
        b = this.spawnBall(cx, pile.surfaceY(cx) - r0 + snowSink(r0), r0, pile.id, "rest");
        this.spawnCooldown = 0.18;
      }
    }

    if (!b) return;
    this.activeBallId = b.id;
    b.age = 0;
    b.melting = false;

    // Mass-scaled follow: light tiny balls respond crisply; giant snowballs feel weighty & plush
    const follow = Math.max(0.64, Math.min(0.92, 0.92 - (b.r - MIN_BALL_R) * 0.013));
    const rawDelta = (cx - b.x) * follow;
    const maxStep = Math.max(26, Math.abs(cdx) * 1.25);
    const stepDelta = Math.max(-maxStep, Math.min(maxStep, rawDelta));
    let newX = b.x + stepDelta;

    const clamped = pile.kind === "ground" || pile.w >= world.screenW - 8;
    if (clamped) {
      const lo = pile.x + b.r;
      const hi = pile.x + pile.w - b.r;
      if (lo < hi) newX = Math.max(lo, Math.min(hi, newX));
    } else if (!pile.containsX(newX) || pile.isOccludedAt(newX)) {
      const dir: 1 | -1 = stepDelta >= 0 ? 1 : -1;
      b.x = newX;
      b.state = "fall";
      b.pileId = null;
      b.dropStartY = b.y;
      b.vx = Math.max(-340, Math.min(340, Math.abs(cvx) > 40 ? cvx * 0.45 : dir * 110));
      b.vy = -25;
      this.activeBallId = null;
      return;
    }

    const oldX = b.x;
    const moved = this.rollBallTo(b, pile, newX, cb);
    const targetVx = Math.max(-420, Math.min(420, cvx * 0.5));
    b.vx = b.vx * 0.35 + targetVx * 0.65;
    b.pushHold = 0.045;
    if (Math.abs(moved) > 0.05) {
      this.pushAheadBalls(b, oldX, moved > 0 ? 1 : -1, pile, world, cb);
    }
  }

  hitTestBall(x: number, y: number): Ball | null {
    for (let i = this.balls.length - 1; i >= 0; i--) {
      const b = this.balls[i];
      const dx = x - b.x;
      const dy = y - b.y;
      const hitR = Math.max(14, b.r + 4);
      if (dx * dx + dy * dy <= hitR * hitR) return b;
    }
    return null;
  }

  step(dt: number, world: World, cb: SnowballCallbacks = {}): void {
    if (this.spawnCooldown > 0) this.spawnCooldown = Math.max(0, this.spawnCooldown - dt);

    if (this.restingUnstackedBallCount() >= MAX_CRITTER_BALLS) {
      this.ballCycleMelting = true;
    }

    const toRemove = new Set<number>();

    for (const b of this.balls) {
      if (toRemove.has(b.id)) continue;

      if (b.state === "drag") {
        b.stackedOnId = null;
        b.pileId = null;
        b.age = 0;
        b.melting = false;
        continue;
      }

      if (b.state === "rest") {
        if (b.stackedOnId !== null) {
          const parent = this.balls.find((o) => o.id === b.stackedOnId && o.state === "rest");
          if (!parent) {
            b.stackedOnId = null;
            b.state = "fall";
            b.dropStartY = b.y;
          } else {
            b.x = parent.x;
            b.y = parent.y - parent.r - b.r + 2;
          }
          continue;
        }

        const pile = b.pileId ? world.pileAt(b.pileId) : undefined;
        if (!pile || !pile.containsX(b.x) || pile.isOccludedAt(b.x)) {
          b.state = "fall";
          b.pileId = null;
          b.dropStartY = b.y;
          continue;
        }

        b.pushHold = Math.max(0, b.pushHold - dt);
        if (b.pushHold <= 0 && Math.abs(b.vx) > 3) {
          const oldX = b.x;
          let nextX = b.x + b.vx * dt;
          const clamped = pile.kind === "ground" || pile.w >= world.screenW - 8;
          if (clamped) {
            const lo = pile.x + b.r;
            const hi = pile.x + pile.w - b.r;
            if (lo < hi && (nextX < lo || nextX > hi)) {
              nextX = Math.max(lo, Math.min(hi, nextX));
              b.vx = -b.vx * 0.25;
            }
          }
          if (!clamped && (!pile.containsX(nextX) || pile.isOccludedAt(nextX))) {
            b.x = nextX;
            b.state = "fall";
            b.pileId = null;
            b.dropStartY = b.y;
            b.vy = -20;
            if (this.activeBallId === b.id) this.activeBallId = null;
            continue;
          }
          const dir: 1 | -1 = b.vx > 0 ? 1 : -1;
          this.rollBallTo(b, pile, nextX, cb);
          this.pushAheadBalls(b, oldX, dir, pile, world, cb);
          b.vx *= Math.pow(0.24, dt);
          const decel = (115 + b.r * 3.5) * dt;
          if (Math.abs(b.vx) <= decel) b.vx = 0;
          else b.vx -= Math.sign(b.vx) * decel;
        } else if (b.pushHold <= 0) {
          b.vx = 0;
        }

        if (!pile.containsX(b.x) || pile.isOccludedAt(b.x)) {
          b.state = "fall";
          b.pileId = null;
          b.dropStartY = b.y;
          if (this.activeBallId === b.id) this.activeBallId = null;
        } else {
          // Resting unstacked snowball aging & melting cycle
          if (this.hasChildStacked(b.id) || this.activeBallId === b.id || b.pushHold > 0 || Math.abs(b.vx) > 3) {
            b.age = 0;
            b.melting = false;
          } else {
            b.age += dt;
            const meltDelay = this.ballCycleMelting ? 14 : 32;
            if (b.age >= meltDelay) b.melting = true;
          }
          if (b.melting) {
            b.r -= dt * 2.4;
            pile.add(b.x, dt * 0.32);
            if (b.r <= 2.4) {
              toRemove.add(b.id);
              continue;
            }
          }
          b.y = pile.surfaceY(b.x) - b.r + snowSink(b.r);
        }
        continue;
      }

      // Falling ball
      const prevY = b.y;
      b.vy += GRAVITY * dt;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.spin += (b.vx * dt) / Math.max(4, b.r);

      // Bounce gently off screen left/right
      if (b.x - b.r < 0) {
        b.x = b.r;
        b.vx = Math.abs(b.vx) * 0.5;
      } else if (b.x + b.r > world.screenW) {
        b.x = world.screenW - b.r;
        b.vx = -Math.abs(b.vx) * 0.5;
      }

      // 1. Check stacking on another resting ball
      let stacked = false;
      if (b.vy > 0) {
        for (const other of this.balls) {
          if (other.id === b.id || toRemove.has(other.id) || other.state !== "rest") continue;
          // Ensure nothing is already stacked on `other`
          if (this.balls.some((c) => c.stackedOnId === other.id && !toRemove.has(c.id))) continue;
          const dx = Math.abs(b.x - other.x);
          const targetY = other.y - other.r - b.r + 2;
          if (dx < Math.max(other.r, b.r) && prevY <= targetY + 14 && b.y >= targetY) {
            b.x = other.x;
            b.y = targetY;
            b.vx = 0;
            b.vy = 0;
            b.state = "rest";
            b.stackedOnId = other.id;
            b.pileId = other.pileId;
            stacked = true;

            const chain = this.stackChain(b);
            if (chain.length >= 3) {
              const bottom = chain[chain.length - 1];
              const pile = bottom.pileId ? world.pileAt(bottom.pileId) : undefined;
              const radii = chain
                .slice(0, 3)
                .map((c) => c.r)
                .sort((a, z) => z - a) as [number, number, number];
              const baseY = pile ? pile.surfaceY(bottom.x) : bottom.y + bottom.r;
              this.snowmen.push({
                id: this.nextId++,
                x: bottom.x,
                y: baseY,
                pileId: bottom.pileId,
                radii: [
                  Math.max(11, radii[0]),
                  Math.max(8, Math.min(radii[1], radii[0] * 0.85)),
                  Math.max(6, Math.min(radii[2], radii[1] * 0.85)),
                ],
                state: "rest",
                vx: 0,
                vy: 0,
                dropStartY: baseY,
                age: 0,
                toppleAngle: 0,
                toppleDir: 1,
              });
              if (this.snowmen.length >= MAX_SNOWMEN) {
                this.snowmanCycleClearing = true;
              }
              for (const c of chain) toRemove.add(c.id);
              cb.onSnowmanBuilt?.(bottom.x, baseY - radii[0] * 2);
            }
            break;
          }
        }
      }
      if (stacked) continue;

      // 2. Check landing on a pile surface
      if (b.vy > 0) {
        const hit = world.surfaceBelow(b.x, prevY + b.r - 2);
        if (hit && b.y + b.r >= hit.y) {
          const fallDist = b.y - b.dropStartY;
          const hard = b.vy > 900 || (hit.pile.kind === "ground" && fallDist > 300);
          if (hard) {
            if (b.r >= 8) {
              hit.pile.add(b.x, Math.min(6, b.r * 0.35));
            }
            cb.onShatter?.(b.x, hit.y - 4, b.r);
            toRemove.add(b.id);
          } else {
            b.y = hit.y - b.r + 1.5;
            b.vy = 0;
            b.vx *= 0.4;
            b.state = "rest";
            b.pileId = hit.pile.id;
          }
          continue;
        }
      }

      if (b.y > world.screenH + 80) {
        toRemove.add(b.id);
      }
    }

    if (toRemove.size > 0) {
      this.balls = this.balls.filter((b) => !toRemove.has(b.id));
    }
    if (this.ballCycleMelting && this.restingUnstackedBallCount() === 0) {
      this.ballCycleMelting = false;
    }

    if (this.snowmen.length >= MAX_SNOWMEN) {
      this.snowmanCycleClearing = true;
    }

    // Step snowmen
    for (let i = this.snowmen.length - 1; i >= 0; i--) {
      const sm = this.snowmen[i];
      if (sm.state === "topple") {
        sm.toppleAngle += sm.toppleDir * dt * 3.4;
        if (Math.abs(sm.toppleAngle) >= 1.32) {
          const pile = sm.pileId ? world.pileAt(sm.pileId) : undefined;
          pile?.add(sm.x + sm.toppleDir * 10, 5.5);
          cb.onShatter?.(sm.x + sm.toppleDir * 14, sm.y - 10, sm.radii[0]);
          this.snowmen.splice(i, 1);
        }
        continue;
      }
      if (sm.state === "rest") {
        const pile = sm.pileId ? world.pileAt(sm.pileId) : undefined;
        if (!pile || !pile.containsX(sm.x) || pile.isOccludedAt(sm.x)) {
          sm.state = "fall";
          sm.pileId = null;
          sm.dropStartY = sm.y;
        } else {
          sm.y = pile.surfaceY(sm.x);
          sm.age += dt;
          // Fallback auto-topple if a snowman sits on an unvisited window ledge too long
          if (this.snowmanCycleClearing && sm.age > 48) {
            this.toppleSnowman(sm.id, sm.id % 2 === 0 ? 1 : -1);
          }
        }
      } else {
        const prevY = sm.y;
        sm.vy += GRAVITY * dt;
        sm.x += sm.vx * dt;
        sm.y += sm.vy * dt;
        if (sm.vy > 0) {
          const hit = world.surfaceBelow(sm.x, prevY - 2);
          if (hit && sm.y >= hit.y) {
            const fallDist = sm.y - sm.dropStartY;
            if (sm.vy > 650 || fallDist > 240) {
              hit.pile.add(sm.x, 7);
              cb.onShatter?.(sm.x, hit.y - 12, sm.radii[0]);
              this.snowmen.splice(i, 1);
            } else {
              sm.y = hit.y;
              sm.vy = 0;
              sm.vx = 0;
              sm.state = "rest";
              sm.pileId = hit.pile.id;
            }
            continue;
          }
        }
        if (sm.y > world.screenH + 100) {
          this.snowmen.splice(i, 1);
        }
      }
    }
    if (this.snowmanCycleClearing && this.snowmen.length === 0) {
      this.snowmanCycleClearing = false;
    }
  }

  draw(ctx: CanvasRenderingContext2D): void {
    for (const sm of this.snowmen) {
      drawSnowman(ctx, sm);
    }
    for (const b of this.balls) {
      drawSnowball(ctx, b);
    }
  }
}

export function drawSnowball(ctx: CanvasRenderingContext2D, b: Ball): void {
  const { snowballBody, snowballSpecks, contactShadow } = getSprites();
  const d = b.r * 2;
  ctx.save();
  if (b.melting) {
    ctx.globalAlpha *= Math.min(1, Math.max(0.45, (b.r - 2.0) / 4.5));
  }
  ctx.translate(b.x, b.y);

  // Soft feathered contact shadow when resting on snow
  if (b.state === "rest") {
    const shH = Math.max(4.5, b.r * 0.34);
    ctx.drawImage(contactShadow, -b.r * 0.98, b.r - shH * 0.72, b.r * 1.96, shH);
  }

  // Top-left lit 3D snow sphere (does not rotate so lighting stays consistent)
  ctx.drawImage(snowballBody, -b.r, -b.r, d, d);

  // Rotating packed-snow texture clumps so rolling is unmistakably visible
  ctx.save();
  ctx.rotate(b.spin);
  ctx.drawImage(snowballSpecks, -b.r, -b.r, d, d);
  ctx.restore();

  // Soft picture-book twilight contour matching snowmen & critters
  ctx.strokeStyle = "rgba(45, 55, 84, 0.38)";
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.arc(0, 0, Math.max(1, b.r - 0.35), 0, Math.PI * 2);
  ctx.stroke();

  ctx.restore();
}

export function drawSnowman(ctx: CanvasRenderingContext2D, sm: Snowman): void {
  const { snowballBody, contactShadow, blushGlow } = getSprites();
  const [r0, r1, r2] = sm.radii;
  const y0 = sm.y - r0 + 2;
  const y1 = y0 - r0 - r1 + 4.0;
  const y2 = y1 - r1 - r2 + 3.5;
  const line = "#2d3754";

  ctx.save();
  if (sm.toppleAngle !== 0) {
    ctx.translate(sm.x, sm.y);
    ctx.rotate(sm.toppleAngle);
    ctx.translate(-sm.x, -sm.y);
  }
  ctx.lineJoin = "round";
  ctx.lineCap = "round";

  // Soft feathered pre-baked ground shadow
  ctx.drawImage(contactShadow, sm.x - r0 * 1.1, sm.y - 2.5, r0 * 2.2, 7.5);

  // Curved wooden twig arms with little forks
  ctx.strokeStyle = "#6e4628";
  ctx.lineWidth = 2.1;
  ctx.beginPath();
  ctx.moveTo(sm.x - r1 + 1, y1);
  ctx.quadraticCurveTo(sm.x - r1 - 6, y1 - 2, sm.x - r1 - 12, y1 - 8);
  ctx.moveTo(sm.x - r1 - 7, y1 - 4);
  ctx.lineTo(sm.x - r1 - 10, y1 - 12);
  ctx.moveTo(sm.x + r1 - 1, y1);
  ctx.quadraticCurveTo(sm.x + r1 + 6, y1 - 2, sm.x + r1 + 12, y1 - 8);
  ctx.moveTo(sm.x + r1 + 7, y1 - 4);
  ctx.lineTo(sm.x + r1 + 10, y1 - 12);
  ctx.stroke();

  // Three plump 3D-shaded snow spheres with soft twilight-indigo storybook contours
  ctx.strokeStyle = line;
  ctx.lineWidth = 1.25;
  for (const [py, pr] of [
    [y0, r0],
    [y1, r1],
    [y2, r2],
  ]) {
    ctx.drawImage(snowballBody, sm.x - pr, py - pr, pr * 2, pr * 2);
    ctx.beginPath();
    ctx.arc(sm.x, py, pr - 0.3, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Glossy coal buttons on middle ball
  ctx.fillStyle = "#262d3d";
  ctx.beginPath();
  ctx.arc(sm.x + 1, y1 - 2.2, 1.7, 0, Math.PI * 2);
  ctx.arc(sm.x + 1, y1 + 3.0, 1.7, 0, Math.PI * 2);
  ctx.fill();

  // Chunky knitted crimson scarf with gold stripe & storybook outline
  const neckY = y2 + r2 - 1;
  ctx.fillStyle = "#e03642";
  ctx.strokeStyle = line;
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.roundRect(sm.x + r2 * 0.35, neckY + 0.5, 4.8, 10.5, 2.0);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = "#ffd854";
  ctx.fillRect(sm.x + r2 * 0.35 + 0.6, neckY + 6.8, 3.6, 1.8);

  ctx.fillStyle = "#e03642";
  ctx.beginPath();
  ctx.roundRect(sm.x - r2 * 1.08, neckY - 2.2, r2 * 2.16, 4.8, 2.2);
  ctx.fill();
  ctx.stroke();

  // Airbrushed rosy watercolor cheeks + double-catchlight coal eyes
  const eyeY = y2 - r2 * 0.05;
  ctx.drawImage(blushGlow, sm.x - r2 * 0.92, eyeY + 0.6, 5.4, 3.8);
  ctx.drawImage(blushGlow, sm.x + r2 * 0.2, eyeY + 0.6, 5.4, 3.8);

  for (const ex of [sm.x - r2 * 0.36, sm.x + r2 * 0.38]) {
    ctx.fillStyle = "#221d2a";
    ctx.beginPath();
    ctx.arc(ex, eyeY, 1.65, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.arc(ex - 0.5, eyeY - 0.5, 0.58, 0, Math.PI * 2);
    ctx.fill();
  }

  // Cute curved coal smile
  ctx.strokeStyle = "#262d3d";
  ctx.lineWidth = 1.15;
  ctx.beginPath();
  ctx.arc(sm.x + 0.3, y2 + r2 * 0.25, r2 * 0.28, 0.15 * Math.PI, 0.85 * Math.PI);
  ctx.stroke();

  // Outlined baby carrot nose
  ctx.fillStyle = "#ff8528";
  ctx.strokeStyle = line;
  ctx.lineWidth = 1.0;
  ctx.beginPath();
  ctx.moveTo(sm.x + 0.5, y2 - 0.3);
  ctx.quadraticCurveTo(sm.x + r2 * 0.9, y2 + 0.4, sm.x + r2 * 1.25, y2 + 1.3);
  ctx.quadraticCurveTo(sm.x + r2 * 0.85, y2 + 2.4, sm.x + 0.5, y2 + 2.6);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Cozy festive red knit beanie or tilted top hat with holly!
  ctx.save();
  ctx.translate(sm.x, y2 - r2 + 1.2);
  ctx.rotate(-0.1);
  ctx.strokeStyle = line;
  ctx.lineWidth = 1.2;
  if (sm.id % 2 === 0) {
    ctx.fillStyle = "#e03642";
    ctx.beginPath();
    ctx.arc(0, 0, r2 * 0.9, Math.PI, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#fffdf9";
    ctx.beginPath();
    ctx.roundRect(-r2 * 0.98, -1.6, r2 * 1.96, 3.2, 1.5);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, -r2 * 0.95 - 1.5, 2.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else {
    ctx.fillStyle = "#2a3142";
    ctx.beginPath();
    ctx.roundRect(-r2 * 1.1, -1.8, r2 * 2.2, 2.8, 1.4);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.roundRect(-r2 * 0.72, -r2 * 1.35, r2 * 1.44, r2 * 1.25, 2.0);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#e03642";
    ctx.fillRect(-r2 * 0.68, -3.6, r2 * 1.36, 2.2);
    ctx.fillStyle = "#229152";
    ctx.beginPath();
    ctx.ellipse(r2 * 0.5, -3.0, 2.8, 1.4, -0.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();

  ctx.restore();
}
