import type { Critter } from "./critters/base.ts";
import type { CritterDirector } from "./critters/director.ts";
import type { DraggedCardVisual, PropCardKind, PropCardManager } from "./festive/cards.ts";
import type { GiftBox, GiftManager } from "./festive/gifts.ts";
import type { ChristmasTree, ChristmasTreeManager } from "./festive/trees.ts";
import type { Ball, SnowballManager } from "./snowball.ts";
import type { CursorPos } from "./types.ts";
import type { World } from "./world.ts";

type DragTarget =
  | {
      kind: "card";
      slotId: number;
      cardKind: PropCardKind;
      x: number;
      y: number;
    }
  | {
      kind: "critter";
      critter: Critter;
      offsetX: number;
      offsetY: number;
      prevPileId: string | null;
      prevX: number;
      prevY: number;
    }
  | { kind: "ball"; ball: Ball; offsetX: number; offsetY: number }
  | {
      kind: "tree";
      tree: ChristmasTree;
      offsetX: number;
      offsetY: number;
      prevPileId: string | null;
      prevX: number;
      prevY: number;
    };

interface TrailSample {
  x: number;
  y: number;
  t: number;
}

export interface InputCallbacks {
  onInteractiveChange: (on: boolean) => void;
  onGiftClick: (g: GiftBox) => void;
  onCritterTap: (c: Critter) => void;
  onTreeTap: (tr: ChristmasTree) => void;
  onCardUse: (slotId: number, targetX: number | null, targetY: number | null) => void;
  onRollSpray?: (x: number, y: number, vx: number) => void;
}

export class InputController {
  cursor: CursorPos | null = null;
  private lastCursor: { x: number; y: number; t: number } | null = null;
  private interactive = false;
  private offTimer: ReturnType<typeof setTimeout> | null = null;
  private drag: DragTarget | null = null;
  private downPos: { x: number; y: number; t: number } | null = null;
  private maxMove = 0;
  private trail: TrailSample[] = [];
  private readonly world: World;
  private readonly snowballs: SnowballManager;
  private readonly director: CritterDirector;
  private readonly trees: ChristmasTreeManager;
  private readonly gifts: GiftManager;
  private readonly cards: PropCardManager;
  private readonly cb: InputCallbacks;

