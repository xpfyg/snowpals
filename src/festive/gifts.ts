import type { Critter } from "../critters/base.ts";
import type { CritterDirector } from "../critters/director.ts";
import { INITIAL_CRITTER_COUNT } from "../critters/director.ts";
import type { FxPool } from "../fx.ts";
import type { SnowballManager } from "../snowball.ts";
import { getSprites } from "../sprites.ts";
import type { World } from "../world.ts";
import type { PropCardManager } from "./cards.ts";
import type { ChristmasTreeManager } from "./trees.ts";

export type GiftState = "parachute" | "fall" | "landed";

export interface GiftBox {
  id: number;
  x: number;
  y: number; // center y
  vx: number;
  vy: number;
  rot: number;
  vrot: number;
  style: number; // 0..3
  state: GiftState;
  pileId: string | null;
  landedAge: number;
  phase: number;
}

interface FloatingPrize {
  x: number;
  y: number;
  kind: number; // 0=teddy, 1=candy cane, 2=star, 3=bell, 4=cocoa, 5=cookie, 6=sled, 7=sparkler
  age: number;
  life: number;
}

const GRAVITY = 880;
const HALF_H = 10;
const MAX_GIFTS = 5;

export class GiftManager {
  gifts: GiftBox[] = [];
  prizes: FloatingPrize[] = [];
  private nextId = 1;
  private bonusCounter = 0;

  clear(): void {
    this.gifts.length = 0;
    this.prizes.length = 0;
  }

  spawnParachuteGift(x: number, y: number, style?: number): GiftBox {
    if (this.gifts.length >= MAX_GIFTS) this.gifts.shift();
    const g: GiftBox = {
      id: this.nextId++,
      x,
      y,
      vx: 0,
      vy: 90,
      rot: 0,
      vrot: 0,
      style: style ?? Math.floor(Math.random() * 4),
      state: "parachute",
      pileId: null,
      landedAge: 0,
      phase: Math.random() * Math.PI * 2,
    };
    this.gifts.push(g);
    return g;
  }

  spawnTossedGift(x: number, y: number, vx: number, vy: number, style?: number): GiftBox {
    if (this.gifts.length >= MAX_GIFTS) this.gifts.shift();
    const g: GiftBox = {
      id: this.nextId++,
      x,
      y,
      vx,
      vy,
      rot: 0,
      vrot: (Math.random() - 0.5) * 6,
      style: style ?? Math.floor(Math.random() * 4),
      state: "fall",
      pileId: null,
      landedAge: 0,
      phase: Math.random() * Math.PI * 2,
    };
    this.gifts.push(g);
    return g;
  }

  shakePile(pileId: string): void {
    for (const g of this.gifts) {
      if (g.state === "landed" && g.pileId === pileId) {
        g.state = "fall";
        g.pileId = null;
        g.vx = (Math.random() - 0.5) * 110;
        g.vy = -120 - Math.random() * 60;
        g.vrot = (Math.random() - 0.5) * 5;
      }
    }
  }

  hitTest(x: number, y: number): GiftBox | null {
    for (let i = this.gifts.length - 1; i >= 0; i--) {
      const g = this.gifts[i];
      const dx = x - g.x;
      const dy = y - g.y;
      if (dx * dx + dy * dy <= 19 * 19) return g;
    }
    return null;
  }

