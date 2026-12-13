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
}

export interface Snowman {
  id: number;
  x: number;
  y: number; // bottom contact y
  pileId: string | null;
  radii: [number, number, number]; // [bottom, mid, head] descending
  state: "rest" | "fall";
  vx: number;
  vy: number;
  dropStartY: number;
}

export interface SnowballCallbacks {
  onShatter?: (x: number, y: number, r: number) => void;
  onSnowmanBuilt?: (x: number, y: number) => void;
}

const GRAVITY = 1400;

export class SnowballManager {
  balls: Ball[] = [];
  snowmen: Snowman[] = [];
  private nextId = 1;
  private spawnCooldown = 0;

  clear(): void {
    this.balls.length = 0;
    this.snowmen.length = 0;
  }

  removeBall(id: number): void {
    const idx = this.balls.findIndex((b) => b.id === id);
    if (idx !== -1) this.balls.splice(idx, 1);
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
    };
    this.snowmen.push(sm);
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

  /** Called when user moves mouse horizontally over snow without dragging. */
  handleCursorSweep(
    cx: number,
    cy: number,
    cvx: number,
    cdx: number,
    world: World,
  ): void {
    // 1. Push any resting ball near cursor
    for (const b of this.balls) {
      if (b.state !== "rest" || b.stackedOnId !== null || !b.pileId) continue;
      const dx = cx - b.x;
      const dy = cy - b.y;
      if (Math.abs(dx) <= b.r + 8 && Math.abs(dy) <= b.r + 10) {
        const pile = world.pileAt(b.pileId);
        if (!pile) continue;
        b.x += cdx;
        b.spin += cdx / Math.max(4, b.r);
        const taken = pile.take(b.x, b.r + 2, Math.abs(cdx) * 0.25);
        if (taken > 0) {
          b.r = Math.min(22, Math.sqrt(b.r * b.r + taken * 2.4));
        }
        b.y = pile.surfaceY(b.x) - b.r + 1.5;
        return;
      }
    }

    // 2. Otherwise spawn a new snowball if sweeping fast over snow > 3px
    if (this.spawnCooldown > 0 || Math.abs(cvx) <= 150 || this.balls.length >= 16) return;
    for (const pile of world.getAllPiles()) {
      if (!pile.containsX(cx) || pile.isOccludedAt(cx)) continue;
      const sy = pile.surfaceY(cx);
      if (cy >= sy - 10 && cy <= sy + 8 && pile.heightAt(cx) > 3) {
        pile.take(cx, 8, 2.2);
        const b = this.spawnBall(cx, sy - 6 + 1.5, 6, pile.id, "rest");
        b.vx = cvx * 0.15;
        this.spawnCooldown = 0.45;
        return;
      }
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

    const toRemove = new Set<number>();

    for (const b of this.balls) {
      if (toRemove.has(b.id)) continue;

      if (b.state === "drag") {
        b.stackedOnId = null;
        b.pileId = null;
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

        if (Math.abs(b.vx) > 2) {
          const stepX = b.vx * dt;
          b.x += stepX;
          b.spin += stepX / Math.max(4, b.r);
          b.vx *= Math.pow(0.08, dt);
          const taken = pile.take(b.x, b.r, Math.abs(stepX) * 0.14);
          if (taken > 0) {
            b.r = Math.min(22, Math.sqrt(b.r * b.r + taken * 1.8));
          }
        } else {
          b.vx = 0;
        }

        if (!pile.containsX(b.x) || pile.isOccludedAt(b.x)) {
          b.state = "fall";
          b.pileId = null;
          b.dropStartY = b.y;
        } else {
          b.y = pile.surfaceY(b.x) - b.r + 1.5;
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
              });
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

    // Step snowmen
    for (let i = this.snowmen.length - 1; i >= 0; i--) {
      const sm = this.snowmen[i];
      if (sm.state === "rest") {
        const pile = sm.pileId ? world.pileAt(sm.pileId) : undefined;
        if (!pile || !pile.containsX(sm.x) || pile.isOccludedAt(sm.x)) {
          sm.state = "fall";
          sm.pileId = null;
          sm.dropStartY = sm.y;
        } else {
          sm.y = pile.surfaceY(sm.x);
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
  ctx.save();
  ctx.translate(b.x, b.y);
  const grad = ctx.createRadialGradient(-b.r * 0.3, -b.r * 0.3, b.r * 0.1, 0, 0, b.r);
  grad.addColorStop(0, "#ffffff");
  grad.addColorStop(0.75, "#eef6ff");
  grad.addColorStop(1, "#c8dff5");
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(0, 0, b.r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "rgba(180, 210, 240, 0.65)";
  ctx.lineWidth = 1;
  ctx.stroke();

  // Tiny spin highlight dot
  const sx = Math.cos(b.spin) * b.r * 0.42;
  const sy = Math.sin(b.spin) * b.r * 0.42;
  ctx.fillStyle = "rgba(255, 255, 255, 0.85)";
  ctx.beginPath();
  ctx.arc(sx, sy, Math.max(1.2, b.r * 0.14), 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

export function drawSnowman(ctx: CanvasRenderingContext2D, sm: Snowman): void {
  const [r0, r1, r2] = sm.radii;
  const y0 = sm.y - r0 + 2;
  const y1 = y0 - r0 - r1 + 3;
  const y2 = y1 - r1 - r2 + 2.5;

  ctx.save();

  // Twig arms on middle ball
  ctx.strokeStyle = "#6e4b30";
  ctx.lineWidth = 1.8;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(sm.x - r1 + 1, y1);
  ctx.lineTo(sm.x - r1 - 10, y1 - 6);
  ctx.moveTo(sm.x - r1 - 6, y1 - 3.5);
  ctx.lineTo(sm.x - r1 - 9, y1 - 10);
  ctx.moveTo(sm.x + r1 - 1, y1);
  ctx.lineTo(sm.x + r1 + 10, y1 - 6);
  ctx.moveTo(sm.x + r1 + 6, y1 - 3.5);
  ctx.lineTo(sm.x + r1 + 9, y1 - 10);
  ctx.stroke();

  // Three snowballs
  const parts: [number, number][] = [
    [y0, r0],
    [y1, r1],
    [y2, r2],
  ];
  for (const [py, pr] of parts) {
    const grad = ctx.createRadialGradient(sm.x - pr * 0.3, py - pr * 0.3, pr * 0.1, sm.x, py, pr);
    grad.addColorStop(0, "#ffffff");
    grad.addColorStop(0.75, "#edf5ff");
    grad.addColorStop(1, "#c2daf2");
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(sm.x, py, pr, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "rgba(170, 200, 232, 0.7)";
    ctx.lineWidth = 0.9;
    ctx.stroke();
  }

  // Coal buttons on middle ball
  ctx.fillStyle = "#2b303a";
  ctx.beginPath();
  ctx.arc(sm.x, y1 - 1.5, 1.4, 0, Math.PI * 2);
  ctx.arc(sm.x, y1 + 3.2, 1.4, 0, Math.PI * 2);
  ctx.fill();

  // Red scarf between head and middle
  const neckY = y2 + r2 - 1;
  ctx.fillStyle = "#e34242";
  ctx.beginPath();
  ctx.roundRect(sm.x - r2 * 0.95, neckY - 2, r2 * 1.9, 4.2, 2);
  ctx.fill();
  // Scarf tail
  ctx.beginPath();
  ctx.moveTo(sm.x + r2 * 0.45, neckY + 1);
  ctx.lineTo(sm.x + r2 * 0.95, neckY + 9);
  ctx.lineTo(sm.x + r2 * 0.35, neckY + 10);
  ctx.closePath();
  ctx.fill();

  // Coal eyes
  ctx.fillStyle = "#1d222b";
  ctx.beginPath();
  ctx.arc(sm.x - r2 * 0.34, y2 - r2 * 0.16, 1.3, 0, Math.PI * 2);
  ctx.arc(sm.x + r2 * 0.34, y2 - r2 * 0.16, 1.3, 0, Math.PI * 2);
  ctx.fill();

  // Carrot nose
  ctx.fillStyle = "#ff8524";
  ctx.beginPath();
  ctx.moveTo(sm.x, y2);
  ctx.lineTo(sm.x + r2 * 1.05, y2 + 1.5);
  ctx.lineTo(sm.x, y2 + 2.6);
  ctx.closePath();
  ctx.fill();

  ctx.restore();
}
