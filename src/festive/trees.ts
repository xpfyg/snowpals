import type { FxPool } from "../fx.ts";
import { getSprites } from "../sprites.ts";
import type { World } from "../world.ts";

export interface ChristmasTree {
  id: number;
  x: number;
  y: number; // bottom contact y
  targetX: number;
  targetY: number;
  anchorFrac: number;
  pileId: string | null; // "bar" | "ground" | "w:..."
  windowOffsetX: number;
  baseScale: number;
  scale: number;
  targetScale: number;
  state: "rest" | "drag" | "fall";
  vx: number;
  vy: number;
  rot: number;
  vrot: number;
  phase: number;
  wobbleT: number;
  tapCount: number;
  lastTapT: number;
  giftCooldown: number;
  hungStyles: number[];
  burstTimer: number;
}

export interface TreeGiftDropCallback {
  onDropGift: (x: number, y: number, vx: number, vy: number, style?: number) => void;
}

const GRAVITY = 980;
const MAX_HUNG_GIFTS = 6;

const HUNG_SLOTS: [number, number][] = [
  [-13, -22],
  [12, -25],
  [0, -32],
  [-10, -40],
  [9, -44],
  [-2, -53],
];

export class ChristmasTreeManager {
  trees: ChristmasTree[] = [];
  private nextId = 1;
  private enabled = true;

  setEnabled(on: boolean, world: World): void {
    this.enabled = on;
    if (!on) {
      this.trees.length = 0;
    } else if (this.trees.length === 0) {
      this.syncSurfaces(world);
    }
  }

  clear(): void {
    this.trees.length = 0;
  }

  syncSurfaces(world: World): void {
    if (!this.enabled) {
      this.trees.length = 0;
      return;
    }

    const bar = world.pileAt("bar");

    if (this.trees.length === 0) {
      if (bar && bar.w > 120) {
        const [leftFrac, rightFrac] = barAnchorFracs(bar.w, world.screenW);
        for (const [frac, phase] of [
          [leftFrac, 0],
          [rightFrac, 1.7],
        ]) {
          const x = bar.x + Math.max(22, Math.min(bar.w - 22, bar.w * frac));
          const y = bar.y + 1;
          this.trees.push(this.makeTree(x, y, frac, "bar", 0.85, phase));
        }
      } else {
        const g = world.pileAt("ground");
        const gy = g ? g.y : world.screenH;
        for (const [x, frac, phase] of [
          [72, 0.05, 0],
          [Math.max(120, world.screenW - 72), 0.95, 1.7],
        ]) {
          this.trees.push(this.makeTree(x, gy, frac, "ground", 1.0, phase));
        }
      }
      return;
    }

    // Update anchored targets smoothly when bar/windows change
    for (const tr of this.trees) {
      if (tr.state === "drag" || tr.state === "fall") continue;
      if (tr.pileId === "bar") {
        if (bar && bar.w > 80) {
          const inset = 16;
          const usable = Math.max(20, bar.w - inset * 2);
          tr.targetX = bar.x + inset + usable * tr.anchorFrac;
          tr.targetY = bar.y + 1;
        } else {
          // Bar disappeared -> drop to ground
          tr.pileId = null;
          tr.state = "fall";
          tr.vx = 0;
          tr.vy = 20;
        }
      } else if (tr.pileId === "ground") {
        // If bar has appeared and this tree was spawned at fallback ground margin, move it onto bar!
        if (bar && bar.w > 120 && (tr.anchorFrac < 0.1 || tr.anchorFrac > 0.9)) {
          const [leftFrac, rightFrac] = barAnchorFracs(bar.w, world.screenW);
          const frac = tr.anchorFrac < 0.5 ? leftFrac : rightFrac;
          tr.pileId = "bar";
          tr.anchorFrac = frac;
          tr.baseScale = 0.85;
          tr.targetScale = tr.baseScale * (1 + tr.hungStyles.length * 0.12);
          tr.targetX = bar.x + Math.max(22, Math.min(bar.w - 22, bar.w * frac));
          tr.targetY = bar.y + 1;
        } else {
          tr.targetY = world.screenH;
        }
      } else if (tr.pileId) {
        const wp = world.pileAt(tr.pileId);
        if (wp) {
          tr.targetX = wp.x + Math.max(16, Math.min(wp.w - 16, tr.windowOffsetX));
          tr.targetY = wp.y + 1;
        } else {
          tr.pileId = null;
          tr.state = "fall";
          tr.vx = (Math.random() - 0.5) * 50;
          tr.vy = -40;
        }
      }
    }
  }

