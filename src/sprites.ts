export interface SpriteBank {
  softFlake: HTMLCanvasElement;
  crystalFrames: HTMLCanvasElement[]; // 6 pre-rotated 36x36 frames covering full 60° symmetry
  snowballBody: HTMLCanvasElement;
  snowballSpecks: HTMLCanvasElement;
  warmGlow: HTMLCanvasElement;
  redGlow: HTMLCanvasElement;
  contactShadow: HTMLCanvasElement;
  blushGlow: HTMLCanvasElement;
  treeSprite: HTMLCanvasElement;
  giftSprites: HTMLCanvasElement[];
  parachuteDome: HTMLCanvasElement;
}

let cached: SpriteBank | null = null;

function makeCanvas(w: number, h = w): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d")!;
  return [c, ctx];
}

function bakeSoftFlake(): HTMLCanvasElement {
  const s = 24;
  const [c, ctx] = makeCanvas(s);
  const half = s * 0.5;
  const grad = ctx.createRadialGradient(half, half, 0, half, half, half);
  grad.addColorStop(0, "rgba(255, 253, 245, 1.0)");
  grad.addColorStop(0.34, "rgba(255, 245, 222, 0.72)");
  grad.addColorStop(0.64, "rgba(255, 215, 135, 0.22)");
  grad.addColorStop(1, "rgba(255, 204, 115, 0.0)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, s, s);
  return c;
}

function bakeCrystalFrame(rotOffset: number): HTMLCanvasElement {
  const s = 36;
  const [c, ctx] = makeCanvas(s);
  const cx = s * 0.5;
  const cy = s * 0.5;

  const glow = ctx.createRadialGradient(cx, cy, 0, cx, cy, s * 0.36);
  glow.addColorStop(0, "rgba(255, 226, 145, 0.65)");
  glow.addColorStop(1, "rgba(255, 204, 108, 0.0)");
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(cx, cy, s * 0.36, 0, Math.PI * 2);
  ctx.fill();

  ctx.lineCap = "round";
  ctx.strokeStyle = "rgba(255, 253, 242, 0.98)";

  for (let i = 0; i < 6; i++) {
    const a = rotOffset + (i * Math.PI) / 3;
    const dx = Math.cos(a);
    const dy = Math.sin(a);

    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + dx * s * 0.44, cy + dy * s * 0.44);
    ctx.stroke();

    ctx.lineWidth = 1.05;
    for (const [frac, len] of [
      [0.2, 0.11],
      [0.33, 0.095],
    ]) {
      const bx = cx + dx * s * frac;
      const by = cy + dy * s * frac;
      for (const side of [-1, 1]) {
        const ba = a + side * (Math.PI / 3.4);
        ctx.beginPath();
        ctx.moveTo(bx, by);
        ctx.lineTo(bx + Math.cos(ba) * s * len, by + Math.sin(ba) * s * len);
        ctx.stroke();
      }
    }
  }

  ctx.fillStyle = "rgba(255, 255, 248, 1)";
  ctx.beginPath();
  ctx.arc(cx, cy, 2.0, 0, Math.PI * 2);
  ctx.fill();

  return c;
}

function bakeSnowballBody(): HTMLCanvasElement {
  const s = 96;
  const [c, ctx] = makeCanvas(s);
  ctx.save();
  ctx.beginPath();
  ctx.arc(s * 0.5, s * 0.5, s * 0.48, 0, Math.PI * 2);
  ctx.clip();

  const grad = ctx.createRadialGradient(
    s * 0.36,
    s * 0.34,
    0,
    s * 0.5,
    s * 0.5,
    s * 0.54,
  );
  grad.addColorStop(0, "#ffffff");
  grad.addColorStop(0.55, "#eef4ff");
  grad.addColorStop(1, "#9bb2d6");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, s, s);
  ctx.restore();
  return c;
}

