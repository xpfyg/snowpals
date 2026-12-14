import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { HolidayAudioController } from "./audio.ts";
import { CritterDirector } from "./critters/director.ts";
import { PropCardManager } from "./festive/cards.ts";
import { GiftManager } from "./festive/gifts.ts";
import { SnowplowManager } from "./festive/plow.ts";
import { SkyEventsManager } from "./festive/sleigh.ts";
import { ChristmasTreeManager } from "./festive/trees.ts";
import { FxPool } from "./fx.ts";
import { InputController } from "./input.ts";
import { SnowSystem } from "./snow.ts";
import { SnowballManager } from "./snowball.ts";
import type { CursorPos, Settings, Surfaces } from "./types.ts";
import { World } from "./world.ts";

const canvas = document.getElementById("c") as HTMLCanvasElement;
const ctx = canvas.getContext("2d")!;
let debugMode = new URLSearchParams(window.location.search).has("debug");

let screenW = window.innerWidth;
let screenH = window.innerHeight;

function resizeCanvas(): void {
  const dpr = window.devicePixelRatio || 1;
  screenW = window.innerWidth;
  screenH = window.innerHeight;
  canvas.width = Math.round(screenW * dpr);
  canvas.height = Math.round(screenH * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
resizeCanvas();
window.addEventListener("resize", resizeCanvas);

const world = new World(screenW, screenH);
const snow = new SnowSystem();
const snowballs = new SnowballManager();
const director = new CritterDirector();
const trees = new ChristmasTreeManager();
const gifts = new GiftManager();
const cards = new PropCardManager();
const sky = new SkyEventsManager();
const plows = new SnowplowManager();
const fx = new FxPool();
const bgm = new HolidayAudioController();

let settings: Settings = {
  paused: false,
  intensity: "medium",
  critters: true,
  festive: true,
  prop_cards: false,
  music: true,
  autostart: false,
};

let rafId: number | null = null;
let lastTime = performance.now();
let lastRender = 0;
let accumulator = 0;
let simTime = 0;
const FIXED_DT = 1 / 60;

const treeDropCb = {
  onDropGift: (x: number, y: number, vx: number, vy: number, style?: number) => {
    gifts.spawnTossedGift(x, y, vx, vy, style);
  },
};

const emitRollSpray = (x: number, y: number, vx: number): void => {
  fx.addDroppedFlakes([
    {
      x,
      y,
      vx: vx + (Math.random() - 0.5) * 28,
      vy: -22 - Math.random() * 32,
      r: 1.4 + Math.random() * 1.3,
    },
  ]);
};

const input = new InputController(canvas, world, snowballs, director, trees, gifts, cards, {
  onInteractiveChange: (on) => {
    void invoke("set_interactive", { on });
  },
  onGiftClick: (g) => {
    gifts.openGift(g, world, director, trees, fx, settings.critters, cards, snowballs, null);
    bgm.playChime("gift");
  },
  onCritterTap: (c) => {
    director.handleTap(c, simTime, fx);
  },
  onTreeTap: (tr) => {
    trees.handleTap(tr, simTime, fx, treeDropCb);
  },
  onCardUse: (slotId, targetX, targetY) => {
    if (cards.useCard(slotId, targetX, targetY, world, director, snowballs, fx)) {
      bgm.playChime("card");
    }
  },
  onRollSpray: emitRollSpray,
});

function applySettings(next: Settings): void {
  settings = next;
  snow.setIntensity(settings.intensity, screenW, screenH);
  trees.setEnabled(settings.festive, world);
  cards.setEnabled(settings.festive && settings.prop_cards);
  sky.setEnabled(settings.festive);
  plows.setEnabled(settings.festive);
  director.ensureSpawned(world, settings.critters);
  bgm.sync(settings.music, settings.paused || world.fullscreen);
  if (settings.paused) {
    input.forceRelease();
    stopLoop();
    ctx.clearRect(0, 0, screenW, screenH);
  } else {
    startLoop();
  }
}

function handleSurfaces(payload: Surfaces): void {
  const res = world.applySurfaces(payload, screenW, screenH);
  bgm.sync(settings.music, settings.paused || world.fullscreen);
  if (res.shakenFlakes.length > 0) {
    fx.addDroppedFlakes(res.shakenFlakes);
  }
  for (const pid of res.shakenPileIds) {
    snowballs.shakePile(pid);
    director.shakePile(pid);
    trees.shakePile(pid);
    gifts.shakePile(pid);
  }
  trees.syncSurfaces(world);
  director.ensureSpawned(world, settings.critters);
}

function stepFixed(dt: number): void {
  simTime += dt;
  world.step(dt);
  snow.step(dt, world);
  snowballs.step(dt, world, {
    onShatter: (x, y, r) => fx.spawnSnowPuff(x, y, Math.min(18, Math.round(r * 1.1)), 140),
    onSnowmanBuilt: (x, y) => {
      fx.spawnHearts(x, y - 16, 4);
      fx.spawnSparkles(x, y - 10, 6);
    },
    onRollSpray: emitRollSpray,
  });
  trees.step(dt, world, fx, treeDropCb);
  sky.step(dt, world, gifts, fx);
  director.ensureSpawned(world, settings.critters);
  director.step(dt, simTime, world, snowballs, fx, input.cursor, sky.sleigh !== null);
  gifts.step(dt, simTime, world, director, trees, fx, settings.critters, cards, snowballs);
  cards.step(dt, input.cursor, screenW, screenH, world.barRect?.y ?? null);
  plows.step(dt, world, snowballs, director, fx);
  fx.step(dt);
}

function render(): void {
  ctx.clearRect(0, 0, screenW, screenH);
  if (world.fullscreen) return;

  if (debugMode) {
    ctx.save();
    ctx.strokeStyle = "rgba(0, 255, 160, 0.75)";
    ctx.lineWidth = 2;
    for (const w of world.lastWindows) {
      ctx.strokeRect(w.x, w.y, w.w, w.h);
    }
    if (world.barRect) {
      ctx.strokeStyle = "rgba(255, 180, 0, 0.9)";
      ctx.strokeRect(world.barRect.x, world.barRect.y, world.barRect.w, world.barRect.h);
    }
    const g = world.pileAt("ground");
    if (g) {
      ctx.strokeStyle = "rgba(255, 40, 40, 0.95)";
      ctx.beginPath();
      ctx.moveTo(0, g.y - 1);
      ctx.lineTo(screenW, g.y - 1);
      ctx.stroke();
    }
    ctx.font = "11px monospace";
    ctx.fillStyle = "rgba(0,0,0,0.75)";
    ctx.fillRect(10, 32, 220, 20);
    ctx.fillStyle = "#00ffaa";
    ctx.fillText(`inner=${screenW}x${screenH} critters=${director.critters.length}`, 16, 46);
    for (const c of director.critters) {
      const label = `${c.kind} ${c.pileId ?? "air"} ${c.state}`;
      ctx.fillStyle = "rgba(0,0,0,0.7)";
      ctx.fillRect(c.x - 45, c.y - 52, 95, 14);
      ctx.fillStyle = "#ffff00";
      ctx.fillText(label, c.x - 42, c.y - 41);
    }
    ctx.restore();
  }

  // Draw order: sky -> piles -> trees -> forts & snowballs/snowmen -> critters & cannons -> gifts -> snowplows -> flakes -> fx
  sky.draw(ctx, simTime);
  world.draw(ctx, simTime);
  trees.draw(ctx, simTime);
  director.drawForts(ctx, world);
  snowballs.draw(ctx);
  director.draw(ctx, world, simTime);
  gifts.draw(ctx, simTime);
  plows.draw(ctx, simTime);
  snow.draw(ctx);
  fx.draw(ctx);
  cards.draw(ctx, simTime, screenW, screenH, world.barRect?.y ?? null, input.getDraggedCard());
}

function frame(now: number): void {
  rafId = requestAnimationFrame(frame);
  if (settings.paused) return;

  const minFrameMs = input.isBusy() ? 16 : 33;
  if (now - lastRender < minFrameMs) return;
  lastRender = now;

  const rawDt = Math.min(0.1, (now - lastTime) / 1000);
  lastTime = now;

  if (world.fullscreen) {
    ctx.clearRect(0, 0, screenW, screenH);
    return;
  }

  accumulator += rawDt;
  let substeps = 0;
  while (accumulator >= FIXED_DT && substeps < 3) {
    stepFixed(FIXED_DT);
    accumulator -= FIXED_DT;
    substeps++;
  }
  render();
}

function startLoop(): void {
  if (rafId !== null) return;
  lastTime = performance.now();
  accumulator = 0;
  rafId = requestAnimationFrame(frame);
}

function stopLoop(): void {
  if (rafId !== null) {
    cancelAnimationFrame(rafId);
    rafId = null;
  }
}

async function boot(): Promise<void> {
  try {
    if (await invoke<boolean>("is_debug")) {
      debugMode = true;
    }
  } catch {
    // ignore
  }

  // 1. Register event listeners first so no surfaces/settings events are missed
  await listen<Surfaces>("surfaces", (ev) => {
    handleSurfaces(ev.payload);
  });

  await listen<CursorPos>("cursor", (ev) => {
    input.onGlobalCursor(ev.payload);
  });

  await listen<Settings>("settings", (ev) => {
    applySettings(ev.payload);
  });

  await listen("clear", () => {
    world.clearAll();
    snowballs.clear();
    gifts.clear();
    fx.clear();
  });

  await listen("summon_santa", () => {
    sky.summonSanta(world);
    bgm.playChime("santa");
  });

  await listen("next_track", () => {
    bgm.nextTrack();
  });

  await listen("summon_plow", () => {
    plows.dispatch(world, fx, true);
  });

  await listen("reset_critters", () => {
    if (settings.critters) {
      director.resetToDefault(world, fx);
    }
  });

  // 2. Synchronously fetch initial surfaces BEFORE spawning critters & trees so they land directly on Dock!
  try {
    const initialSurfaces = await invoke<Surfaces>("get_surfaces");
    world.applySurfaces(initialSurfaces, screenW, screenH);
  } catch {
    // ignore
  }

  // 3. Load settings & start simulation
  try {
    const loaded = await invoke<Settings>("get_settings");
    applySettings(loaded);
  } catch {
    applySettings(settings);
  }
}

void boot();
