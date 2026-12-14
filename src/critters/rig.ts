import { getSprites } from "../sprites.ts";
import type { Critter } from "./base.ts";

export type EyeMood = "normal" | "blink" | "happy" | "dizzy" | "starry";

/** Warm cocoa-plum storybook contour for fur/cloth characters (never harsh pure black). */
export const LINE_WARM = "#452f36";
/** Deep twilight-indigo storybook contour for snowy/white/icy characters (pops crisply on white windows!). */
export const LINE_COOL = "#2d3754";

export interface RigPose {
  scale: number;
  breathSquash: number;
  footL: { x: number; y: number };
  footR: { x: number; y: number };
  bodyY: number;
  bodyRot: number;
  headY: number;
  headRot: number;
  pawRot: number;
  tailRot: number;
  earRot: number;
  mood: EyeMood;
  openMouth: boolean;
}

export function computeRigPose(c: Critter, t: number): RigPose {
  const walking =
    c.state === "stroll" ||
    c.state === "ladder" ||
    c.state === "build" ||
    c.state === "roll_ball" ||
    c.state === "topple_snowman";
  const napping = c.state === "idle" && c.idleMode === "nap";
  const breathing = c.state === "idle" && c.idleMode === "breath";
  const emoting = c.state === "emote";

  const stride = walking ? Math.sin(c.walkPhase) : 0;
  const liftL = walking ? Math.max(0, Math.cos(c.walkPhase)) * 2.5 : 0;
  const liftR = walking ? Math.max(0, -Math.cos(c.walkPhase)) * 2.5 : 0;

  const breathSquash = walking
    ? Math.sin(c.walkPhase * 2) * 0.032
    : emoting && c.emoteKind === "stretch"
      ? -0.14 + Math.sin(t * 3.4) * 0.08
      : Math.sin(t * 2.6 + c.id) * 0.025;

  const bodyBob = walking
    ? Math.abs(Math.sin(c.walkPhase)) * 2.5
    : emoting && c.emoteKind === "stretch"
      ? 2.2
      : napping
        ? -1.2 + Math.sin(t * 2.1 + c.id) * 0.45
        : Math.sin(t * 2.6 + c.id) * 0.6;

  const bodyRot =
    c.state === "hit"
      ? -0.22
      : c.state === "roll_ball"
        ? 0.13 + Math.sin(c.walkPhase) * 0.04
        : emoting && c.emoteKind === "dance"
          ? Math.sin(t * 8.5 + c.id) * 0.16
          : walking
            ? Math.sin(c.walkPhase) * 0.085
            : napping
              ? 0.08
              : 0;

  const headBob = walking
    ? Math.abs(Math.sin(c.walkPhase - 0.6)) * 1.4
    : Math.sin(t * 2.6 + c.id - 0.45) * 0.42;

  let headRot = 0;
  if ((c.sleighOverhead && !walking && c.state !== "hit") || (emoting && c.emoteKind === "peek_sky")) {
    headRot = -0.24;
  } else if (c.hover) {
    headRot = 0.14 + Math.sin(t * 6) * 0.05;
  } else if (napping) {
    headRot = 0.15;
  } else if (walking) {
    headRot = Math.sin(c.walkPhase - 0.6) * 0.065;
  }

  let pawRot = 0.12;
  if (c.state === "roll_ball") {
    pawRot = -0.92 + Math.sin(c.walkPhase) * 0.18;
  } else if (c.state === "topple_snowman") {
    pawRot = -0.86 + Math.sin(c.walkPhase) * 0.24;
  } else if (c.activeProp && c.activeProp.kind !== "sled") {
    pawRot = -0.72 + Math.sin(t * 6 + c.id) * 0.1;
  } else if (emoting) {
    if (c.emoteKind === "stretch") pawRot = -1.15;
    else if (c.emoteKind === "juggle") pawRot = -0.88 + Math.sin(t * 16) * 0.36;
    else if (c.emoteKind === "dance") pawRot = -0.75 + Math.cos(t * 8.5 + c.id) * 0.35;
    else pawRot = -0.45;
  } else if (c.hover || c.sleighOverhead || c.state === "greet") {
    pawRot = -0.78 + Math.sin(t * 14 + c.id) * 0.38;
  } else if (breathing) {
    pawRot = -0.55 + Math.sin(t * 18) * 0.18;
  } else if (c.state === "fight" || c.state === "stockpile") {
    pawRot = -0.88 + Math.sin(t * 16) * 0.25;
  } else if (walking) {
    pawRot = -stride * 0.38;
  } else {
    pawRot = 0.1 + Math.sin(t * 2.8 + c.id) * 0.08;
  }

  const tailRot = Math.sin(t * (c.hover ? 14 : walking ? 9.5 : 4.0) + c.id) * 0.25;
  const earRot = walking
    ? Math.sin(c.walkPhase - 0.72) * 0.18
    : c.hover
      ? Math.sin(t * 10 + c.id) * 0.15
      : Math.sin(t * 2.4 + c.id) * 0.055;

  let mood: EyeMood = "normal";
  if (c.state === "hit") {
    mood = "dizzy";
  } else if (napping || c.isBlinking) {
    mood = "blink";
  } else if (c.sleighOverhead || (emoting && c.emoteKind === "peek_sky")) {
    mood = "starry";
  } else if (
    c.state === "greet" ||
    c.state === "build" ||
    c.state === "roll_ball" ||
    c.state === "topple_snowman" ||
    c.activeProp !== null ||
    (emoting && (c.emoteKind === "juggle" || c.emoteKind === "dance")) ||
    c.hover ||
    c.spinT > 0
  ) {
    mood = "happy";
  }

  const openMouth =
    c.state === "falling" ||
    c.state === "greet" ||
    c.sleighOverhead ||
    c.breathT > 0 ||
    (c.state === "fight" && c.fightWindup > 0);

  return {
    scale: 1.24,
    breathSquash,
    footL: { x: stride * 2.6, y: -liftL },
    footR: { x: -stride * 2.6, y: -liftR },
    bodyY: bodyBob,
    bodyRot,
    headY: headBob,
    headRot,
    pawRot,
    tailRot,
    earRot,
    mood,
    openMouth,
  };
}