function bakeSnowballSpecks(): HTMLCanvasElement {
  const s = 96;
  const [c, ctx] = makeCanvas(s);
  ctx.save();
  ctx.beginPath();
  ctx.arc(s * 0.5, s * 0.5, s * 0.44, 0, Math.PI * 2);
  ctx.clip();

  // Tactile packed-snow clumps (shadow crescent + crisp white cap) so rolling rotation reads clearly
  const clumps: readonly [number, number, number][] = [
    [28, 30, 6.2],
    [64, 26, 5.4],
    [72, 54, 6.8],
    [42, 66, 5.8],
    [22, 56, 4.6],
    [52, 42, 4.8],
    [62, 74, 4.5],
    [38, 18, 4.0],
  ];
  for (const [x, y, r] of clumps) {
    ctx.fillStyle = "rgba(132, 158, 204, 0.44)";
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "rgba(255, 255, 255, 0.78)";
    ctx.beginPath();
    ctx.arc(x - r * 0.24, y - r * 0.24, r * 0.74, 0, Math.PI * 2);
    ctx.fill();
  }

  // Subtle curved snow-pack seam arcs at asymmetric angles
  ctx.strokeStyle = "rgba(126, 152, 198, 0.34)";
  ctx.lineWidth = 2.6;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.arc(s * 0.5, s * 0.5, s * 0.27, 0.35, 1.35);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(s * 0.5, s * 0.5, s * 0.34, 2.55, 3.45);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(s * 0.5, s * 0.5, s * 0.22, 4.5, 5.4);
  ctx.stroke();

  ctx.restore();
  return c;
}