  constructor(
    canvas: HTMLCanvasElement,
    world: World,
    snowballs: SnowballManager,
    director: CritterDirector,
    trees: ChristmasTreeManager,
    gifts: GiftManager,
    cards: PropCardManager,
    cb: InputCallbacks,
  ) {
    this.world = world;
    this.snowballs = snowballs;
    this.director = director;
    this.trees = trees;
    this.gifts = gifts;
    this.cards = cards;
    this.cb = cb;

    canvas.addEventListener("pointerdown", (e) => this.onPointerDown(e, canvas));
    canvas.addEventListener("pointermove", (e) => this.onPointerMove(e, canvas));
    canvas.addEventListener("pointerup", (e) => this.onPointerUp(e, canvas));
    canvas.addEventListener("pointercancel", (e) => this.onPointerUp(e, canvas));
    window.addEventListener("pointermove", (e) => {
      if (this.drag && (e.buttons & 1) === 0) {
        this.cancelDrag(canvas);
      }
    });
    window.addEventListener("blur", () => this.cancelDrag(canvas));
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) this.cancelDrag(canvas);
    });
  }

  /** Safety net: cleanly abort any stuck drag (e.g. Alt+Tab / UAC on Windows) and restore click-through. */
  private cancelDrag(canvas: HTMLCanvasElement, pointerId?: number): void {
    if (!this.drag) return;
    if (pointerId !== undefined) {
      try {
        canvas.releasePointerCapture(pointerId);
      } catch {
        // ignore
      }
    }
    if (this.drag.kind === "card") {
      // nothing to restore on canvas
    } else if (this.drag.kind === "critter") {
      this.drag.critter.state = "falling";
      this.drag.critter.vx = 0;
      this.drag.critter.vy = 0;
    } else if (this.drag.kind === "ball") {
      this.drag.ball.state = "fall";
      this.drag.ball.dropStartY = this.drag.ball.y;
      this.drag.ball.vx = 0;
      this.drag.ball.vy = 0;
    } else {
      this.drag.tree.state = "fall";
      this.drag.tree.pileId = null;
      this.drag.tree.vx = 0;
      this.drag.tree.vy = 0;
    }
    this.drag = null;
    this.downPos = null;
    this.trail.length = 0;
    this.syncInteractive();
  }

  getDraggedCard(): DraggedCardVisual | null {
    if (this.drag && this.drag.kind === "card") {
      return {
        slotId: this.drag.slotId,
        cardKind: this.drag.cardKind,
        x: this.drag.x,
        y: this.drag.y,
      };
    }
    return null;
  }

  forceRelease(): void {
    this.drag = null;
    this.downPos = null;
    this.trail.length = 0;
    this.snowballs.clearActiveRoll();
    if (this.offTimer !== null) {
      clearTimeout(this.offTimer);
      this.offTimer = null;
    }
    if (this.interactive) {
      this.interactive = false;
      this.cb.onInteractiveChange(false);
    }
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
        this.snowballs.handleCursorSweep(pos.x, pos.y, vx, dx, this.world, {
          onRollSpray: this.cb.onRollSpray,
        });
      }
    }
    this.lastCursor = { x: pos.x, y: pos.y, t: now };
    this.syncInteractive();
  }

  private hitInteractiveTarget(): boolean {
    if (this.drag !== null) return true;
    if (!this.cursor) return false;
    const { x, y } = this.cursor;
    return (
      this.cards.hitTest(x, y, this.world.screenW, this.world.screenH, this.world.barRect?.y ?? null) !==
        null ||
      this.gifts.hitTest(x, y) !== null ||
      this.director.hitTestCritter(x, y) !== null ||
      this.snowballs.hitTestBall(x, y) !== null ||
      this.trees.hitTest(x, y) !== null
    );
  }

  private syncInteractive(): void {
    const rawWant = this.hitInteractiveTarget();
    if (rawWant) {
      if (this.offTimer !== null) {
        clearTimeout(this.offTimer);
        this.offTimer = null;
      }
      if (!this.interactive) {
        this.interactive = true;
        this.cb.onInteractiveChange(true);
      }
      return;
    }

    // Debounce turning off click-through (220ms hysteresis) so rolling a snowball never flickers set_interactive
    if (this.interactive && this.offTimer === null) {
      this.offTimer = setTimeout(() => {
        this.offTimer = null;
        if (!this.hitInteractiveTarget()) {
          this.snowballs.clearActiveRoll();
          if (this.interactive) {
            this.interactive = false;
            this.cb.onInteractiveChange(false);
          }
        }
      }, 220);
    }
  }

  private onPointerDown(e: PointerEvent, canvas: HTMLCanvasElement): void {
    if (e.button !== 0) return;
    const x = e.clientX;
    const y = e.clientY;
    const now = performance.now();

    // 0. Prop Card: click to use OR drag onto a critter / snow surface!
    const card = this.cards.hitTest(
      x,
      y,
      this.world.screenW,
      this.world.screenH,
      this.world.barRect?.y ?? null,
    );
    if (card) {
      this.drag = { kind: "card", slotId: card.id, cardKind: card.kind, x, y };
      this.downPos = { x, y, t: now };
      this.maxMove = 0;
      this.trail = [{ x, y, t: now }];
      try {
        canvas.setPointerCapture(e.pointerId);
      } catch {
        // ignore
      }
      this.syncInteractive();
      return;
    }

    // 1. Gift box: instant click-to-open!
    const gift = this.gifts.hitTest(x, y);
    if (gift) {
      this.cb.onGiftClick(gift);
      this.syncInteractive();
      return;
    }

    // 2. Critter: click or drag
    const critter = this.director.hitTestCritter(x, y);
    if (critter) {
      const prevPileId = critter.pileId;
      const prevX = critter.x;
      const prevY = critter.y;
      critter.state = "dragged";
      critter.pileId = null;
      critter.fightTargetId = null;
      critter.buildJobIdx = -1;
      critter.rollBallId = null;
      critter.rollBuildAfter = false;
      critter.toppleTargetId = null;
      critter.vx = 0;
      critter.vy = 0;
      this.drag = {
        kind: "critter",
        critter,
        offsetX: critter.x - x,
        offsetY: critter.y - y,
        prevPileId,
        prevX,
        prevY,
      };
      this.downPos = { x, y, t: now };
      this.maxMove = 0;
      this.trail = [{ x, y, t: now }];
      try {
        canvas.setPointerCapture(e.pointerId);
      } catch {
        // ignore
      }
      this.syncInteractive();
      return;
    }

    // 3. Snowball: drag & throw
    const ball = this.snowballs.hitTestBall(x, y);
    if (ball) {
      this.snowballs.clearActiveRoll();
      ball.state = "drag";
      ball.pileId = null;
      ball.stackedOnId = null;
      ball.vx = 0;
      ball.vy = 0;
      this.drag = { kind: "ball", ball, offsetX: ball.x - x, offsetY: ball.y - y };
      this.downPos = { x, y, t: now };
      this.maxMove = 0;
      this.trail = [{ x, y, t: now }];
      try {
        canvas.setPointerCapture(e.pointerId);
      } catch {
        // ignore
      }
      this.syncInteractive();
      return;
    }

    // 4. Christmas Tree: click to shake snow & drop gift, or drag to any window/Dock!
    const tree = this.trees.hitTest(x, y);
    if (tree) {
      const prevPileId = tree.pileId;
      const prevX = tree.x;
      const prevY = tree.y;
      tree.state = "drag";
      tree.vx = 0;
      tree.vy = 0;
      this.drag = {
        kind: "tree",
        tree,
        offsetX: tree.x - x,
        offsetY: tree.y - y,
        prevPileId,
        prevX,
        prevY,
      };
      this.downPos = { x, y, t: now };
      this.maxMove = 0;
      this.trail = [{ x, y, t: now }];
      try {
        canvas.setPointerCapture(e.pointerId);
      } catch {
        // ignore
      }
      this.syncInteractive();
    }
  }

  private onPointerMove(e: PointerEvent, canvas: HTMLCanvasElement): void {
    const x = e.clientX;
    const y = e.clientY;
    this.cursor = { x, y };
    if (!this.drag) return;
    if ((e.buttons & 1) === 0) {
      this.cancelDrag(canvas, e.pointerId);
      return;
    }

    const now = performance.now();
    if (this.downPos) {
      const d = Math.hypot(x - this.downPos.x, y - this.downPos.y);
      if (d > this.maxMove) this.maxMove = d;
    }

    this.trail.push({ x, y, t: now });
    while (this.trail.length > 2 && now - this.trail[0].t > 80) {
      this.trail.shift();
    }

    if (this.drag.kind === "card") {
      this.drag.x = x;
      this.drag.y = y;
    } else if (this.drag.kind === "critter") {
      this.drag.critter.x = x + this.drag.offsetX;
      this.drag.critter.y = y + this.drag.offsetY;
    } else if (this.drag.kind === "ball") {
      this.drag.ball.x = x + this.drag.offsetX;
      this.drag.ball.y = y + this.drag.offsetY;
    } else {
      this.drag.tree.x = x + this.drag.offsetX;
      this.drag.tree.y = y + this.drag.offsetY;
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
    const isTap = this.downPos !== null && this.maxMove < 6 && now - this.downPos.t < 320;

    let vx = 0;
    let vy = 0;
    if (this.trail.length >= 2) {
      const oldest = this.trail[0];
      const latest = this.trail[this.trail.length - 1];
      const dt = Math.max(0.016, (now - oldest.t) / 1000);
      vx = Math.max(-2500, Math.min(2500, (latest.x - oldest.x) / dt));
      vy = Math.max(-2500, Math.min(2500, (latest.y - oldest.y) / dt));
    }

    if (this.drag.kind === "card") {
      const slotId = this.drag.slotId;
      const dropX = this.drag.x;
      const dropY = this.drag.y;
      this.drag = null;
      this.downPos = null;
      this.trail.length = 0;
      if (isTap) {
        this.cb.onCardUse(slotId, null, null);
      } else {
        this.cb.onCardUse(slotId, dropX, dropY);
      }
      this.syncInteractive();
      return;
    }

    if (this.drag.kind === "critter") {
      const c = this.drag.critter;
      if (isTap) {
        c.x = this.drag.prevX;
        c.y = this.drag.prevY;
        c.pileId = this.drag.prevPileId;
        c.state = "idle";
        this.cb.onCritterTap(c);
      } else {
        c.state = "falling";
        c.vx = vx;
        c.vy = vy;
      }
    } else if (this.drag.kind === "ball") {
      const b = this.drag.ball;
      b.state = "fall";
      b.dropStartY = b.y;
      b.vx = vx;
      b.vy = vy;
    } else {
      const tr = this.drag.tree;
      if (isTap) {
        tr.x = this.drag.prevX;
        tr.y = this.drag.prevY;
        tr.pileId = this.drag.prevPileId;
        tr.state = "rest";
        this.cb.onTreeTap(tr);
      } else {
        tr.state = "fall";
        tr.pileId = null;
        tr.vx = vx * 0.45;
        tr.vy = vy * 0.45;
        tr.vrot = Math.max(-3, Math.min(3, vx * 0.004));
      }
    }

    this.drag = null;
    this.downPos = null;
    this.trail.length = 0;
    this.syncInteractive();
  }
}
