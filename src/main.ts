import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { CritterDirector } from "./critters/director.ts";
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
const fx = new FxPool();

let settings: Settings = {
  paused: false,
  intensity: "medium",
  critters: true,
  autostart: false,
};

let rafId: number | null = null;
let lastTime = performance.now();
let lastRender = 0;
let accumulator = 0;
let simTime = 0;
const FIXED_DT = 1 / 60;

const input = new InputController(canvas, world, snowballs, director, (on) => {
  void invoke("set_interactive", { on });
});

function applySettings(next: Settings): void {
  settings = next;
  snow.setIntensity(settings.intensity, screenW, screenH);
  director.ensureSpawned(world, settings.critters);
  if (settings.paused) {
    stopLoop();
    ctx.clearRect(0, 0, screenW, screenH);
  } else {
    startLoop();
  }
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
  });
  director.ensureSpawned(world, settings.critters);
  director.step(dt, world, snowballs, fx, input.cursor);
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
    ctx.fillRect(10, 32, 180, 20);
    ctx.fillStyle = "#00ffaa";
    ctx.fillText(`inner=${screenW}x${screenH}`, 16, 46);
    for (const c of director.critters) {
      const label = `${c.kind} ${c.pileId ?? "air"} ${c.state}`;
      ctx.fillStyle = "rgba(0,0,0,0.7)";
      ctx.fillRect(c.x - 45, c.y - 52, 95, 14);
      ctx.fillStyle = "#ffff00";
      ctx.fillText(label, c.x - 42, c.y - 41);
    }
    ctx.restore();
  }

  // Draw order: piles -> snowmen/balls -> critters -> flakes & fx
  world.draw(ctx);
  snowballs.draw(ctx);
  director.draw(ctx, world, simTime);
  snow.draw(ctx);
  fx.draw(ctx);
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
  try {
    const loaded = await invoke<Settings>("get_settings");
    applySettings(loaded);
  } catch {
    applySettings(settings);
  }

  await listen<Surfaces>("surfaces", (ev) => {
    const res = world.applySurfaces(ev.payload, screenW, screenH);
    if (res.shakenFlakes.length > 0) {
      fx.addDroppedFlakes(res.shakenFlakes);
    }
    for (const pid of res.shakenPileIds) {
      snowballs.shakePile(pid);
      director.shakePile(pid);
    }
    director.ensureSpawned(world, settings.critters);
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
    fx.clear();
  });
}

void boot();