/** Fill and stroke the current path with cohesive rounded storybook lineart. */
export function paintShape(
  ctx: CanvasRenderingContext2D,
  fill: string,
  stroke = LINE_WARM,
  lw = 1.35,
): void {
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.strokeStyle = stroke;
  ctx.lineWidth = lw;
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  ctx.stroke();
}

/** Soft feathered radial contact shadow stamped from pre-baked offscreen sprite. */
export function drawGroundShadow(ctx: CanvasRenderingContext2D, rx = 12): void {
  const { contactShadow } = getSprites();
  const w = rx * 2.25;
  const h = Math.max(5.5, rx * 0.56);
  ctx.drawImage(contactShadow, -w * 0.5, -h * 0.36, w, h);
}

/** Trace a pinchable 4-bezier pear-mochi head silhouette (fuller lower cheeks, soft crown & chin). */
export function traceMochiHead(ctx: CanvasRenderingContext2D, w = 11.4, h = 9.4): void {
  ctx.beginPath();
  ctx.moveTo(0, -h * 0.96);
  // Right crown -> chubby right lower cheek
  ctx.bezierCurveTo(w * 0.72, -h * 0.96, w * 1.08, -h * 0.22, w * 1.04, h * 0.26);
  // Right lower cheek -> soft cozy chin
  ctx.bezierCurveTo(w * 1.0, h * 0.78, w * 0.52, h * 0.9, 0, h * 0.9);
  // Chin -> chubby left lower cheek
  ctx.bezierCurveTo(-w * 0.52, h * 0.9, -w * 1.0, h * 0.78, -w * 1.04, h * 0.26);
  // Left lower cheek -> top crown
  ctx.bezierCurveTo(-w * 1.08, -h * 0.22, -w * 0.72, -h * 0.96, 0, -h * 0.96);
  ctx.closePath();
}

export interface MochiHeadOptions {
  w?: number;
  h?: number;
  fill: string;
  shade?: string;
  stroke?: string;
  highlight?: boolean;
}