  /**
   * Unbox a gift box!
   * - When prop cards mode is ON (`cards.enabled`), grants interactive Prop Card(s) into the hand.
   * - When prop cards mode is OFF (default), unwrapping directly triggers a festive prop interaction
   *   on the unwrapping critter / nearby critters!
   */
  openGift(
    g: GiftBox,
    world: World,
    director: CritterDirector,
    trees: ChristmasTreeManager,
    fx: FxPool,
    crittersEnabled: boolean,
    cards?: PropCardManager,
    snowballs?: SnowballManager,
    opener?: Critter | null,
  ): "critter" | "bonus" {
    const idx = this.gifts.findIndex((o) => o.id === g.id);
    if (idx !== -1) this.gifts.splice(idx, 1);

    fx.spawnFirework(g.x, g.y - 8, 16);
    fx.spawnHearts(g.x, g.y - 12, 3);

    const useCardHand = Boolean(cards && cards.enabled);
    if (useCardHand) {
      cards!.grantCard(undefined, g.x, g.y - 10);
    }

    if (crittersEnabled) {
      const belowBase = director.critters.length < INITIAL_CRITTER_COUNT;
      const critterChance = useCardHand ? 0.55 : 0.35;
      if (belowBase || Math.random() < critterChance) {
        const spawned = director.spawnUnboxedCritter(g.x, g.y, g.pileId, fx);
        if (spawned) {
          return "critter";
        }
      }
    }

    if (useCardHand && Math.random() < 0.5) {
      cards!.grantCard(undefined, g.x + 12, g.y - 14);
    }

    this.prizes.push({
      x: g.x,
      y: g.y - 6,
      kind: Math.floor(Math.random() * 8),
      age: 0,
      life: 1.35,
    });

    if (!useCardHand && cards && snowballs) {
      if (Math.random() < 0.82) {
        cards.triggerDirectInteraction(opener ?? null, g.x, g.y, world, director, snowballs, fx);
        return "bonus";
      }
      const tr = trees.nearestTree(g.x, g.y);
      if (tr) {
        trees.hangGift(tr, g.style, fx);
      } else {
        cards.triggerDirectInteraction(opener ?? null, g.x, g.y, world, director, snowballs, fx);
      }
      return "bonus";
    }

    const roll = this.bonusCounter++ % 3;
    if (roll === 0) {
      // 1. Red-Gold Snowball Cannon volley!
      const dir: 1 | -1 = g.x < world.screenW * 0.5 ? 1 : -1;
      director.spawnCannon(g.x, g.y + HALF_H, g.pileId, dir, world, fx);
    } else if (roll === 1) {
      // 2. Carnival firework + all critters cheer jump!
      fx.spawnFirework(g.x, g.y - 46, 26);
      director.cheerJumpAll(fx);
    } else {
      // 3. Hang ornament on nearest Christmas tree (grows tree -> bursts at 6!)
      const tr = trees.nearestTree(g.x, g.y);
      if (tr) {
        trees.hangGift(tr, g.style, fx);
      } else {
        fx.spawnFirework(g.x, g.y - 46, 22);
      }
    }
    return "bonus";
  }

