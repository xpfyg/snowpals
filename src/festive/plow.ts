import type { CritterDirector } from "../critters/director.ts";
import type { FxPool } from "../fx.ts";
import type { SnowballManager } from "../snowball.ts";
import { getSprites } from "../sprites.ts";
import type { World } from "../world.ts";

export interface ActivePlow {
  pileId: string;
  x: number;
  y: number;
  prevFrontX: number;
  endX: number;
  speed: number; // negative (right -> left)
  scale: number;
  style: number; // 0=classic yellow, 1=santa red, 2=gingerbread, 3=ice crystal
  waveMass: number;
  tumbling: boolean;
  tumbleT: number;
  vx: number;
  vy: number;
  rot: number;
}

interface PlowPalette {
  body: string;
  trim: string;
  bed: string;
  beacon: string;
  glass: string;
  blade: string;
  bladeEdge: string;
}

const PALETTES: PlowPalette[] = [
  // 0: 经典工程黄
  {
    body: "#f7c224",
    trim: "#d99914",
    bed: "#2b2f38",
    beacon: "#ff7314",
    glass: "#a8d6fa",
    blade: "#c2ccd9",
    bladeEdge: "#848e9e",
  },
  // 1: 圣诞红礼盒快车
  {
    body: "#dc2933",
    trim: "#f5c73d",
    bed: "#248a4d",
    beacon: "#ffdc47",
    glass: "#b8e6ff",
    blade: "#f0cc5c",
    bladeEdge: "#b88524",
  },
  // 2: 姜饼糖果车
  {
    body: "#bd7038",
    trim: "#fcf7f0",
    bed: "#e63847",
    beacon: "#ff759e",
    glass: "#c2ebfa",
    blade: "#faf2eb",
    bladeEdge: "#e03847",
  },
  // 3: 冰晶雪橇铲
  {
    body: "#52b8f5",
    trim: "#dbf5ff",
    bed: "#337acc",
    beacon: "#adf0ff",
    glass: "#e6faff",
    blade: "#d1f0ff",
    bladeEdge: "#6bb8eb",
  },
];

export class SnowplowManager {
  plows: ActivePlow[] = [];
  private styleCursor = 1; // start with Santa Red!
  private autoCooldown = 60;
  private enabled = true;

  setEnabled(on: boolean): void {
    this.enabled = on;
    if (!on) this.plows.length = 0;
  }

  clear(): void {
    this.plows.length = 0;
  }

  dispatch(world: World, fx: FxPool, force = false): void {
    if (this.plows.length > 0) return;

    const style = this.styleCursor % 4;
    this.styleCursor++;

    for (const pile of world.getAllPiles()) {
      // Skip completely occluded piles (e.g. ground behind a full-width Windows taskbar)
      if (!pile.occ.some((o) => o === 0)) continue;

      const hasSnow = pile.totalSnow() > pile.count * 0.6;
      const alwaysRun = force && (pile.kind === "ground" || pile.kind === "bar");
      if (!hasSnow && !alwaysRun) continue;

      const fullSpan =
        pile.kind === "ground" || (pile.x <= 4 && pile.x + pile.w >= world.screenW - 4);
      const scale = pile.kind === "ground" ? 1.0 : pile.kind === "bar" ? 0.78 : 0.65;
      const startX = fullSpan
        ? pile.x + pile.w + 68 * scale
        : pile.x + Math.max(24, pile.w - 18 * scale);
      const endX = fullSpan ? pile.x - 78 * scale : pile.x + 6 * scale;
      const dist = Math.abs(startX - endX);
      const dur = Math.max(2.0, Math.min(7.5, (dist / Math.max(1, world.screenW)) * 7.5));
      const speed = (endX - startX) / dur;
      const frontOffset = 38 * scale;

      const prevFrontX = fullSpan ? startX - frontOffset : pile.x + pile.w;

      this.plows.push({
        pileId: pile.id,
        x: startX,
        y: pile.y,
        prevFrontX,
        endX,
        speed,
        scale,
        style,
        waveMass: 0,
        tumbling: false,
        tumbleT: 0,
        vx: 0,
        vy: 0,
        rot: 0,
      });

      if (!fullSpan) {
        fx.spawnSnowPuff(startX, pile.y - 10, 6, 70);
      }
    }

    this.autoCooldown = 90;
  }

