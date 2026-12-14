import type { Critter } from "../critters/base.ts";
import type { CritterDirector } from "../critters/director.ts";
import type { FxPool } from "../fx.ts";
import type { SnowballManager } from "../snowball.ts";
import type { CursorPos } from "../types.ts";
import type { World } from "../world.ts";

export type PropCardKind =
  | "cocoa"
  | "cannon"
  | "snowman"
  | "firework"
  | "cookie"
  | "sled"
  | "sparkler"
  | "giant_ball";

export const ALL_PROP_CARD_KINDS: readonly PropCardKind[] = [
  "cocoa",
  "cannon",
  "snowman",
  "firework",
  "cookie",
  "sled",
  "sparkler",
  "giant_ball",
];

interface CardMeta {
  label: string;
  accent: string;
}

const CARD_META: Record<PropCardKind, CardMeta> = {
  cocoa: { label: "热可可", accent: "#d94b58" },
  cannon: { label: "雪球炮", accent: "#c8373f" },
  snowman: { label: "堆雪人", accent: "#4f8fd6" },
  firework: { label: "烟花筒", accent: "#845ec2" },
  cookie: { label: "姜饼干", accent: "#c97b36" },
  sled: { label: "小雪橇", accent: "#2d936c" },
  sparkler: { label: "仙女棒", accent: "#e09f24" },
  giant_ball: { label: "大雪球", accent: "#5b9bd5" },
};

export interface PropCardSlot {
  id: number;
  kind: PropCardKind;
  count: number;
  popAge: number;
  hoverLift: number;
}

export interface FlyingCard {
  x: number;
  y: number;
  startX: number;
  startY: number;
  kind: PropCardKind;
  age: number;
  duration: number;
}

export interface DraggedCardVisual {
  slotId: number;
  cardKind: PropCardKind;
  x: number;
  y: number;
}

const MAX_SLOTS = 5;
const CARD_W = 46;
const CARD_H = 58;
const CARD_GAP = 7;
const LINE_WARM = "#452f36";

export class PropCardManager {
  slots: PropCardSlot[] = [];
  flying: FlyingCard[] = [];
  enabled = false;
  private nextId = 1;
  private seeded = false;

  clear(): void {
    this.flying.length = 0;
  }

  setEnabled(on: boolean): void {
    this.enabled = on;
    if (!on) {
      this.flying.length = 0;
      return;
    }
    if (!this.seeded) {
      this.seeded = true;
      this.addToHand("cocoa");
      this.addToHand("sled");
    }
  }

  private addToHand(kind: PropCardKind): void {
    const existing = this.slots.find((s) => s.kind === kind);
    if (existing) {
      existing.count = Math.min(9, existing.count + 1);
      existing.popAge = 0.45;
      return;
    }
    if (this.slots.length < MAX_SLOTS) {
      this.slots.push({
        id: this.nextId++,
        kind,
        count: 1,
        popAge: 0.45,
        hoverLift: 0,
      });
      return;
    }
    // Hand full (5 distinct types): stack onto the slot with lowest count
    let best = this.slots[0];
    for (const s of this.slots) {
      if (s.count < best.count) best = s;
    }
    best.count = Math.min(9, best.count + 1);
    best.popAge = 0.45;
  }

  grantCard(kind?: PropCardKind, fromX?: number, fromY?: number): PropCardKind {
    const picked =
      kind ?? ALL_PROP_CARD_KINDS[Math.floor(Math.random() * ALL_PROP_CARD_KINDS.length)];
    if (fromX !== undefined && fromY !== undefined) {
      this.flying.push({
        x: fromX,
        y: fromY,
        startX: fromX,
        startY: fromY,
        kind: picked,
        age: 0,
        duration: 0.55,
      });
    } else {
      this.addToHand(picked);
    }
    return picked;
  }

  getSlotRects(
    screenW: number,
    screenH: number,
    barY: number | null,
  ): { slot: PropCardSlot; x: number; y: number; w: number; h: number }[] {
    if (!this.enabled || this.slots.length === 0) return [];
    const n = this.slots.length;
    const totalW = n * CARD_W + (n - 1) * CARD_GAP;
    const startX = Math.max(18, screenW - 18 - totalW);
    const baseY = Math.max(48, Math.min((barY ?? screenH) - CARD_H - 14, screenH - CARD_H - 18));
    return this.slots.map((slot, i) => ({
      slot,
      x: startX + i * (CARD_W + CARD_GAP),
      y: baseY - slot.hoverLift,
      w: CARD_W,
      h: CARD_H,
    }));
  }