/** Draw a cel-shaded, contour-outlined squishy mochi head. */
export function drawMochiHead(ctx: CanvasRenderingContext2D, opts: MochiHeadOptions): void {
  const w = opts.w ?? 11.4;
  const h = opts.h ?? 9.4;
  const stroke = opts.stroke ?? LINE_WARM;

  traceMochiHead(ctx, w, h);
  ctx.fillStyle = opts.fill;
  ctx.fill();

  // Subtle lower-cheek bounce shadow & top-left highlight clipped cleanly inside the head
  ctx.save();
  traceMochiHead(ctx, w, h);
  ctx.clip();

  if (opts.shade) {
    ctx.fillStyle = opts.shade;
    ctx.beginPath();
    ctx.ellipse(0, h * 0.76, w * 1.05, h * 0.42, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  if (opts.highlight !== false) {
    ctx.fillStyle = "rgba(255, 255, 255, 0.34)";
    ctx.beginPath();
    ctx.ellipse(-w * 0.28, -h * 0.52, w * 0.34, h * 0.16, -0.28, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  traceMochiHead(ctx, w, h);
  ctx.strokeStyle = stroke;
  ctx.lineWidth = 1.35;
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  ctx.stroke();
}

export interface BeanBodyOptions {
  w?: number;
  h?: number;
  y?: number;
  fill: string;
  bellyColor?: string;
  shade?: string;
  stroke?: string;
}

/** Draw a compact stubby A-line bean torso so the mochi head dominates (true baby-schema!). */
export function drawBeanBody(ctx: CanvasRenderingContext2D, opts: BeanBodyOptions): void {
  const w = opts.w ?? 9.2;
  const h = opts.h ?? 8.6;
  const y = opts.y ?? -10.5;
  const stroke = opts.stroke ?? LINE_WARM;

  const trace = (): void => {
    ctx.beginPath();
    ctx.moveTo(0, y - h);
    ctx.bezierCurveTo(w * 0.65, y - h, w * 0.96, y - h * 0.2, w * 1.02, y + h * 0.38);
    ctx.bezierCurveTo(w * 1.06, y + h * 0.88, w * 0.55, y + h * 0.98, 0, y + h * 0.98);
    ctx.bezierCurveTo(-w * 0.55, y + h * 0.98, -w * 1.06, y + h * 0.88, -w * 1.02, y + h * 0.38);
    ctx.bezierCurveTo(-w * 0.96, y - h * 0.2, -w * 0.65, y - h, 0, y - h);
    ctx.closePath();
  };

  trace();
  ctx.fillStyle = opts.fill;
  ctx.fill();

  ctx.save();
  trace();
  ctx.clip();
  if (opts.shade) {
    ctx.fillStyle = opts.shade;
    ctx.beginPath();
    ctx.ellipse(-w * 0.15, y + h * 0.8, w * 1.08, h * 0.45, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  if (opts.bellyColor) {
    ctx.fillStyle = opts.bellyColor;
    ctx.beginPath();
    ctx.ellipse(w * 0.16, y + h * 0.18, w * 0.62, h * 0.66, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  trace();
  ctx.strokeStyle = stroke;
  ctx.lineWidth = 1.35;
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  ctx.stroke();
}

export interface PlushEarOptions {
  x: number;
  y: number;
  w?: number;
  h?: number;
  rot?: number;
  fill: string;
  inner?: string;
  tipColor?: string;
  stroke?: string;
}

/** Draw a plump rounded-bezier animal ear (zero harsh straight triangles!). */
export function drawPlushEar(ctx: CanvasRenderingContext2D, opts: PlushEarOptions): void {
  const w = opts.w ?? 4.2;
  const h = opts.h ?? 7.4;
  const stroke = opts.stroke ?? LINE_WARM;

  ctx.save();
  ctx.translate(opts.x, opts.y);
  ctx.rotate(opts.rot ?? 0);

  const trace = (): void => {
    ctx.beginPath();
    ctx.moveTo(-w, 1.5);
    ctx.quadraticCurveTo(-w * 0.95, -h * 0.65, 0, -h);
    ctx.quadraticCurveTo(w * 0.95, -h * 0.65, w, 1.5);
    ctx.quadraticCurveTo(0, 2.8, -w, 1.5);
    ctx.closePath();
  };

  trace();
  ctx.fillStyle = opts.fill;
  ctx.fill();

  ctx.save();
  trace();
  ctx.clip();
  if (opts.tipColor) {
    ctx.fillStyle = opts.tipColor;
    ctx.fillRect(-w * 1.2, -h * 1.1, w * 2.4, h * 0.46);
  }
  if (opts.inner) {
    ctx.fillStyle = opts.inner;
    ctx.beginPath();
    ctx.moveTo(-w * 0.5, 1.2);
    ctx.quadraticCurveTo(-w * 0.48, -h * 0.4, 0, -h * 0.62);
    ctx.quadraticCurveTo(w * 0.48, -h * 0.4, w * 0.5, 1.2);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  trace();
  ctx.strokeStyle = stroke;
  ctx.lineWidth = 1.3;
  ctx.lineJoin = "round";
  ctx.stroke();
  ctx.restore();
}

export interface KnitScarfOptions {
  y?: number;
  w?: number;
  color: string;
  stripeColor?: string;
  stroke?: string;
  tailSwing?: number;
}

/** Draw a snug curved ribbed knit scarf tucked into the neck crease with a fluttering tail. */
export function drawKnitScarf(ctx: CanvasRenderingContext2D, opts: KnitScarfOptions): void {
  const y = opts.y ?? -16.8;
  const w = opts.w ?? 8.2;
  const stroke = opts.stroke ?? LINE_WARM;

  // Fluttering scarf tail tucked on the left side
  ctx.save();
  ctx.translate(-w * 0.52, y + 1.5);
  ctx.rotate(0.16 + (opts.tailSwing ?? 0));
  ctx.beginPath();
  ctx.roundRect(-2.2, 0, 4.4, 7.6, 2.0);
  paintShape(ctx, opts.color, stroke, 1.25);
  if (opts.stripeColor) {
    ctx.fillStyle = opts.stripeColor;
    ctx.fillRect(-1.5, 4.0, 3.0, 1.7);
  }
  ctx.restore();

  // Curved neck wrap hugging the chin
  ctx.beginPath();
  ctx.moveTo(-w, y - 0.8);
  ctx.quadraticCurveTo(0, y + 1.2, w, y - 0.8);
  ctx.quadraticCurveTo(w + 1.0, y + 1.4, w - 0.4, y + 3.2);
  ctx.quadraticCurveTo(0, y + 5.2, -(w - 0.4), y + 3.2);
  ctx.quadraticCurveTo(-w - 1.0, y + 1.4, -w, y - 0.8);
  ctx.closePath();
  paintShape(ctx, opts.color, stroke, 1.25);

  if (opts.stripeColor) {
    ctx.strokeStyle = opts.stripeColor;
    ctx.lineWidth = 1.2;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(-w * 0.45, y + 0.8);
    ctx.lineTo(-w * 0.45, y + 2.9);
    ctx.moveTo(w * 0.15, y + 1.1);
    ctx.lineTo(w * 0.15, y + 3.2);
    ctx.moveTo(w * 0.62, y + 0.7);
    ctx.lineTo(w * 0.62, y + 2.7);
    ctx.stroke();
  }
}

export interface FaceOptions {
  cx?: number;
  cy?: number;
  spread?: number;
  mood: EyeMood;
  eyeColor?: string;
  irisGlow?: string;
  muzzle?: "w" | "smile" | "o" | "blep" | "none";
  noseColor?: string;
  noseY?: number;
  eyeRx?: number;
  eyeRy?: number;
  showBrows?: boolean;
}

/**
 * Draw an expressive low-set baby-schema 3/4 chibi face with airbrushed watercolor blush,
 * layered espresso-berry eyes, and nestled nose/mouth.
 */
export function drawChibiFace(ctx: CanvasRenderingContext2D, opts: FaceOptions): void {
  const { blushGlow } = getSprites();
  const cx = opts.cx ?? 2.2;
  const cy = opts.cy ?? 1.2;
  const sp = opts.spread ?? 4.1;
  const eyeCol = opts.eyeColor ?? "#281b26";
  const irisGlow = opts.irisGlow ?? "rgba(255, 192, 155, 0.36)";
  const rx = opts.eyeRx ?? 1.95;
  const ry = opts.eyeRy ?? 2.15;

  const lx = cx - sp;
  const rxPos = cx + sp;

  // Airbrushed watercolor coral-pink blush stamps under both outer cheeks
  ctx.drawImage(blushGlow, lx - 5.2, cy + 0.4, 7.2, 4.8);
  ctx.drawImage(blushGlow, rxPos - 2.0, cy + 0.4, 7.2, 4.8);

  // Cute kawaii blush slashes on extra-happy / starry moods
  if (opts.mood === "happy" || opts.mood === "starry") {
    ctx.strokeStyle = "rgba(235, 95, 130, 0.65)";
    ctx.lineWidth = 0.85;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(lx - 2.4, cy + 3.1);
    ctx.lineTo(lx - 1.6, cy + 2.1);
    ctx.moveTo(lx - 1.2, cy + 3.2);
    ctx.lineTo(lx - 0.4, cy + 2.2);
    ctx.moveTo(rxPos + 0.8, cy + 3.2);
    ctx.lineTo(rxPos + 1.6, cy + 2.2);
    ctx.moveTo(rxPos + 2.0, cy + 3.1);
    ctx.lineTo(rxPos + 2.8, cy + 2.1);
    ctx.stroke();
  }

  // Tiny expressive brow dots (subtle & endearing)
  if (opts.showBrows !== false && opts.mood !== "blink") {
    ctx.fillStyle = "rgba(69, 47, 54, 0.42)";
    const browY = opts.mood === "happy" || opts.mood === "starry" ? cy - ry - 1.7 : cy - ry - 1.3;
    ctx.beginPath();
    ctx.ellipse(lx + 0.2, browY, 1.15, 0.55, -0.15, 0, Math.PI * 2);
    ctx.ellipse(rxPos - 0.2, browY, 1.15, 0.55, 0.15, 0, Math.PI * 2);
    ctx.fill();
  }

  if (opts.mood === "dizzy") {
    ctx.strokeStyle = eyeCol;
    ctx.lineWidth = 1.55;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(lx - 1.7, cy - 1.4);
    ctx.lineTo(lx + 1.2, cy);
    ctx.lineTo(lx - 1.7, cy + 1.4);
    ctx.moveTo(rxPos + 1.7, cy - 1.4);
    ctx.lineTo(rxPos - 1.2, cy);
    ctx.lineTo(rxPos + 1.7, cy + 1.4);
    ctx.stroke();
  } else if (opts.mood === "happy") {
    ctx.strokeStyle = eyeCol;
    ctx.lineWidth = 1.65;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.arc(lx, cy + 0.8, 2.15, Math.PI * 1.12, Math.PI * 1.88);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(rxPos, cy + 0.8, 2.15, Math.PI * 1.12, Math.PI * 1.88);
    ctx.stroke();
  } else if (opts.mood === "blink") {
    ctx.strokeStyle = eyeCol;
    ctx.lineWidth = 1.45;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.arc(lx, cy - 0.4, 2.0, Math.PI * 0.14, Math.PI * 0.86);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(rxPos, cy - 0.4, 2.0, Math.PI * 0.14, Math.PI * 0.86);
    ctx.stroke();
  } else {
    for (const ex of [lx, rxPos]) {
      // Rich dark espresso-berry iris
      ctx.fillStyle = eyeCol;
      ctx.beginPath();
      ctx.ellipse(ex, cy, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();

      // Subtle thicker upper lash curve
      ctx.strokeStyle = eyeCol;
      ctx.lineWidth = 0.9;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.arc(ex, cy - 0.1, rx + 0.25, Math.PI * 1.15, Math.PI * 1.85);
      ctx.stroke();

      if (opts.mood === "starry") {
        ctx.fillStyle = "#ffe666";
        ctx.beginPath();
        ctx.moveTo(ex, cy - 1.8);
        ctx.lineTo(ex + 0.6, cy - 0.5);
        ctx.lineTo(ex + 1.8, cy);
        ctx.lineTo(ex + 0.6, cy + 0.5);
        ctx.lineTo(ex, cy + 1.8);
        ctx.lineTo(ex - 0.6, cy + 0.5);
        ctx.lineTo(ex - 1.8, cy);
        ctx.lineTo(ex - 0.6, cy - 0.5);
        ctx.closePath();
        ctx.fill();
      } else {
        // Warm soft lower iris crescent sheen
        ctx.fillStyle = irisGlow;
        ctx.beginPath();
        ctx.ellipse(ex, cy + ry * 0.42, rx * 0.62, ry * 0.34, 0, 0, Math.PI * 2);
        ctx.fill();

        // Big crisp upper-left oval catchlight + tiny lower-right reflection spark
        ctx.fillStyle = "#ffffff";
        ctx.beginPath();
        ctx.ellipse(ex - rx * 0.3, cy - ry * 0.34, rx * 0.44, ry * 0.38, -0.25, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(ex + rx * 0.32, cy + ry * 0.34, rx * 0.22, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  // Tiny nestled nose right between the lower half of the eyes!
  const ny = opts.noseY ?? cy + 0.65;
  if (opts.noseColor) {
    ctx.fillStyle = opts.noseColor;
    ctx.beginPath();
    ctx.ellipse(cx + 0.2, ny, 1.35, 0.95, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "rgba(255, 255, 255, 0.55)";
    ctx.beginPath();
    ctx.arc(cx - 0.25, ny - 0.25, 0.4, 0, Math.PI * 2);
    ctx.fill();
  }

  // Cozy nestled mouth
  const muzzle = opts.muzzle ?? "none";
  if (muzzle === "o") {
    ctx.fillStyle = "#ff7a96";
    ctx.strokeStyle = eyeCol;
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.ellipse(cx + 0.2, ny + 2.0, 1.45, 1.7, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else if (muzzle === "w" || muzzle === "blep") {
    if (muzzle === "blep") {
      ctx.fillStyle = "#ff829e";
      ctx.strokeStyle = eyeCol;
      ctx.lineWidth = 0.85;
      ctx.beginPath();
      ctx.ellipse(cx + 0.2, ny + 2.6, 1.35, 1.55, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.strokeStyle = eyeCol;
    ctx.lineWidth = 1.2;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(cx - 2.0, ny + 1.35);
    ctx.quadraticCurveTo(cx - 0.85, ny + 2.65, cx + 0.2, ny + 1.25);
    ctx.quadraticCurveTo(cx + 1.25, ny + 2.65, cx + 2.4, ny + 1.35);
    ctx.stroke();
  } else if (muzzle === "smile") {
    ctx.strokeStyle = eyeCol;
    ctx.lineWidth = 1.25;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.arc(cx + 0.2, ny + 0.6, 2.0, 0.16 * Math.PI, 0.84 * Math.PI);
    ctx.stroke();
  }
}

/** Draw warm breath mist, active handheld/ridden props, juggle snowballs, and emotion bubbles. */
export function drawCritterOverlays(ctx: CanvasRenderingContext2D, c: Critter, t: number): void {
  // 1. Mini snowball tossed playfully during "juggle" emote
  if (c.state === "emote" && c.emoteKind === "juggle") {
    const arc = Math.abs(Math.sin(t * 8 + c.id));
    const jx = c.x + c.dir * 10;
    const jy = c.y - 26 - arc * 16;
    ctx.save();
    ctx.fillStyle = "#ffffff";
    ctx.strokeStyle = LINE_COOL;
    ctx.lineWidth = 1.0;
    ctx.beginPath();
    ctx.arc(jx, jy, 3.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  // 2. Active prop accessories (sled, cocoa mug, gingerbread cookie, sparkler wand)
  if (c.activeProp) {
    ctx.save();
    if (c.activeProp.kind === "sled") {
      ctx.translate(c.x, c.y - 1);
      ctx.scale(c.dir, 1);
      // Curved gold runners
      ctx.strokeStyle = "#f2c14e";
      ctx.lineWidth = 2.0;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(-14, 1);
      ctx.lineTo(12, 1);
      ctx.quadraticCurveTo(17, 1, 18, -4.5);
      ctx.stroke();
      // Cozy red wooden sled deck
      ctx.fillStyle = "#d93843";
      ctx.strokeStyle = LINE_WARM;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.roundRect(-13, -4.5, 25, 3.8, 1.8);
      ctx.fill();
      ctx.stroke();
    } else if (c.activeProp.kind === "cocoa") {
      const mx = c.x + c.dir * 12;
      const my = c.y - 16;
      ctx.translate(mx, my);
      // Mug handle
      ctx.strokeStyle = LINE_WARM;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(c.dir * 4, 0, 2.6, -Math.PI * 0.5, Math.PI * 0.5, c.dir < 0);
      ctx.stroke();
      // Crimson ceramic mug
      ctx.fillStyle = "#e03e4b";
      ctx.strokeStyle = LINE_WARM;
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.roundRect(-4.2, -4, 8.4, 8.5, 2);
      ctx.fill();
      ctx.stroke();
      // Marshmallow cream top
      ctx.fillStyle = "#fff8ef";
      ctx.beginPath();
      ctx.ellipse(0, -4, 3.8, 1.6, 0, 0, Math.PI * 2);
      ctx.fill();
      // Gentle rising steam wisp
      ctx.strokeStyle = "rgba(255, 255, 255, 0.78)";
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      const sw = Math.sin(t * 5 + c.id) * 1.5;
      ctx.moveTo(0, -6);
      ctx.quadraticCurveTo(sw, -10, -sw * 0.6, -14);
      ctx.stroke();
    } else if (c.activeProp.kind === "cookie") {
      const kx = c.x + c.dir * 12;
      const ky = c.y - 16 + Math.sin(t * 10) * 1.1;
      ctx.translate(kx, ky);
      ctx.fillStyle = "#c97b36";
      ctx.strokeStyle = LINE_WARM;
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      for (let i = 0; i < 10; i++) {
        const a = (i * Math.PI) / 5 - Math.PI / 2;
        const r = i % 2 === 0 ? 5.6 : 2.8;
        if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
        else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "#fff6e5";
      ctx.beginPath();
      ctx.arc(0, 0, 1.4, 0, Math.PI * 2);
      ctx.fill();
    } else if (c.activeProp.kind === "sparkler") {
      const sx = c.x + c.dir * 11;
      const sy = c.y - 14;
      const tx = sx + c.dir * 5;
      const ty = sy - 13;
      ctx.strokeStyle = "#8a684a";
      ctx.lineWidth = 1.5;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(tx, ty);
      ctx.stroke();
      // Glowing 8-ray golden sparkler tip
      const pulse = 0.75 + 0.3 * Math.sin(t * 22 + c.id);
      ctx.translate(tx, ty);
      ctx.fillStyle = "rgba(255, 224, 110, 0.45)";
      ctx.beginPath();
      ctx.arc(0, 0, 6.5 * pulse, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#fff5b8";
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      for (let i = 0; i < 8; i++) {
        const a = (i * Math.PI) / 4 + t * 2.5;
        const r = (i % 2 === 0 ? 5.5 : 3.2) * pulse;
        ctx.moveTo(0, 0);
        ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      ctx.stroke();
    }
    ctx.restore();
  }

  if (c.breathT > 0) {
    const u = 1 - c.breathT / 0.9;
    const alpha = Math.sin(u * Math.PI) * 0.68;
    const bx = c.x + c.dir * (14 + u * 12);
    const by = c.y - 26 - u * 10;
    ctx.save();
    ctx.globalAlpha = Math.max(0, alpha);
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.arc(bx, by, 2.5 + u * 3.2, 0, Math.PI * 2);
    ctx.arc(bx + c.dir * 3.5, by - 1.5, 2.0 + u * 2.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  const b = c.bubble;
  if (!b) return;
  const u = Math.min(1, b.age / b.life);
  const alpha = u < 0.18 ? u / 0.18 : u > 0.72 ? (1 - u) / 0.28 : 1;
  const bx = c.x + (b.kind === "zzz" ? c.dir * 8 + u * 6 : Math.sin(t * 5) * 2);
  const by = c.y - 48 - u * 12;

  ctx.save();
  ctx.globalAlpha = Math.max(0, alpha);
  ctx.translate(bx, by);

  if (b.kind === "zzz") {
    ctx.font = "bold 10px -apple-system, sans-serif";
    ctx.fillStyle = "#d4e8ff";
    ctx.strokeStyle = "rgba(45, 55, 84, 0.85)";
    ctx.lineWidth = 2.6;
    ctx.strokeText("zZ", -6, 3);
    ctx.fillText("zZ", -6, 3);
  } else if (b.kind === "note") {
    ctx.font = "bold 12px -apple-system, sans-serif";
    ctx.fillStyle = "#ffe066";
    ctx.strokeStyle = "rgba(69, 47, 54, 0.72)";
    ctx.lineWidth = 2.4;
    ctx.strokeText("♪", -4, 4);
    ctx.fillText("♪", -4, 4);
  } else if (b.kind === "excl") {
    ctx.fillStyle = "#ff5a66";
    ctx.strokeStyle = LINE_WARM;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.roundRect(-2.1, -7.2, 4.2, 8.2, 2.1);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 4.2, 2.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else if (b.kind === "heart") {
    ctx.fillStyle = "#ff6b8b";
    ctx.strokeStyle = LINE_WARM;
    ctx.lineWidth = 1.15;
    ctx.beginPath();
    const r = 4.6;
    ctx.moveTo(0, r * 0.65);
    ctx.bezierCurveTo(-r * 1.1, -r * 0.1, -r * 0.9, -r * 1.0, 0, -r * 0.35);
    ctx.bezierCurveTo(r * 0.9, -r * 1.0, r * 1.1, -r * 0.1, 0, r * 0.65);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  ctx.restore();
}