  private makeTree(
    x: number,
    y: number,
    anchorFrac: number,
    pileId: string,
    baseScale: number,
    phase: number,
  ): ChristmasTree {
    return {
      id: this.nextId++,
      x,
      y,
      targetX: x,
      targetY: y,
      anchorFrac,
      pileId,
      windowOffsetX: 0,
      baseScale,
      scale: baseScale,
      targetScale: baseScale,
      state: "rest",
      vx: 0,
      vy: 0,
      rot: 0,
      vrot: 0,
      phase,
      wobbleT: 0,
      tapCount: 0,
      lastTapT: -10,
      giftCooldown: 0,
      hungStyles: [],
      burstTimer: 0,
    };
  }

  shakePile(pileId: string): void {
    for (const tr of this.trees) {
      if (tr.state === "rest" && tr.pileId === pileId) {
        tr.state = "fall";
        tr.pileId = null;
        tr.vx = (Math.random() - 0.5) * 90;
        tr.vy = -80 - Math.random() * 50;
        tr.vrot = (Math.random() - 0.5) * 2.5;
      }
    }
  }

  hitTest(x: number, y: number): ChristmasTree | null {
    for (let i = this.trees.length - 1; i >= 0; i--) {
      const tr = this.trees[i];
      const hw = 26 * tr.scale;
      const h = 78 * tr.scale;
      if (Math.abs(x - tr.x) <= hw && y >= tr.y - h && y <= tr.y + 4) {
        return tr;
      }
    }
    return null;
  }

  nearestTree(x: number, y: number): ChristmasTree | null {
    let best: ChristmasTree | null = null;
    let bestD = Infinity;
    for (const tr of this.trees) {
      if (tr.state !== "rest") continue;
      const d = Math.hypot(tr.x - x, tr.y - y);
      if (d < bestD) {
        bestD = d;
        best = tr;
      }
    }
    return best;
  }

  /** Hang a mini gift box onto a tree; grows tree, and at 6 hung gifts bursts into 4 falling gifts! */
  hangGift(tr: ChristmasTree, style: number, fx: FxPool): void {
    if (tr.burstTimer > 0) return;
    tr.hungStyles.push(style % 4);
    tr.targetScale = Math.min(tr.baseScale * 1.9, tr.baseScale * (1 + tr.hungStyles.length * 0.12));
    tr.wobbleT = 0.4;
    fx.spawnSparkles(tr.x, tr.y - 42 * tr.scale, 6);

    if (tr.hungStyles.length >= MAX_HUNG_GIFTS) {
      tr.burstTimer = 0.55;
    }
  }

  /** Single / triple-click on a Christmas tree! */
  handleTap(tr: ChristmasTree, simTime: number, fx: FxPool, cb: TreeGiftDropCallback): void {
    tr.wobbleT = 0.45;
    const topY = tr.y - 52 * tr.scale;
    fx.spawnSnowPuff(tr.x, topY + 12, 10, 95);
    fx.spawnHearts(tr.x, topY, 2);

    if (simTime - tr.lastTapT < 2.2) {
      tr.tapCount += 1;
    } else {
      tr.tapCount = 1;
    }
    tr.lastTapT = simTime;

    if (tr.tapCount >= 3) {
      tr.tapCount = 0;
      fx.spawnAuroraRing(tr.x, topY);
      cb.onDropGift(tr.x - 14, topY + 10, -85, -180);
      cb.onDropGift(tr.x + 14, topY + 10, 85, -180);
      tr.giftCooldown = 1.2;
      return;
    }

    if (tr.giftCooldown <= 0) {
      tr.giftCooldown = 1.2;
      const dir = Math.random() < 0.5 ? -1 : 1;
      cb.onDropGift(tr.x + dir * 10, topY + 16, dir * (55 + Math.random() * 45), -150);
    }
  }