  hitTest(
    px: number,
    py: number,
    screenW: number,
    screenH: number,
    barY: number | null,
  ): PropCardSlot | null {
    const rects = this.getSlotRects(screenW, screenH, barY);
    for (let i = rects.length - 1; i >= 0; i--) {
      const r = rects[i];
      if (px >= r.x - 2 && px <= r.x + r.w + 2 && py >= r.y - 2 && py <= r.y + r.h + 4) {
        return r.slot;
      }
    }
    return null;
  }

  private pickTargetCritter(
    director: CritterDirector,
    tx: number,
    ty: number,
    explicitTarget: boolean,
  ): Critter | null {
    if (explicitTarget) {
      const direct = director.hitTestCritter(tx, ty);
      if (direct) return direct;
    }
    const candidates = director.critters.filter(
      (c) => c.state !== "dragged" && !c.special.burrowed,
    );
    if (candidates.length === 0) return null;
    if (!explicitTarget) {
      return candidates[Math.floor(Math.random() * candidates.length)];
    }
    let best = candidates[0];
    let bestD = Math.hypot(best.x - tx, best.y - ty);
    for (const c of candidates) {
      const d = Math.hypot(c.x - tx, c.y - ty);
      if (d < bestD) {
        best = c;
        bestD = d;
      }
    }
    return best;
  }

  /**
   * Execute a prop effect directly (used both by interactive Prop Cards and directly when prop_cards is OFF).
   */
  private applyPropKind(
    kind: PropCardKind,
    preferredCritter: Critter | null,
    targetX: number | null,
    targetY: number | null,
    world: World,
    director: CritterDirector,
    snowballs: SnowballManager,
    fx: FxPool,
  ): void {
    const explicitTarget = targetX !== null && targetY !== null;
    const defaultPile = world.pileAt("bar") ?? world.pileAt("ground");
    const tx = targetX ?? (defaultPile ? defaultPile.x + defaultPile.w * 0.5 : world.screenW * 0.5);
    const ty = targetY ?? (defaultPile ? defaultPile.y - 14 : world.screenH - 40);

    const surfaceHit = world.surfaceBelow(tx, Math.max(0, ty - 28));
    const pile = surfaceHit?.pile ?? defaultPile;
    const clampedX = pile
      ? Math.max(pile.x + 24, Math.min(pile.x + pile.w - 24, tx))
      : Math.max(24, Math.min(world.screenW - 24, tx));
    const surfaceY = pile ? pile.surfaceY(clampedX) : ty;

    if (kind === "cocoa" || kind === "cookie" || kind === "sparkler") {
      const dur = kind === "cookie" ? 6.0 : 6.5;
      const primary = preferredCritter ?? this.pickTargetCritter(director, tx, ty, explicitTarget);
      if (primary) {
        director.givePropToCritter(primary, kind, dur, fx);
        const buddy = director.critters.find(
          (o) =>
            o.id !== primary.id &&
            o.state !== "dragged" &&
            Math.hypot(o.x - primary.x, o.y - primary.y) < 160,
        );
        if (buddy) {
          director.givePropToCritter(buddy, kind, dur, fx);
        }
      } else {
        fx.spawnHearts(clampedX, surfaceY - 24, 4);
        fx.spawnSparkles(clampedX, surfaceY - 18, 6);
      }
      return;
    }

    if (kind === "sled") {
      const primary = preferredCritter ?? this.pickTargetCritter(director, tx, ty, explicitTarget);
      if (primary) {
        director.givePropToCritter(primary, "sled", 5.2, fx);
      } else {
        fx.spawnSnowPuff(clampedX, surfaceY - 8, 10, 110);
      }
      return;
    }

    if (kind === "cannon") {
      const dir: 1 | -1 = clampedX < world.screenW * 0.5 ? 1 : -1;
      director.spawnCannon(clampedX, surfaceY, pile?.id ?? null, dir, world, fx);
      fx.spawnSparkles(clampedX, surfaceY - 20, 6);
      return;
    }

    if (kind === "snowman") {
      if (pile) {
        snowballs.addBuiltSnowman(clampedX, pile.id, world, [15, 11, 7.5]);
      }
      fx.spawnAuroraRing(clampedX, surfaceY - 24);
      fx.spawnHearts(clampedX, surfaceY - 38, 4);
      director.cheerJumpAll(fx);
      return;
    }

    if (kind === "firework") {
      const fy = Math.max(90, surfaceY - 70);
      fx.spawnAuroraRing(clampedX, fy);
      fx.spawnFirework(Math.max(60, clampedX - 55), fy - 18, 22);
      fx.spawnFirework(Math.min(world.screenW - 60, clampedX + 55), fy - 14, 22);
      director.cheerJumpAll(fx);
      return;
    }

    // "giant_ball": drop a plush giant r=21 snowball softly onto the target spot
    const spawnY = Math.max(42, surfaceY - 48);
    const ball = snowballs.spawnBall(clampedX, spawnY, 21, null, "fall");
    ball.dropStartY = spawnY;
    fx.spawnSnowPuff(clampedX, spawnY, 8, 80);
    fx.spawnSparkles(clampedX, spawnY - 10, 5);
  }