  step(
    dt: number,
    world: World,
    snowballs: SnowballManager,
    director: CritterDirector,
    fx: FxPool,
  ): void {
    // Auto-dispatch when snow fullness exceeds 72% on bar or ground
    if (this.enabled && this.plows.length === 0) {
      this.autoCooldown -= dt;
      if (this.autoCooldown <= 0) {
        const bar = world.pileAt("bar");
        const ground = world.pileAt("ground");
        const barFull = bar ? bar.avgHeight(bar.x, bar.x + bar.w) / bar.max : 0;
        const groundFull = ground ? ground.avgHeight(ground.x, ground.x + ground.w) / ground.max : 0;
        if (barFull > 0.72 || groundFull > 0.72) {
          this.dispatch(world, fx, false);
        } else {
          this.autoCooldown = 12;
        }
      }
    }

    for (let i = this.plows.length - 1; i >= 0; i--) {
      const p = this.plows[i];

      if (p.tumbling) {
        p.tumbleT += dt;
        p.vy += 900 * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.rot -= 2.2 * dt;
        if (p.tumbleT >= 0.72) {
          this.plows.splice(i, 1);
        }
        continue;
      }

      const pile = world.pileAt(p.pileId);
      if (!pile) {
        this.plows.splice(i, 1);
        continue;
      }

      p.x += p.speed * dt;
      p.y = pile.y;
      const frontOffset = 38 * p.scale;
      const frontX = p.x - frontOffset;

      // Clear snow columns swept between prevFrontX and frontX
      const lo = Math.min(p.prevFrontX, frontX);
      const hi = Math.max(p.prevFrontX, frontX);
      let gathered = 0;
      for (let c = 0; c < pile.count; c++) {
        const cx = pile.colX(c);
        if (cx >= lo && cx <= hi && !pile.occ[c] && pile.h[c] > 0.3) {
          gathered += pile.h[c];
          pile.h[c] = 0;
        }
      }
      if (gathered > 1) {
        fx.spawnSnowPuff(frontX, pile.y - 6, Math.min(6, Math.ceil(gathered / 6)), 145);
      }

      // Poof resting snowballs in the plow's path
      for (let bi = snowballs.balls.length - 1; bi >= 0; bi--) {
        const b = snowballs.balls[bi];
        if (b.state === "rest" && b.pileId === pile.id && b.x >= lo - 6 && b.x <= hi + 6) {
          fx.spawnSnowPuff(b.x, b.y, 10, 140);
          snowballs.balls.splice(bi, 1);
        }
      }

      // Critter dodge: critters ahead of the plow hop playfully over it!
      for (const cr of director.critters) {
        if (
          cr.pileId === pile.id &&
          cr.state !== "dragged" &&
          cr.state !== "falling" &&
          cr.state !== "ladder" &&
          cr.x <= p.x + 8 &&
          cr.x >= frontX - 44
        ) {
          cr.state = "falling";
          cr.pileId = null;
          cr.vy = -350;
          cr.vx = 45;
          cr.squash = -0.22;
          fx.spawnSparkles(cr.x, cr.y - 22, 4);
        }
      }

      p.prevFrontX = frontX;
      p.waveMass = Math.max(0, Math.min(30, p.waveMass * (1 - dt * 1.4) + gathered * 0.28));

      // Reached left edge!
      if (p.x <= p.endX) {
        const fullSpan =
          pile.kind === "ground" || (pile.x <= 4 && pile.x + pile.w >= world.screenW - 4);
        if (fullSpan) {
          this.plows.splice(i, 1);
        } else {
          // Waterfall snow cascade + tumble off narrow Dock / window cliff edge!
          fx.spawnSnowPuff(pile.x - 4, pile.y - 4, 14, 130);
          p.tumbling = true;
          p.tumbleT = 0;
          p.vx = -85 * p.scale;
          p.vy = -30;
        }
      }
    }
  }

