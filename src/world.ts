import { Pile } from "./pile.ts";
import type { DroppedFlake, Rect, Surfaces } from "./types.ts";

export interface SurfaceUpdateResult {
  shakenPileIds: string[];
  shakenFlakes: DroppedFlake[];
}

export class World {
  piles = new Map<string, Pile>();
  screenW = 1280;
  screenH = 800;
  fullscreen = false;
  lastWindows: Rect[] = [];
  barRect: Rect | null = null;

  constructor(screenW = 1280, screenH = 800) {
    this.screenW = screenW;
    this.screenH = screenH;
    this.ensureGround();
  }

  private ensureGround(): void {
    const existing = this.piles.get("ground");
    if (!existing) {
      this.piles.set("ground", new Pile("ground", "ground", 0, this.screenH, this.screenW, 22));
    } else if (existing.y !== this.screenH || Math.abs(existing.w - this.screenW) > 1) {
      existing.y = this.screenH;
      existing.resize(0, this.screenW);
    }
  }

  applySurfaces(s: Surfaces, screenW: number, screenH: number): SurfaceUpdateResult {
    this.screenW = screenW;
    this.screenH = screenH;
    this.fullscreen = s.fullscreen;
    this.lastWindows = s.windows;
    this.barRect = s.bar;

    const shakenPileIds: string[] = [];
    const shakenFlakes: DroppedFlake[] = [];

    this.ensureGround();

    const seen = new Set<string>(["ground"]);

    // 1. Windows (front -> back)
    for (const w of s.windows) {
      const id = `w:${w.id}`;
      seen.add(id);
      const prev = this.piles.get(id);
      if (!prev) {
        this.piles.set(id, new Pile(id, "window", w.x, w.y, w.w, 18));
      } else {
        const dx = w.x - prev.x;
        const dy = w.y - prev.y;
        if (Math.abs(dx) > 3 || Math.abs(dy) > 3) {
          shakenPileIds.push(id);
          shakenFlakes.push(...prev.toDroppedFlakes(dx * 2));
          this.piles.set(id, new Pile(id, "window", w.x, w.y, w.w, 18));
        } else if (Math.abs(w.w - prev.w) > 2) {
          prev.resize(w.x, w.w);
        }
      }
    }

    // 2. Bar (Dock / taskbar)
    if (s.bar) {
      seen.add("bar");
      const prev = this.piles.get("bar");
      if (!prev) {
        this.piles.set("bar", new Pile("bar", "bar", s.bar.x, s.bar.y, s.bar.w, 15));
      } else {
        const dy = s.bar.y - prev.y;
        if (Math.abs(dy) > 3) {
          shakenPileIds.push("bar");
          shakenFlakes.push(...prev.toDroppedFlakes(0));
          this.piles.set("bar", new Pile("bar", "bar", s.bar.x, s.bar.y, s.bar.w, 15));
        } else if (Math.abs(s.bar.x - prev.x) > 1 || Math.abs(s.bar.w - prev.w) > 1) {
          prev.resize(s.bar.x, s.bar.w);
        }
      }
    }

    // 3. Remove vanished piles & shake their snow
    for (const [id, pile] of Array.from(this.piles.entries())) {
      if (!seen.has(id)) {
        shakenPileIds.push(id);
        shakenFlakes.push(...pile.toDroppedFlakes(0));
        this.piles.delete(id);
      }
    }

    // 4. Compute occlusion
    this.computeOcclusion(s.windows);

    return { shakenPileIds, shakenFlakes };
  }

  private computeOcclusion(windows: Rect[]): void {
    // Window piles: occluded by any window strictly in front (j < i)
    for (let i = 0; i < windows.length; i++) {
      const w = windows[i];
      const pile = this.piles.get(`w:${w.id}`);
      if (!pile) continue;
      const py = pile.y - 1;
      for (let c = 0; c < pile.count; c++) {
        const px = pile.colX(c);
        let occ = px < 0 || px > this.screenW || py < 0 || py > this.screenH;
        if (!occ) {
          for (let j = 0; j < i; j++) {
            const front = windows[j];
            if (
              px >= front.x &&
              px <= front.x + front.w &&
              py >= front.y &&
              py <= front.y + front.h
            ) {
              occ = true;
              break;
            }
          }
        }
        const nextOcc = occ ? 1 : 0;
        if (pile.occ[c] !== nextOcc) {
          pile.occ[c] = nextOcc;
          pile.dirty = true;
        }
        if (occ && pile.h[c] !== 0) {
          pile.h[c] = 0;
          pile.dirty = true;
        }
      }
    }

    // Bar is frontmost (never occluded)
    const bar = this.piles.get("bar");
    if (bar) {
      bar.occ.fill(0);
    }

    // Ground is occluded by any window covering (colX, screenH - 1) OR by a bottom taskbar/Dock bar covering it
    const ground = this.piles.get("ground");
    if (ground) {
      const py = this.screenH - 1;
      const bottomBar =
        this.barRect && this.barRect.y + this.barRect.h >= this.screenH - 16 ? this.barRect : null;
      for (let c = 0; c < ground.count; c++) {
        const px = ground.colX(c);
        let occ = false;
        if (bottomBar && px >= bottomBar.x && px <= bottomBar.x + bottomBar.w) {
          occ = true;
        }
        if (!occ) {
          for (const front of windows) {
            if (
              px >= front.x &&
              px <= front.x + front.w &&
              py >= front.y &&
              py <= front.y + front.h
            ) {
              occ = true;
              break;
            }
          }
        }
        const nextOcc = occ ? 1 : 0;
        if (ground.occ[c] !== nextOcc) {
          ground.occ[c] = nextOcc;
          ground.dirty = true;
        }
        if (occ && ground.h[c] !== 0) {
          ground.h[c] = 0;
          ground.dirty = true;
        }
      }
    }
  }

  pileAt(id: string): Pile | undefined {
    return this.piles.get(id);
  }

  getAllPiles(): Pile[] {
    return Array.from(this.piles.values());
  }

  /** Find nearest non-occluded pile surface at or below yFrom at horizontal coordinate x. */
  surfaceBelow(x: number, yFrom: number): { pile: Pile; y: number } | null {
    let best: { pile: Pile; y: number } | null = null;
    for (const pile of this.piles.values()) {
      if (!pile.containsX(x) || pile.isOccludedAt(x)) continue;
      const sy = pile.surfaceY(x);
      if (sy >= yFrom - 2) {
        if (!best || sy < best.y) {
          best = { pile, y: sy };
        }
      }
    }
    return best;
  }

  step(dt: number): void {
    for (const pile of this.piles.values()) {
      pile.relax(dt);
    }
  }

  clearAll(): void {
    for (const pile of this.piles.values()) {
      pile.clear();
    }
  }

  draw(ctx: CanvasRenderingContext2D, simTime = 0): void {
    // Draw ground first, then windows back-to-front, then bar on top
    const ground = this.piles.get("ground");
    if (ground) ground.draw(ctx, simTime);

    for (let i = this.lastWindows.length - 1; i >= 0; i--) {
      const pile = this.piles.get(`w:${this.lastWindows[i].id}`);
      if (pile) pile.draw(ctx, simTime);
    }

    const bar = this.piles.get("bar");
    if (bar) bar.draw(ctx, simTime);
  }
}