  /** Trigger a festive prop interaction directly (used when prop_cards mode is OFF). */
  triggerDirectInteraction(
    opener: Critter | null,
    gx: number,
    gy: number,
    world: World,
    director: CritterDirector,
    snowballs: SnowballManager,
    fx: FxPool,
  ): PropCardKind {
    const allowed = ALL_PROP_CARD_KINDS.filter((k) => {
      if (k === "snowman" && !snowballs.canCritterBuildSnowman()) return false;
      if (k === "giant_ball" && !snowballs.canCritterSpawnBall()) return false;
      return true;
    });
    const pool = allowed.length > 0 ? allowed : (["cocoa", "sled", "sparkler", "cookie", "firework"] as const);
    const picked = pool[Math.floor(Math.random() * pool.length)];
    this.applyPropKind(picked, opener, gx, gy, world, director, snowballs, fx);
    return picked;
  }

  useCard(
    slotId: number,
    targetX: number | null,
    targetY: number | null,
    world: World,
    director: CritterDirector,
    snowballs: SnowballManager,
    fx: FxPool,
  ): boolean {
    const idx = this.slots.findIndex((s) => s.id === slotId);
    if (idx === -1) return false;
    const slot = this.slots[idx];
    const kind = slot.kind;
    slot.count -= 1;
    if (slot.count <= 0) {
      this.slots.splice(idx, 1);
    }

    this.applyPropKind(kind, null, targetX, targetY, world, director, snowballs, fx);
    return true;
  }

  step(
    dt: number,
    cursor: CursorPos | null,
    screenW: number,
    screenH: number,
    barY: number | null,
  ): void {
    const destX = screenW - 44;
    const destY = Math.max(60, Math.min((barY ?? screenH) - 44, screenH - 50));

    for (let i = this.flying.length - 1; i >= 0; i--) {
      const fc = this.flying[i];
      fc.age += dt;
      const u = Math.min(1, fc.age / fc.duration);
      const ease = 1 - (1 - u) * (1 - u);
      fc.x = fc.startX + (destX - fc.startX) * ease;
      fc.y = fc.startY + (destY - fc.startY) * ease - Math.sin(u * Math.PI) * 54;
      if (u >= 1) {
        this.addToHand(fc.kind);
        this.flying.splice(i, 1);
      }
    }

    const hovered =
      cursor !== null ? this.hitTest(cursor.x, cursor.y, screenW, screenH, barY) : null;
    for (const s of this.slots) {
      if (s.popAge > 0) s.popAge = Math.max(0, s.popAge - dt);
      const targetLift = hovered && hovered.id === s.id ? 8 : 0;
      s.hoverLift += (targetLift - s.hoverLift) * Math.min(1, dt * 14);
    }
  }

