import type { Critter } from "./critters/base.ts";
import type { CritterDirector } from "./critters/director.ts";
import type { Ball, SnowballManager } from "./snowball.ts";
import type { CursorPos } from "./types.ts";
import type { World } from "./world.ts";

type DragTarget =
  | { kind: "critter"; critter: Critter; offsetX: number; offsetY: number }
  | { kind: "ball"; ball: Ball; offsetX: number; offsetY: number };

interface TrailSample {
  x: number;
  y: number;
  t: number;
}

export class InputController {
  cursor: CursorPos | null = null;
  private lastCursor: { x: number; y: number; t: number } | null = null;
  private interactive = false;
  private drag: DragTarget | null = null;
  private trail: TrailSample[] = [];
  private readonly world: World;
  private readonly snowballs: SnowballManager;
  private readonly director: CritterDirector;
  private readonly onInteractiveChange: (on: boolean) => void;

  constructor(
    canvas: HTMLCanvasElement,
    world: World,
    snowballs: SnowballManager,
    director: CritterDirector,
    onInteractiveChange: (on: boolean) => void,
  ) {
    this.world = world;
    this.snowballs = snowballs;
    this.director = director;
    this.onInteractiveChange = onInteractiveChange;

    canvas.addEventListener("pointerdown", (e) => this.onPointerDown(e, canvas));
    canvas.addEventListener("pointermove", (e) => this.onPointerMove(e));
    canvas.addEventListener("pointerup", (e) => this.onPointerUp(e, canvas));
    canvas.addEventListener("pointercancel", (e) => this.onPointerUp(e, canvas));
  }

  isBusy(): boolean {
    return this.interactive || this.drag !== null;
  }

  onGlobalCursor(pos: CursorPos): void {
    const now = performance.now();
    this.cursor = pos;

    if (!this.drag && this.lastCursor) {
      const dt = (now - this.lastCursor.t) / 1000;
      if (dt > 0.004 && dt < 0.2) {
        const dx = pos.x - this.lastCursor.x;
        const vx = dx / dt;
        this.snowballs.handleCursorSweep(pos.x, pos.y, vx, dx, this.world);
      }
    }
    this.lastCursor = { x: pos.x, y: pos.y, t: now };
    this.syncInteractive();
  }

  private syncInteractive(): void {
    let want = this.drag !== null;
    if (!want && this.cursor) {
      want =
        this.director.hitTestCritter(this.cursor.x, this.cursor.y) !== null ||
        this.snowballs.hitTestBall(this.cursor.x, this.cursor.y) !== null;
    }
    if (want !== this.interactive) {
      this.interactive = want;
      this.onInteractiveChange(want);
    }
  }

  private onPointerDown(e: PointerEvent, canvas: HTMLCanvasElement): void {
    if (e.button !== 0) return;
    const x = e.clientX;
    const y = e.clientY;

    const critter = this.director.hitTestCritter(x, y);
    if (critter) {
      critter.state = "dragged";
      critter.pileId = null;
      critter.fightTargetId = null;
      critter.buildJobIdx = -1;
      critter.vx = 0;
      critter.vy = 0;
      this.drag = { kind: "critter", critter, offsetX: critter.x - x, offsetY: critter.y - y };
      this.trail = [{ x, y, t: performance.now() }];
      try {
        canvas.setPointerCapture(e.pointerId);
      } catch {
        // ignore
      }
      this.syncInteractive();
      return;
    }

    const ball = this.snowballs.hitTestBall(x, y);
    if (ball) {
      ball.state = "drag";
      ball.pileId = null;
      ball.stackedOnId = null;
      ball.vx = 0;
      ball.vy = 0;
      this.drag = { kind: "ball", ball, offsetX: ball.x - x, offsetY: ball.y - y };
      this.trail = [{ x, y, t: performance.now() }];
      try {
        canvas.setPointerCapture(e.pointerId);
      } catch {
        // ignore
      }
      this.syncInteractive();
    }
  }

  private onPointerMove(e: PointerEvent): void {
    const x = e.clientX;
    const y = e.clientY;
    this.cursor = { x, y };
    if (!this.drag) return;

    const now = performance.now();
    this.trail.push({ x, y, t: now });
    while (this.trail.length > 2 && now - this.trail[0].t > 80) {
      this.trail.shift();
    }

    if (this.drag.kind === "critter") {
      this.drag.critter.x = x + this.drag.offsetX;
      this.drag.critter.y = y + this.drag.offsetY;
    } else {
      this.drag.ball.x = x + this.drag.offsetX;
      this.drag.ball.y = y + this.drag.offsetY;
    }
  }

  private onPointerUp(e: PointerEvent, canvas: HTMLCanvasElement): void {
    if (!this.drag) return;
    try {
      canvas.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }

    const now = performance.now();
    let vx = 0;
    let vy = 0;
    if (this.trail.length >= 2) {
      const oldest = this.trail[0];
      const latest = this.trail[this.trail.length - 1];
      const dt = Math.max(0.016, (now - oldest.t) / 1000);
      vx = Math.max(-2500, Math.min(2500, (latest.x - oldest.x) / dt));
      vy = Math.max(-2500, Math.min(2500, (latest.y - oldest.y) / dt));
    }

    if (this.drag.kind === "critter") {
      const c = this.drag.critter;
      c.state = "falling";
      c.vx = vx;
      c.vy = vy;
    } else {
      const b = this.drag.ball;
      b.state = "fall";
      b.dropStartY = b.y;
      b.vx = vx;
      b.vy = vy;
    }

    this.drag = null;
    this.trail.length = 0;
    this.syncInteractive();
  }
}
