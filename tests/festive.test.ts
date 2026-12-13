import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createCritter } from "../src/critters/base.ts";
import { CritterDirector, MAX_CRITTER_COUNT } from "../src/critters/director.ts";
import { GiftManager } from "../src/festive/gifts.ts";
import { SnowplowManager } from "../src/festive/plow.ts";
import { ChristmasTreeManager } from "../src/festive/trees.ts";
import { FxPool } from "../src/fx.ts";
import { SnowballManager } from "../src/snowball.ts";
import { World } from "../src/world.ts";

describe("Festive modules", () => {
  it("GiftManager spawns a new critter below cap and triggers bonus at MAX_CRITTER_COUNT critters", () => {
    const world = new World(1200, 800);
    world.applySurfaces(
      { windows: [], bar: { id: 1, x: 200, y: 730, w: 800, h: 65 }, fullscreen: false },
      1200,
      800,
    );
    const dir = new CritterDirector();
    const trees = new ChristmasTreeManager();
    trees.syncSurfaces(world);
    const gifts = new GiftManager();
    const fx = new FxPool();

    const g1 = gifts.spawnParachuteGift(500, 700, 0);
    const res1 = gifts.openGift(g1, world, dir, trees, fx, true);
    assert.equal(res1, "critter");
    assert.equal(dir.critters.length, 1);

    // Fill to MAX_CRITTER_COUNT
    while (dir.critters.length < MAX_CRITTER_COUNT) {
      dir.spawnUnboxedCritter(500, 700, "bar", fx);
    }
    const g2 = gifts.spawnParachuteGift(500, 700, 1);
    const res2 = gifts.openGift(g2, world, dir, trees, fx, true);
    assert.equal(res2, "bonus");
    assert.equal(dir.critters.length, MAX_CRITTER_COUNT);
  });

  it("ChristmasTreeManager anchors 2 trees on Dock and bursts gifts when 6 ornaments are hung", () => {
    const world = new World(1200, 800);
    world.applySurfaces(
      { windows: [], bar: { id: 1, x: 200, y: 730, w: 800, h: 65 }, fullscreen: false },
      1200,
      800,
    );
    const trees = new ChristmasTreeManager();
    const fx = new FxPool();
    trees.syncSurfaces(world);
    assert.equal(trees.trees.length, 2);
    assert.equal(trees.trees[0].pileId, "bar");

    const tr = trees.trees[0];
    for (let i = 0; i < 6; i++) {
      trees.hangGift(tr, i, fx);
    }
    assert.ok(tr.burstTimer > 0);

    let dropped = 0;
    for (let i = 0; i < 60; i++) {
      trees.step(1 / 60, world, fx, {
        onDropGift: () => {
          dropped++;
        },
      });
    }
    assert.ok(dropped >= 4);
    assert.equal(tr.hungStyles.length, 0);
  });

  it("SnowplowManager sweeps snow clean and makes critters jump over it", () => {
    const world = new World(1000, 800);
    const barPile = world.applySurfaces(
      { windows: [], bar: { id: 1, x: 200, y: 730, w: 400, h: 65 }, fullscreen: false },
      1000,
      800,
    );
    void barPile;
    const bar = world.pileAt("bar")!;
    bar.h.fill(10);

    const snowballs = new SnowballManager();
    const dir = new CritterDirector();
    const fx = new FxPool();
    const critter = createCritter(1, "penguin", 400, 720, "bar");
    dir.critters.push(critter);

    const plows = new SnowplowManager();
    plows.dispatch(world, fx, true);
    assert.ok(plows.plows.length >= 1);

    let jumped = false;
    for (let i = 0; i < 300; i++) {
      plows.step(1 / 60, world, snowballs, dir, fx);
      if (critter.state === "falling" && critter.vy < -200) {
        jumped = true;
      }
    }
    assert.equal(jumped, true);
    assert.ok(bar.totalSnow() < 5);
  });

  it("insets trees away from Start/Tray corners and dispatches 1 plow on full-width Windows taskbar", () => {
    const world = new World(1200, 800);
    world.applySurfaces(
      { windows: [], bar: { id: 1, x: 0, y: 752, w: 1200, h: 48 }, fullscreen: false },
      1200,
      800,
    );
    const trees = new ChristmasTreeManager();
    trees.syncSurfaces(world);
    assert.equal(trees.trees.length, 2);
    assert.ok(trees.trees[0].x > 80);
    assert.ok(trees.trees[1].x < 1120);

    const fx = new FxPool();
    const plows = new SnowplowManager();
    plows.dispatch(world, fx, true);
    // Ground is fully occluded behind the full-width taskbar -> only 1 plow on bar!
    assert.equal(plows.plows.length, 1);
    assert.equal(plows.plows[0].pileId, "bar");
  });
});