  step(dt: number, world: World, fx: FxPool, cb: TreeGiftDropCallback): void {
    if (!this.enabled) return;

    const posBlend = 1 - Math.pow(0.0005, dt);
    const scaleBlend = 1 - Math.pow(0.003, dt);

    for (const tr of this.trees) {
      if (tr.wobbleT > 0) tr.wobbleT = Math.max(0, tr.wobbleT - dt);
      if (tr.giftCooldown > 0) tr.giftCooldown = Math.max(0, tr.giftCooldown - dt);

      if (tr.burstTimer > 0) {
        tr.burstTimer -= dt;
        if (tr.burstTimer <= 0) {
          const topY = tr.y - 45 * tr.scale;
          fx.spawnAuroraRing(tr.x, topY);
          const styles = tr.hungStyles.slice(0, 4);
          tr.hungStyles.length = 0;
          tr.targetScale = tr.baseScale;
          for (let i = 0; i < Math.max(4, styles.length); i++) {
            const vx = -110 + i * 72 + (Math.random() - 0.5) * 20;
            cb.onDropGift(tr.x, topY, vx, -170 - Math.random() * 60, styles[i % styles.length] ?? i);
          }
        }
      }

      if (tr.state === "drag") {
        tr.rot *= 0.85;
        continue;
      }

      if (tr.state === "fall") {
        const prevY = tr.y;
        tr.vy += GRAVITY * dt;
        tr.x += tr.vx * dt;
        tr.y += tr.vy * dt;
        tr.rot += tr.vrot * dt;

        if (tr.x < 24) {
          tr.x = 24;
          tr.vx = Math.abs(tr.vx) * 0.4;
        } else if (tr.x > world.screenW - 24) {
          tr.x = world.screenW - 24;
          tr.vx = -Math.abs(tr.vx) * 0.4;
        }

        if (tr.vy > 0) {
          const hit = world.surfaceBelow(tr.x, prevY - 2);
          if (hit && tr.y >= hit.y) {
            tr.y = hit.pile.y + 1;
            tr.targetX = tr.x;
            tr.targetY = tr.y;
            tr.pileId = hit.pile.id;
            if (hit.pile.id === "bar") {
              const inset = 16;
              const usable = Math.max(20, hit.pile.w - inset * 2);
              tr.anchorFrac = Math.max(0, Math.min(1, (tr.x - (hit.pile.x + inset)) / usable));
              tr.baseScale = 0.85;
            } else if (hit.pile.kind === "window") {
              tr.windowOffsetX = tr.x - hit.pile.x;
              tr.baseScale = 0.8;
            } else {
              tr.anchorFrac = tr.x / Math.max(1, world.screenW);
              tr.baseScale = 1.0;
            }
            tr.targetScale = tr.baseScale * (1 + tr.hungStyles.length * 0.12);
            tr.state = "rest";
            tr.vx = 0;
            tr.vy = 0;
            tr.rot = 0;
            tr.vrot = 0;
            tr.wobbleT = 0.35;
            fx.spawnSnowPuff(tr.x, tr.y - 6, 8, 90);
            continue;
          }
        }
        if (tr.y > world.screenH + 30) {
          tr.y = world.screenH;
          tr.targetX = tr.x;
          tr.targetY = world.screenH;
          tr.pileId = "ground";
          tr.baseScale = 1.0;
          tr.targetScale = tr.baseScale * (1 + tr.hungStyles.length * 0.12);
          tr.state = "rest";
          tr.vx = 0;
          tr.vy = 0;
          tr.rot = 0;
        }
        continue;
      }

      // Smoothly interpolate position & scale
      tr.x += (tr.targetX - tr.x) * posBlend;
      tr.y += (tr.targetY - tr.y) * posBlend;
      tr.scale += (tr.targetScale - tr.scale) * scaleBlend;
      tr.rot *= Math.pow(0.001, dt);
    }
  }