  draw(
    ctx: CanvasRenderingContext2D,
    simTime: number,
    screenW: number,
    screenH: number,
    barY: number | null,
    dragged: DraggedCardVisual | null,
  ): void {
    if (!this.enabled) return;

    const rects = this.getSlotRects(screenW, screenH, barY);
    for (const r of rects) {
      const isDraggingThis = dragged !== null && dragged.slotId === r.slot.id;
      const isHovered = r.slot.hoverLift > 1.2;
      const popScale = r.slot.popAge > 0 ? 1 + Math.sin((r.slot.popAge / 0.45) * Math.PI) * 0.16 : 1;
      ctx.save();
      ctx.globalAlpha = isDraggingThis ? 0.35 : isHovered ? 1.0 : 0.88;
      ctx.translate(r.x + r.w * 0.5, r.y + r.h * 0.5);
      ctx.scale(popScale, popScale);
      drawPropCardBody(ctx, r.slot.kind, r.slot.count, isHovered, simTime);
      ctx.restore();
    }

    for (const fc of this.flying) {
      ctx.save();
      ctx.translate(fc.x, fc.y);
      ctx.scale(0.75, 0.75);
      ctx.rotate(Math.sin(fc.age * 10) * 0.18);
      drawPropCardBody(ctx, fc.kind, 1, true, simTime);
      ctx.restore();
    }

    if (dragged) {
      ctx.save();
      // Soft golden drop reticle under dragged card
      ctx.strokeStyle = "rgba(255, 214, 90, 0.9)";
      ctx.fillStyle = "rgba(255, 224, 120, 0.18)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(dragged.x, dragged.y, 18 + Math.sin(simTime * 8) * 2, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.translate(dragged.x, dragged.y - 18);
      ctx.rotate(-0.08);
      ctx.scale(1.06, 1.06);
      drawPropCardBody(ctx, dragged.cardKind, 1, true, simTime);
      ctx.restore();
    }
  }
}