  draw(ctx: CanvasRenderingContext2D, t: number): void {
    for (const p of this.plows) {
      drawPlow(ctx, p, t);
    }
  }
}

function drawPlow(ctx: CanvasRenderingContext2D, p: ActivePlow, t: number): void {
  const { warmGlow, contactShadow } = getSprites();
  const pal = PALETTES[p.style % PALETTES.length];
  const alpha = p.tumbling ? Math.max(0, 1 - p.tumbleT / 0.72) : 1;
  const line = "#3d2c34";

  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(p.x, p.y);
  if (!p.tumbling) {
    ctx.drawImage(contactShadow, -38 * p.scale, -3 * p.scale, 76 * p.scale, 12 * p.scale);
  }
  ctx.rotate(p.rot);
  ctx.scale(-p.scale, p.scale);
  ctx.lineJoin = "round";
  ctx.lineCap = "round";

  // Soft warm headlight beam cone ahead of cab
  if (!p.tumbling) {
    ctx.fillStyle = "rgba(255, 240, 175, 0.24)";
    ctx.beginPath();
    ctx.moveTo(22, -14);
    ctx.lineTo(54, -22);
    ctx.lineTo(54, -4);
    ctx.closePath();
    ctx.fill();
  }

  // Pushed foamy white snow wave ahead of blade
  if (!p.tumbling && p.waveMass > 0.6) {
    const w = 18 + p.waveMass * 1.4;
    const h = 6 + p.waveMass * 0.7;
    ctx.fillStyle = "rgba(182, 210, 242, 0.9)";
    ctx.beginPath();
    ctx.moveTo(35, 1);
    ctx.quadraticCurveTo(35 + w * 0.25, -h * 1.15, 35 + w * 0.55, -h);
    ctx.quadraticCurveTo(35 + w * 0.85, -h * 0.5, 35 + w, 1);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "rgba(255, 253, 248, 0.96)";
    ctx.beginPath();
    ctx.moveTo(35, 0);
    ctx.quadraticCurveTo(35 + w * 0.25, -h * 1.05, 35 + w * 0.52, -h * 0.92);
    ctx.quadraticCurveTo(35 + w * 0.82, -h * 0.45, 35 + w - 2, 0);
    ctx.closePath();
    ctx.fill();
  }

  // Cute exhaust chimney + puffing smoke rings
  ctx.fillStyle = "#525b6b";
  ctx.strokeStyle = line;
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.roundRect(-8, -34, 3.6, 10, 1.6);
  ctx.fill();
  ctx.stroke();
  const puffPhase = (t * 2.5) % 1;
  ctx.fillStyle = `rgba(255, 255, 255, ${(1 - puffPhase) * 0.55})`;
  ctx.beginPath();
  ctx.arc(-6 - puffPhase * 10, -37 - puffPhase * 10, 2.5 + puffPhase * 3.5, 0, Math.PI * 2);
  ctx.fill();

  // Truck cargo bed with warm storybook outline
  ctx.fillStyle = pal.bed;
  ctx.strokeStyle = line;
  ctx.lineWidth = 1.45;
  ctx.beginPath();
  ctx.roundRect(-34, -22, 32, 14, 4);
  ctx.fill();
  ctx.stroke();

  // Cargo load
  if (p.style === 1) {
    ctx.fillStyle = "#249956";
    ctx.beginPath();
    ctx.roundRect(-30, -31, 11, 9, 1.8);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = pal.trim;
    ctx.fillRect(-25.5, -30.5, 2.2, 8);
    ctx.fillStyle = "#ffd64a";
    ctx.beginPath();
    ctx.roundRect(-17, -33, 12, 11, 1.8);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#dc2933";
    ctx.fillRect(-12, -32.5, 2.4, 10);
  } else {
    ctx.fillStyle = "#fffcf7";
    ctx.beginPath();
    ctx.ellipse(-18, -22, 13, 6.5, 0, Math.PI, 0);
    ctx.fill();
    ctx.stroke();
  }

  // Rounder toy-like chibi cab body + fluffy snow cap on roof
  ctx.fillStyle = pal.body;
  ctx.beginPath();
  ctx.roundRect(-4, -31, 27, 23, 6.5);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = "#fffdf9";
  ctx.beginPath();
  ctx.ellipse(9, -31, 11.2, 2.8, 0, Math.PI, 0);
  ctx.fill();
  ctx.stroke();

  // Trim stripe
  ctx.fillStyle = pal.trim;
  ctx.beginPath();
  ctx.roundRect(-33.5, -14, 56, 3.4, 1.5);
  ctx.fill();

  // Glossy windshield glass + cute peeking Santa-hatted mini elf driver!
  ctx.fillStyle = pal.glass;
  ctx.beginPath();
  ctx.roundRect(6, -27.5, 13.5, 10.5, 3.0);
  ctx.fill();
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(6, -27.5, 13.5, 10.5, 3.0);
  ctx.clip();
  // Mini elf driver head & jaunty red Santa cap peeking through cab glass
  ctx.fillStyle = "#ffe2c6";
  ctx.beginPath();
  ctx.arc(13.2, -20.5, 3.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#281b26";
  ctx.beginPath();
  ctx.arc(14.8, -21.0, 0.75, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#e2353d";
  ctx.beginPath();
  ctx.moveTo(9.8, -23.0);
  ctx.quadraticCurveTo(12.8, -28.0, 16.5, -23.0);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(9.8, -23.8, 6.8, 1.6);
  // Diagonal glass reflection
  ctx.fillStyle = "rgba(255, 255, 255, 0.42)";
  ctx.beginPath();
  ctx.moveTo(7.5, -26.8);
  ctx.lineTo(11.0, -26.8);
  ctx.lineTo(8.5, -18);
  ctx.lineTo(6.5, -18);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  ctx.strokeStyle = line;
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.roundRect(6, -27.5, 13.5, 10.5, 3.0);
  ctx.stroke();

  // Flashing roof beacon with warm glow
  const flash = 0.55 + 0.45 * Math.sin(t * 16);
  ctx.save();
  ctx.globalAlpha = alpha * flash * 0.75;
  ctx.drawImage(warmGlow, 8 - 11, -35 - 11, 22, 22);
  ctx.restore();
  ctx.fillStyle = pal.beacon;
  ctx.beginPath();
  ctx.roundRect(5, -36.5, 6, 5.2, 2.2);
  ctx.fill();
  ctx.stroke();

  // Plow mount arm + curved shaded blade
  ctx.strokeStyle = line;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(22, -11);
  ctx.lineTo(31, -8);
  ctx.stroke();

  ctx.fillStyle = pal.blade;
  ctx.strokeStyle = line;
  ctx.lineWidth = 1.45;
  ctx.beginPath();
  ctx.moveTo(30, -23);
  ctx.quadraticCurveTo(39, -11, 35, -1);
  ctx.lineTo(29, -1);
  ctx.quadraticCurveTo(32, -11, 26, -21);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Rotating chunky tires!
  const wheelRot = p.x * 0.14;
  for (const wx of [-22, 12]) {
    ctx.save();
    ctx.translate(wx, -6.5);
    ctx.fillStyle = "#262833";
    ctx.strokeStyle = line;
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.arc(0, 0, 6.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#d0d9e6";
    ctx.beginPath();
    ctx.arc(0, 0, 3.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.rotate(wheelRot);
    ctx.strokeStyle = "#48505e";
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(-2.8, 0);
    ctx.lineTo(2.8, 0);
    ctx.moveTo(0, -2.8);
    ctx.lineTo(0, 2.8);
    ctx.stroke();
    ctx.restore();
  }

  ctx.restore();
}