  step(
    dt: number,
    simTime: number,
    world: World,
    director: CritterDirector,
    trees: ChristmasTreeManager,
    fx: FxPool,
    crittersEnabled: boolean,
    cards?: PropCardManager,
    snowballs?: SnowballManager,
  ): void {
    // Update floating prizes
    for (let i = this.prizes.length - 1; i >= 0; i--) {
      const pr = this.prizes[i];
      pr.age += dt;
      pr.y -= 32 * dt;
      if (pr.age >= pr.life) this.prizes.splice(i, 1);
    }

    // Update gift boxes
    for (let i = this.gifts.length - 1; i >= 0; i--) {
      const g = this.gifts[i];
      if (g.state === "parachute") {
        const prevY = g.y;
        g.vx = Math.sin(simTime * 3.0 + g.phase) * 32;
        g.vy = 92;
        g.x = Math.max(24, Math.min(world.screenW - 24, g.x + g.vx * dt));
        g.y += g.vy * dt;
        g.rot = Math.sin(simTime * 3.0 + g.phase) * 0.14;

        const hit = world.surfaceBelow(g.x, prevY + HALF_H - 2);
        if (hit && g.y + HALF_H >= hit.y) {
          g.y = hit.y - HALF_H + 1;
          g.pileId = hit.pile.id;
          g.state = "landed";
          g.vx = 0;
          g.vy = 0;
          g.rot = 0;
          fx.spawnSnowPuff(g.x, hit.y - 2, 6, 70);
        } else if (g.y > world.screenH + 40) {
          this.gifts.splice(i, 1);
        }
        continue;
      }

      if (g.state === "fall") {
        const prevY = g.y;
        g.vy += GRAVITY * dt;
        g.x += g.vx * dt;
        g.y += g.vy * dt;
        g.rot += g.vrot * dt;

        if (g.x < 18) {
          g.x = 18;
          g.vx = Math.abs(g.vx) * 0.5;
        } else if (g.x > world.screenW - 18) {
          g.x = world.screenW - 18;
          g.vx = -Math.abs(g.vx) * 0.5;
        }

        if (g.vy > 0) {
          const hit = world.surfaceBelow(g.x, prevY + HALF_H - 2);
          if (hit && g.y + HALF_H >= hit.y) {
            g.y = hit.y - HALF_H + 1;
            g.pileId = hit.pile.id;
            g.state = "landed";
            g.vx = 0;
            g.vy = 0;
            g.rot = 0;
            fx.spawnSnowPuff(g.x, hit.y - 2, 6, 70);
          }
        }
        if (g.y > world.screenH + 50) {
          this.gifts.splice(i, 1);
        }
        continue;
      }

      // Landed gift box
      const pile = g.pileId ? world.pileAt(g.pileId) : undefined;
      if (!pile || !pile.containsX(g.x) || pile.isOccludedAt(g.x)) {
        g.state = "fall";
        g.pileId = null;
        continue;
      }
      g.y = pile.surfaceY(g.x) - HALF_H + 1;
      g.landedAge += dt;

      // Critters excitedly run over and unwrap landed gifts (4.2s when direct mode, 9.0s when prop cards enabled)
      const autoOpenDelay = cards && cards.enabled ? 9.0 : 4.2;
      if (g.landedAge > autoOpenDelay && crittersEnabled) {
        const helper = director.critters.find(
          (c) =>
            (c.state === "idle" || c.state === "stroll") &&
            c.pileId === g.pileId &&
            Math.abs(c.x - g.x) < 260,
        );
        if (helper) {
          const dx = g.x - helper.x;
          if (Math.abs(dx) < 20) {
            helper.squash = -0.22;
            this.openGift(g, world, director, trees, fx, crittersEnabled, cards, snowballs, helper);
            continue;
          } else {
            helper.state = "stroll";
            helper.dir = dx >= 0 ? 1 : -1;
            helper.vx = helper.dir * 68;
            helper.x += helper.dir * 32 * dt;
            helper.walkPhase += dt * 14;
          }
        }
      }
    }
  }

  draw(ctx: CanvasRenderingContext2D, t: number): void {
    for (const g of this.gifts) {
      drawGiftBox(ctx, g, t);
    }
    for (const pr of this.prizes) {
      drawFloatingPrize(ctx, pr, t);
    }
  }
}

function drawGiftBox(ctx: CanvasRenderingContext2D, g: GiftBox, t: number): void {
  const { warmGlow, contactShadow, giftSprites, parachuteDome } = getSprites();
  const bounce = g.state === "landed" ? Math.abs(Math.sin(t * 4.5 + g.phase)) * 2.2 : 0;

  ctx.save();
  ctx.translate(g.x, g.y - bounce);
  ctx.rotate(g.rot);

  // Cute striped scalloped mini-parachute while drifting down (pre-baked!)
  if (g.state === "parachute") {
    ctx.strokeStyle = "rgba(120, 88, 68, 0.78)";
    ctx.lineWidth = 1.0;
    ctx.beginPath();
    ctx.moveTo(-5, -HALF_H);
    ctx.lineTo(-11, -HALF_H - 13);
    ctx.moveTo(5, -HALF_H);
    ctx.lineTo(11, -HALF_H - 13);
    ctx.stroke();

    ctx.drawImage(parachuteDome, -14.4, -HALF_H - 13 - 17.3, 28.8, 20.2);
  }

  // Soft contact shadow & golden aura on landed clickable gift boxes
  if (g.state === "landed") {
    ctx.drawImage(contactShadow, -14, HALF_H - 3.5 + bounce, 28, 7);
    const pulse = 0.55 + 0.3 * Math.sin(t * 5 + g.phase);
    ctx.save();
    ctx.globalAlpha = pulse;
    ctx.drawImage(warmGlow, -18, -18, 36, 36);
    ctx.restore();
  }

  // Pre-baked hi-DPI storybook gift box!
  const sprite = giftSprites[g.style % giftSprites.length];
  ctx.drawImage(sprite, -16, -18, 32, 32);

  ctx.restore();
}