function drawPropCardBody(
  ctx: CanvasRenderingContext2D,
  kind: PropCardKind,
  count: number,
  highlighted: boolean,
  simTime: number,
): void {
  const meta = CARD_META[kind];
  const hw = CARD_W * 0.5;
  const hh = CARD_H * 0.5;

  // Soft drop shadow
  ctx.fillStyle = highlighted ? "rgba(255, 206, 92, 0.42)" : "rgba(38, 46, 76, 0.24)";
  ctx.beginPath();
  ctx.roundRect(-hw + 1, -hh + 3, CARD_W, CARD_H, 8);
  ctx.fill();

  // Warm cream parchment card body
  ctx.fillStyle = "#fffaf0";
  ctx.strokeStyle = highlighted ? "#e89f2c" : LINE_WARM;
  ctx.lineWidth = highlighted ? 1.8 : 1.3;
  ctx.beginPath();
  ctx.roundRect(-hw, -hh, CARD_W, CARD_H, 8);
  ctx.fill();
  ctx.stroke();

  // Festive colored top ribbon bar
  ctx.fillStyle = meta.accent;
  ctx.beginPath();
  ctx.roundRect(-hw + 3, -hh + 3, CARD_W - 6, 9, [5, 5, 2, 2]);
  ctx.fill();

  // Crisp centered prop illustration
  ctx.save();
  ctx.translate(0, -1);
  drawPropCardIcon(ctx, kind, simTime);
  ctx.restore();

  // Short Chinese label at bottom
  ctx.font = "bold 9.5px -apple-system, 'PingFang SC', 'Microsoft YaHei', sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = LINE_WARM;
  ctx.fillText(meta.label, 0, hh - 9.5);

  // Stack count badge (x2..x9)
  if (count > 1) {
    ctx.fillStyle = "#e03642";
    ctx.strokeStyle = "#fffaf0";
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(hw - 3, -hh + 3, 7.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.font = "bold 8.5px -apple-system, sans-serif";
    ctx.fillStyle = "#ffffff";
    ctx.fillText(`×${count}`, hw - 3, -hh + 3.5);
  }
}

function drawPropCardIcon(ctx: CanvasRenderingContext2D, kind: PropCardKind, t: number): void {
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  if (kind === "cocoa") {
    ctx.strokeStyle = LINE_WARM;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(7, 2, 3.6, -Math.PI * 0.5, Math.PI * 0.5);
    ctx.stroke();
    ctx.fillStyle = "#e03e4b";
    ctx.beginPath();
    ctx.roundRect(-7, -4, 14, 12, 3);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#fff8ef";
    ctx.beginPath();
    ctx.ellipse(0, -4, 6.2, 2.2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#c9a690";
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(-2, -8);
    ctx.quadraticCurveTo(0, -11, 2, -13);
    ctx.stroke();
  } else if (kind === "cannon") {
    ctx.save();
    ctx.rotate(-0.3);
    ctx.fillStyle = "#d92b34";
    ctx.strokeStyle = LINE_WARM;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.roundRect(-9, -5, 19, 9, 3);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#ffd64a";
    ctx.fillRect(-3, -5, 3, 9);
    ctx.fillRect(7, -5.5, 3.5, 10);
    ctx.restore();
    ctx.fillStyle = "#7a4b26";
    ctx.strokeStyle = "#ffd64a";
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(-2, 5, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else if (kind === "snowman") {
    ctx.fillStyle = "#f2f8ff";
    ctx.strokeStyle = "#2d3754";
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(0, 5, 6.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, -4.5, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#e03642";
    ctx.fillRect(-4.5, -1, 9, 2.5);
    ctx.fillStyle = "#ff8528";
    ctx.beginPath();
    ctx.moveTo(0, -4.5);
    ctx.lineTo(5.5, -3.5);
    ctx.lineTo(0, -2.5);
    ctx.closePath();
    ctx.fill();
  } else if (kind === "firework") {
    const colors = ["#ff5252", "#ffd94a", "#4ce08a", "#5ec8ff", "#ff82c4"];
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4 + t * 0.4;
      ctx.strokeStyle = colors[i % colors.length];
      ctx.lineWidth = 1.7;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * 2.5, Math.sin(a) * 2.5 - 1);
      ctx.lineTo(Math.cos(a) * 9.5, Math.sin(a) * 9.5 - 1);
      ctx.stroke();
    }
    ctx.fillStyle = "#fff5b8";
    ctx.beginPath();
    ctx.arc(0, -1, 2.5, 0, Math.PI * 2);
    ctx.fill();
  } else if (kind === "cookie") {
    ctx.fillStyle = "#c97b36";
    ctx.strokeStyle = LINE_WARM;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = (i * Math.PI) / 5 - Math.PI / 2;
      const r = i % 2 === 0 ? 9.5 : 4.6;
      if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
      else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#fff8ee";
    ctx.beginPath();
    ctx.arc(0, 0, 2.2, 0, Math.PI * 2);
    ctx.fill();
  } else if (kind === "sled") {
    ctx.strokeStyle = "#e0a526";
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.moveTo(-11, 6);
    ctx.lineTo(8, 6);
    ctx.quadraticCurveTo(13, 6, 13, 0);
    ctx.stroke();
    ctx.fillStyle = "#d93843";
    ctx.strokeStyle = LINE_WARM;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.roundRect(-10, -1, 19, 4.5, 2);
    ctx.fill();
    ctx.stroke();
  } else if (kind === "sparkler") {
    ctx.strokeStyle = "#8a684a";
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(-6, 9);
    ctx.lineTo(3, -3);
    ctx.stroke();
    ctx.strokeStyle = "#f2b729";
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4;
      const r = i % 2 === 0 ? 7.2 : 4.0;
      ctx.moveTo(3, -3);
      ctx.lineTo(3 + Math.cos(a) * r, -3 + Math.sin(a) * r);
    }
    ctx.stroke();
    ctx.fillStyle = "#fff8cc";
    ctx.beginPath();
    ctx.arc(3, -3, 2.2, 0, Math.PI * 2);
    ctx.fill();
  } else {
    // giant_ball
    ctx.fillStyle = "#eef6ff";
    ctx.strokeStyle = "#2d3754";
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.arc(0, 0, 9.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#b8d0ef";
    ctx.beginPath();
    ctx.arc(3.5, 3, 2.2, 0, Math.PI * 2);
    ctx.arc(-3.5, -2.5, 1.7, 0, Math.PI * 2);
    ctx.fill();
  }
}