function bakeRadialGlow(r: number, g: number, b: number, peakAlpha: number): HTMLCanvasElement {
  const s = 32;
  const [c, ctx] = makeCanvas(s);
  const half = s * 0.5;
  const grad = ctx.createRadialGradient(half, half, 0, half, half, half);
  grad.addColorStop(0, `rgba(${r}, ${g}, ${b}, ${peakAlpha})`);
  grad.addColorStop(0.42, `rgba(${r}, ${g}, ${b}, ${peakAlpha * 0.45})`);
  grad.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0)`);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, s, s);
  return c;
}

function bakeContactShadow(): HTMLCanvasElement {
  const w = 48;
  const h = 16;
  const [c, ctx] = makeCanvas(w, h);
  ctx.save();
  ctx.translate(w * 0.5, h * 0.5);
  ctx.scale(1, h / w);
  const grad = ctx.createRadialGradient(0, 0, 0, 0, 0, w * 0.5);
  grad.addColorStop(0, "rgba(26, 44, 84, 0.30)");
  grad.addColorStop(0.55, "rgba(26, 44, 84, 0.16)");
  grad.addColorStop(1, "rgba(26, 44, 84, 0)");
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(0, 0, w * 0.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  return c;
}

function bakeBlushGlow(): HTMLCanvasElement {
  const w = 24;
  const h = 16;
  const [c, ctx] = makeCanvas(w, h);
  ctx.save();
  ctx.translate(w * 0.5, h * 0.5);
  ctx.scale(1, h / w);
  const grad = ctx.createRadialGradient(0, 0, 0, 0, 0, w * 0.5);
  grad.addColorStop(0, "rgba(255, 118, 152, 0.72)");
  grad.addColorStop(0.55, "rgba(255, 134, 166, 0.34)");
  grad.addColorStop(1, "rgba(255, 140, 170, 0)");
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(0, 0, w * 0.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  return c;
}

function drawBakedMiniGift(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  boxCol: string,
  ribCol: string,
): void {
  const h = size * 0.85;
  ctx.fillStyle = boxCol;
  ctx.strokeStyle = "#432a28";
  ctx.lineWidth = 1.2;
  ctx.lineJoin = "round";
  ctx.beginPath();
  ctx.roundRect(x - size * 0.5, y - h * 0.5, size, h, 1.8);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = ribCol;
  ctx.fillRect(x - 1.1, y - h * 0.5 + 0.5, 2.2, h - 1);
  ctx.fillRect(x - size * 0.5 + 0.5, y - 1, size - 1, 2);
  ctx.beginPath();
  ctx.ellipse(x - 2.0, y - h * 0.5 - 1.2, 2.0, 1.2, -0.25, 0, Math.PI * 2);
  ctx.ellipse(x + 2.0, y - h * 0.5 - 1.2, 2.0, 1.2, 0.25, 0, Math.PI * 2);
  ctx.fill();
}

/** Pre-bake cozy storybook Nordic pine tree in a red-ribboned barrel planter (160x220 @ 2x, anchor 40,102). */
function bakeTreeSprite(): HTMLCanvasElement {
  const [c, ctx] = makeCanvas(160, 220);
  ctx.scale(2, 2);
  ctx.translate(40, 102);
  ctx.lineJoin = "round";
  ctx.lineCap = "round";

  // Cozy wooden barrel planter with crimson festive band
  ctx.fillStyle = "#8a522c";
  ctx.strokeStyle = "#432a22";
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(-10.5, -13);
  ctx.lineTo(-8.2, -1);
  ctx.quadraticCurveTo(0, 1.5, 8.2, -1);
  ctx.lineTo(10.5, -13);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Barrel plank shading & crimson ribbon band
  ctx.fillStyle = "#d93842";
  ctx.beginPath();
  ctx.roundRect(-11.2, -11.5, 22.4, 3.6, 1.4);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = "#ffd654";
  ctx.beginPath();
  ctx.arc(0, -9.7, 1.9, 0, Math.PI * 2);
  ctx.fill();

  // Three lush scalloped pine tiers with cel-shading & pillowy snow frosting
  const tiers: [number, number, number, string, string][] = [
    [-12, -41, 30, "#155e34", "#217f48"],
    [-30, -59, 23.5, "#196d3d", "#278e52"],
    [-48, -75, 16.5, "#1f7d47", "#2fa05e"],
  ];

  for (const [botY, topY, hw, baseCol, hiCol] of tiers) {
    // Pine tier silhouette
    ctx.fillStyle = baseCol;
    ctx.strokeStyle = "#143d29";
    ctx.lineWidth = 1.45;
    ctx.beginPath();
    ctx.moveTo(0, topY);
    ctx.quadraticCurveTo(hw * 0.52, (botY + topY) * 0.5 + 2, hw, botY);
    ctx.quadraticCurveTo(hw * 0.58, botY + 4.5, hw * 0.22, botY - 1.5);
    ctx.quadraticCurveTo(0, botY + 3.2, -hw * 0.22, botY - 1.5);
    ctx.quadraticCurveTo(-hw * 0.58, botY + 4.5, -hw, botY);
    ctx.quadraticCurveTo(-hw * 0.52, (botY + topY) * 0.5 + 2, 0, topY);
    ctx.closePath();
    ctx.fill();

    // Inner cel-highlight cone
    ctx.fillStyle = hiCol;
    ctx.beginPath();
    ctx.moveTo(-1, topY + 2.5);
    ctx.quadraticCurveTo(hw * 0.28, (botY + topY) * 0.5, hw * 0.54, botY - 2.5);
    ctx.quadraticCurveTo(0, botY - 6, -hw * 0.56, botY - 2.5);
    ctx.quadraticCurveTo(-hw * 0.3, (botY + topY) * 0.5, -1, topY + 2.5);
    ctx.closePath();
    ctx.fill();

    // Re-stroke tier outline crisply
    ctx.beginPath();
    ctx.moveTo(0, topY);
    ctx.quadraticCurveTo(hw * 0.52, (botY + topY) * 0.5 + 2, hw, botY);
    ctx.quadraticCurveTo(hw * 0.58, botY + 4.5, hw * 0.22, botY - 1.5);
    ctx.quadraticCurveTo(0, botY + 3.2, -hw * 0.22, botY - 1.5);
    ctx.quadraticCurveTo(-hw * 0.58, botY + 4.5, -hw, botY);
    ctx.quadraticCurveTo(-hw * 0.52, (botY + topY) * 0.5 + 2, 0, topY);
    ctx.closePath();
    ctx.stroke();

    // Pillowy scalloped snow frosting on bough shoulders (blue bounce shadow + cream crest)
    ctx.fillStyle = "#d5e4f7";
    ctx.beginPath();
    ctx.ellipse(-hw * 0.56, botY - 2.2, hw * 0.34, 3.6, -0.2, 0, Math.PI * 2);
    ctx.ellipse(hw * 0.56, botY - 2.2, hw * 0.34, 3.6, 0.2, 0, Math.PI * 2);
    ctx.ellipse(0, botY - 4.0, hw * 0.24, 2.8, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#fffdf9";
    ctx.beginPath();
    ctx.ellipse(-hw * 0.58, botY - 3.3, hw * 0.31, 2.9, -0.2, 0, Math.PI * 2);
    ctx.ellipse(hw * 0.58, botY - 3.3, hw * 0.31, 2.9, 0.2, 0, Math.PI * 2);
    ctx.ellipse(0, botY - 4.9, hw * 0.21, 2.2, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Draped golden bead garlands across tiers
  ctx.strokeStyle = "rgba(255, 222, 102, 0.92)";
  ctx.lineWidth = 1.7;
  ctx.setLineDash([2.2, 3.2]);
  ctx.beginPath();
  ctx.moveTo(-20, -22);
  ctx.quadraticCurveTo(0, -14, 20, -23);
  ctx.moveTo(-14, -40);
  ctx.quadraticCurveTo(0, -34, 14, -41);
  ctx.stroke();
  ctx.setLineDash([]);

  // Cute wrapped mini-gifts tucked by the wooden barrel base
  drawBakedMiniGift(ctx, -17, -4.5, 11, "#e23b45", "#ffd64a");
  drawBakedMiniGift(ctx, 16, -4.0, 10, "#2b9658", "#ffd64a");

  return c;
}

const GIFT_STYLES: [string, string, string][] = [
  ["#e53e4a", "#ffd854", "rgba(255, 232, 168, 0.35)"], // Christmas Red + Gold
  ["#249458", "#ffd854", "rgba(255, 240, 180, 0.30)"], // Pine Green + Gold
  ["#3b82eb", "#eef6ff", "rgba(255, 255, 255, 0.32)"], // Royal Blue + Silver
  ["#ec5f9b", "#fff2f7", "rgba(255, 240, 248, 0.35)"], // Berry Pink + Cream
];

/** Pre-bake 4 storybook wrapped gift boxes (64x64 @ 2x, anchor 16,18). */
function bakeGiftSprite(styleIdx: number): HTMLCanvasElement {
  const [boxCol, ribCol, dotCol] = GIFT_STYLES[styleIdx % GIFT_STYLES.length];
  const [c, ctx] = makeCanvas(64, 64);
  ctx.scale(2, 2);
  ctx.translate(16, 18);
  ctx.lineJoin = "round";
  ctx.lineCap = "round";

  const halfH = 10;
  const stroke = "#452c32";

  // Box body
  ctx.fillStyle = boxCol;
  ctx.strokeStyle = stroke;
  ctx.lineWidth = 1.35;
  ctx.beginPath();
  ctx.roundRect(-10.5, -halfH, 21, halfH * 2, 3.2);
  ctx.fill();

  // Subtle polka-dot wrapping pattern
  ctx.fillStyle = dotCol;
  for (const [dx, dy] of [
    [-6.5, -2.5],
    [6.5, -2.5],
    [-6.5, 5.5],
    [6.5, 5.5],
  ]) {
    ctx.beginPath();
    ctx.arc(dx, dy, 1.4, 0, Math.PI * 2);
    ctx.fill();
  }

  // Soft underside shadow under overhanging lid
  ctx.fillStyle = "rgba(35, 16, 28, 0.16)";
  ctx.fillRect(-10, -halfH + 4.4, 20, 2.3);

  // Box body outline
  ctx.beginPath();
  ctx.roundRect(-10.5, -halfH, 21, halfH * 2, 3.2);
  ctx.stroke();

  // Satin cross ribbons on body
  ctx.fillStyle = ribCol;
  ctx.fillRect(-2.1, -halfH + 0.5, 4.2, halfH * 2 - 1);
  ctx.fillRect(-10, -1.4, 20, 3.2);

  // Overhanging lid with soft top highlight
  ctx.fillStyle = boxCol;
  ctx.beginPath();
  ctx.roundRect(-12, -halfH - 1.6, 24, 6.2, 2.6);
  ctx.fill();
  ctx.fillStyle = "rgba(255, 255, 255, 0.25)";
  ctx.fillRect(-10.8, -halfH - 0.8, 21.6, 1.9);
  ctx.fillStyle = ribCol;
  ctx.fillRect(-2.1, -halfH - 1.2, 4.2, 5.5);
  ctx.strokeStyle = stroke;
  ctx.beginPath();
  ctx.roundRect(-12, -halfH - 1.6, 24, 6.2, 2.6);
  ctx.stroke();

  // Plump double-loop top bow + ribbon knot
  ctx.fillStyle = ribCol;
  ctx.strokeStyle = stroke;
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.ellipse(-4.8, -halfH - 4.0, 4.8, 3.0, -0.3, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(4.8, -halfH - 4.0, 4.8, 3.0, 0.3, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, -halfH - 2.8, 2.3, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  return c;
}

/** Pre-bake scalloped red-and-cream storybook parachute dome (80x56 @ 2x, anchor 20,24). */
function bakeParachuteDome(): HTMLCanvasElement {
  const [c, ctx] = makeCanvas(80, 56);
  ctx.scale(2, 2);
  ctx.translate(20, 24);
  ctx.lineJoin = "round";
  ctx.lineCap = "round";

  const r = 17.5;
  const stroke = "#452c32";

  // Base crimson canopy dome
  ctx.fillStyle = "#e63d48";
  ctx.beginPath();
  ctx.arc(0, 0, r, Math.PI, 0);
  // Scalloped bottom rim
  ctx.quadraticCurveTo(11.5, -3.5, 6, 0);
  ctx.quadraticCurveTo(0, -3.5, -6, 0);
  ctx.quadraticCurveTo(-11.5, -3.5, -r, 0);
  ctx.closePath();
  ctx.fill();

  // Cream-white center panel
  ctx.fillStyle = "#fffcf5";
  ctx.beginPath();
  ctx.moveTo(0, -r);
  ctx.quadraticCurveTo(-7.5, -r * 0.5, -6, 0);
  ctx.quadraticCurveTo(0, -3.5, 6, 0);
  ctx.quadraticCurveTo(7.5, -r * 0.5, 0, -r);
  ctx.closePath();
  ctx.fill();

  // Soft top-left highlight arc
  ctx.fillStyle = "rgba(255, 255, 255, 0.24)";
  ctx.beginPath();
  ctx.ellipse(-6, -r * 0.62, 5, 2.6, -0.45, 0, Math.PI * 2);
  ctx.fill();

  // Crisp warm outline + golden scallop piping
  ctx.strokeStyle = stroke;
  ctx.lineWidth = 1.35;
  ctx.beginPath();
  ctx.arc(0, 0, r, Math.PI, 0);
  ctx.quadraticCurveTo(11.5, -3.5, 6, 0);
  ctx.quadraticCurveTo(0, -3.5, -6, 0);
  ctx.quadraticCurveTo(-11.5, -3.5, -r, 0);
  ctx.closePath();
  ctx.stroke();

  ctx.strokeStyle = "#ffd95a";
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(-r + 1, -0.5);
  ctx.quadraticCurveTo(-11.5, -3.6, -6, -0.5);
  ctx.quadraticCurveTo(0, -3.6, 6, -0.5);
  ctx.quadraticCurveTo(11.5, -3.6, r - 1, -0.5);
  ctx.stroke();

  // Fluffy cream pom-pom on top
  ctx.fillStyle = "#fffdf9";
  ctx.strokeStyle = stroke;
  ctx.lineWidth = 1.25;
  ctx.beginPath();
  ctx.arc(0, -r - 2.0, 2.7, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  return c;
}

export function getSprites(): SpriteBank {
  if (!cached) {
    const crystalFrames: HTMLCanvasElement[] = [];
    for (let i = 0; i < 6; i++) {
      crystalFrames.push(bakeCrystalFrame((i * Math.PI) / 18)); // 0°, 10°, 20°, 30°, 40°, 50°
    }
    const giftSprites: HTMLCanvasElement[] = [];
    for (let i = 0; i < 4; i++) {
      giftSprites.push(bakeGiftSprite(i));
    }
    cached = {
      softFlake: bakeSoftFlake(),
      crystalFrames,
      snowballBody: bakeSnowballBody(),
      snowballSpecks: bakeSnowballSpecks(),
      warmGlow: bakeRadialGlow(255, 236, 170, 0.9),
      redGlow: bakeRadialGlow(255, 72, 82, 0.85),
      contactShadow: bakeContactShadow(),
      blushGlow: bakeBlushGlow(),
      treeSprite: bakeTreeSprite(),
      giftSprites,
      parachuteDome: bakeParachuteDome(),
    };
  }
  return cached;
}