function drawFloatingPrize(ctx: CanvasRenderingContext2D, pr: FloatingPrize, t: number): void {
  const alpha = pr.age > pr.life - 0.35 ? Math.max(0, (pr.life - pr.age) / 0.35) : 1;
  const wig = Math.sin(t * 12) * 0.15;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(pr.x, pr.y);
  ctx.rotate(wig);

  // Warm glow
  ctx.fillStyle = "rgba(255, 226, 110, 0.38)";
  ctx.beginPath();
  ctx.arc(0, 0, 12, 0, Math.PI * 2);
  ctx.fill();

  const k = pr.kind % 8;
  if (k === 0) {
    // Mini Teddy Bear
    ctx.fillStyle = "#9e6234";
    ctx.beginPath();
    ctx.arc(0, 0, 5.8, 0, Math.PI * 2);
    ctx.arc(-4.5, -5.2, 2.3, 0, Math.PI * 2);
    ctx.arc(4.5, -5.2, 2.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#f0d2a8";
    ctx.beginPath();
    ctx.ellipse(0, 1, 3.2, 2.4, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (k === 1) {
    // Candy Cane
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 3.2;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(-1, 7);
    ctx.lineTo(-1, -3);
    ctx.arc(2.2, -3, 3.2, Math.PI, 0, false);
    ctx.stroke();
    ctx.strokeStyle = "#e63946";
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-2.5, 4);
    ctx.lineTo(0.5, 2);
    ctx.moveTo(-2.5, -1);
    ctx.lineTo(0.5, -3);
    ctx.stroke();
  } else if (k === 2) {
    // Golden Star
    ctx.fillStyle = "#ffd638";
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = (i * Math.PI) / 5 - Math.PI / 2;
      const r = i % 2 === 0 ? 8 : 3.5;
      if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
      else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    ctx.closePath();
    ctx.fill();
  } else if (k === 3) {
    // Golden Christmas Bell
    ctx.fillStyle = "#ffd13b";
    ctx.beginPath();
    ctx.moveTo(-6, 4);
    ctx.quadraticCurveTo(-5, -5, 0, -6);
    ctx.quadraticCurveTo(5, -5, 6, 4);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "#e63946";
    ctx.beginPath();
    ctx.arc(0, 5.5, 2, 0, Math.PI * 2);
    ctx.fill();
  } else if (k === 4) {
    // Hot Cocoa Mug
    ctx.fillStyle = "#e03e4b";
    ctx.beginPath();
    ctx.roundRect(-5.5, -4, 11, 10, 2.5);
    ctx.fill();
    ctx.fillStyle = "#fff8ef";
    ctx.beginPath();
    ctx.ellipse(0, -4, 5, 2, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (k === 5) {
    // Gingerbread Star Cookie
    ctx.fillStyle = "#c97b36";
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = (i * Math.PI) / 5 - Math.PI / 2;
      const r = i % 2 === 0 ? 7.5 : 3.6;
      if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
      else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    ctx.closePath();
    ctx.fill();
  } else if (k === 6) {
    // Mini Red Sled
    ctx.strokeStyle = "#f2c14e";
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(-8, 4);
    ctx.lineTo(6, 4);
    ctx.quadraticCurveTo(9, 4, 9, 0);
    ctx.stroke();
    ctx.fillStyle = "#d93843";
    ctx.fillRect(-7, -1, 13, 3.2);
  } else {
    // Golden Sparkler Wand
    ctx.strokeStyle = "#8a684a";
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-5, 7);
    ctx.lineTo(2, -2);
    ctx.stroke();
    ctx.fillStyle = "#ffe066";
    ctx.beginPath();
    ctx.arc(2, -2, 4, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}