  draw(ctx: CanvasRenderingContext2D, t: number): void {
    if (!this.enabled) return;
    for (const tr of this.trees) {
      drawChristmasTree(ctx, tr, t);
    }
  }
}

function barAnchorFracs(barW: number, screenW: number): [number, number] {
  // On full-width Windows/Linux taskbars, inset trees clear of Start button & System Tray/Clock
  return barW >= screenW * 0.92 ? [0.085, 0.915] : [0.035, 0.965];
}

function drawChristmasTree(ctx: CanvasRenderingContext2D, tr: ChristmasTree, t: number): void {
  const { warmGlow, contactShadow, treeSprite, giftSprites } = getSprites();
  const wobble = tr.wobbleT > 0 ? Math.sin(tr.wobbleT * 34) * 0.14 * (tr.wobbleT / 0.45) : 0;

  ctx.save();
  ctx.translate(tr.x, tr.y);
  // Soft feathered pre-baked ground shadow
  const sw = 48 * tr.scale;
  const sh = 11 * tr.scale;
  ctx.drawImage(contactShadow, -sw * 0.5, -sh * 0.35, sw, sh);

  ctx.rotate(tr.rot + wobble);
  ctx.scale(tr.scale, tr.scale);

  // Pre-baked hi-DPI storybook pine tree in wooden barrel planter (1 drawImage!)
  ctx.drawImage(treeSprite, -40, -102, 80, 110);

  // Twinkling ornament bulbs with pre-baked soft warm halo!
  const bulbs: [number, number, string][] = [
    [-13, -21, "#ff4d57"],
    [6, -25, "#ffd854"],
    [16, -18, "#ff9f38"],
    [-9, -38, "#ffd854"],
    [9, -43, "#ff4d57"],
    [0, -57, "#fff0a8"],
  ];
  for (let i = 0; i < bulbs.length; i++) {
    const [bx, by, col] = bulbs[i];
    const glow = 0.45 + 0.55 * (0.5 + 0.5 * Math.sin(t * 3.2 + tr.phase + i * 1.1));
    ctx.save();
    ctx.globalAlpha = glow * 0.62;
    ctx.drawImage(warmGlow, bx - 7.5, by - 7.5, 15, 15);
    ctx.restore();
    ctx.fillStyle = col;
    ctx.strokeStyle = "#432a28";
    ctx.lineWidth = 0.85;
    ctx.beginPath();
    ctx.arc(bx, by, 2.7, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "rgba(255, 255, 255, 0.82)";
    ctx.beginPath();
    ctx.arc(bx - 0.75, by - 0.75, 0.85, 0, Math.PI * 2);
    ctx.fill();
  }

  // Hung mini gift boxes on branches (stamped from pre-baked giftSprites!)
  for (let i = 0; i < tr.hungStyles.length; i++) {
    const [hx, hy] = HUNG_SLOTS[i % HUNG_SLOTS.length];
    const gs = giftSprites[tr.hungStyles[i] % giftSprites.length];
    ctx.drawImage(gs, hx - 7.5, hy - 8.5, 15, 15);
  }

  // Radiant double-halo golden 5-point star on top
  const starPulse = 1 + Math.sin(t * 3.4 + tr.phase) * 0.12;
  ctx.save();
  ctx.translate(0, -79);
  ctx.scale(starPulse, starPulse);
  ctx.drawImage(warmGlow, -15, -15, 30, 30);
  ctx.fillStyle = "#ffd942";
  ctx.strokeStyle = "#6e471a";
  ctx.lineWidth = 1.15;
  ctx.lineJoin = "round";
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = (i * Math.PI) / 5 - Math.PI / 2;
    const r = i % 2 === 0 ? 7.6 : 3.5;
    if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  ctx.restore();
}
