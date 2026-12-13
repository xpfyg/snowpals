import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { World } from "../src/world.ts";

describe("World", () => {
  it("shakes snow and emits shakenPileIds when a window moves", () => {
    const world = new World(1200, 800);
    world.applySurfaces(
      {
        windows: [{ id: 10, x: 100, y: 200, w: 300, h: 200 }],
        bar: null,
        fullscreen: false,
      },
      1200,
      800,
    );
    const pile = world.pileAt("w:10")!;
    pile.h.fill(10);

    const res = world.applySurfaces(
      {
        windows: [{ id: 10, x: 140, y: 210, w: 300, h: 200 }],
        bar: null,
        fullscreen: false,
      },
      1200,
      800,
    );
    assert.ok(res.shakenPileIds.includes("w:10"));
    assert.ok(res.shakenFlakes.length > 0);
    assert.equal(world.pileAt("w:10")!.totalSnow(), 0);
  });

  it("shakes and removes pile when a window disappears", () => {
    const world = new World(1200, 800);
    world.applySurfaces(
      {
        windows: [{ id: 22, x: 50, y: 150, w: 200, h: 150 }],
        bar: null,
        fullscreen: false,
      },
      1200,
      800,
    );
    world.pileAt("w:22")!.h.fill(8);

    const res = world.applySurfaces({ windows: [], bar: null, fullscreen: false }, 1200, 800);
    assert.ok(res.shakenPileIds.includes("w:22"));
    assert.equal(world.pileAt("w:22"), undefined);
  });

  it("occludes back window columns covered by a front window", () => {
    const world = new World(1200, 800);
    world.applySurfaces(
      {
        windows: [
          { id: 1, x: 150, y: 100, w: 200, h: 300 }, // front
          { id: 2, x: 100, y: 200, w: 400, h: 200 }, // back
        ],
        bar: null,
        fullscreen: false,
      },
      1200,
      800,
    );
    const back = world.pileAt("w:2")!;
    assert.equal(back.isOccludedAt(200), true);
    assert.equal(back.isOccludedAt(450), false);
  });

  it("occludes ground columns hidden beneath a bottom taskbar/Dock bar", () => {
    const world = new World(1200, 800);
    // Full-width Windows taskbar at bottom
    world.applySurfaces(
      { windows: [], bar: { id: 1, x: 0, y: 752, w: 1200, h: 48 }, fullscreen: false },
      1200,
      800,
    );
    const ground = world.pileAt("ground")!;
    assert.equal(ground.isOccludedAt(100), true);
    assert.equal(ground.isOccludedAt(600), true);
    assert.equal(ground.isOccludedAt(1100), true);

    // Narrow macOS Dock leaves outer ground columns unoccluded
    world.applySurfaces(
      { windows: [], bar: { id: 1, x: 250, y: 735, w: 700, h: 65 }, fullscreen: false },
      1200,
      800,
    );
    assert.equal(ground.isOccludedAt(100), false);
    assert.equal(ground.isOccludedAt(600), true);
    assert.equal(ground.isOccludedAt(1100), false);
  });
});
