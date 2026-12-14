import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createCritter } from "../src/critters/base.ts";
import { CritterDirector, MAX_CRITTER_COUNT } from "../src/critters/director.ts";
import { PropCardManager } from "../src/festive/cards.ts";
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

  it("PropCardManager grants cards from gifts and activates interactive props", () => {
    const world = new World(1200, 800);
    world.applySurfaces(
      { windows: [], bar: { id: 1, x: 200, y: 730, w: 800, h: 65 }, fullscreen: false },
      1200,
      800,
    );
    const dir = new CritterDirector();
    const trees = new ChristmasTreeManager();
    const snowballs = new SnowballManager();
    const gifts = new GiftManager();
    const cards = new PropCardManager();
    const fx = new FxPool();

    cards.setEnabled(true);
    assert.equal(cards.slots.length, 2);

    const critter = createCritter(1, "tuxcat", 500, 730, "bar");
    dir.critters.push(critter);

    // Use starter cocoa card on critter
    const cocoaSlot = cards.slots.find((s) => s.kind === "cocoa")!;
    assert.equal(cards.useCard(cocoaSlot.id, 500, 720, world, dir, snowballs, fx), true);
    assert.equal(critter.activeProp?.kind, "cocoa");

    // Grant & use snowman card
    cards.grantCard("snowman");
    const smSlot = cards.slots.find((s) => s.kind === "snowman")!;
    assert.equal(cards.useCard(smSlot.id, 460, 725, world, dir, snowballs, fx), true);
    assert.equal(snowballs.snowmen.length, 1);

    // Opening a gift launches a flying card into the hand
    const g = gifts.spawnParachuteGift(520, 700, 0);
    gifts.openGift(g, world, dir, trees, fx, true, cards);
    assert.ok(cards.flying.length >= 1);
    for (let i = 0; i < 45; i++) {
      cards.step(1 / 60, null, 1200, 800, 730);
    }
    assert.equal(cards.flying.length, 0);
    const totalCards = cards.slots.reduce((sum, s) => sum + s.count, 0);
    assert.ok(totalCards >= 2, `expected at least 2 total cards in hand, got ${totalCards}`);
  });

  it("PropCardManager defaults to OFF and unwrapping gifts triggers direct interactions without cards", () => {
    const world = new World(1200, 800);
    world.applySurfaces(
      { windows: [], bar: { id: 1, x: 200, y: 730, w: 800, h: 65 }, fullscreen: false },
      1200,
      800,
    );
    const dir = new CritterDirector();
    const trees = new ChristmasTreeManager();
    const snowballs = new SnowballManager();
    const gifts = new GiftManager();
    const cards = new PropCardManager();
    const fx = new FxPool();

    // Default OFF
    assert.equal(cards.enabled, false);
    assert.equal(cards.slots.length, 0);

    // Fill to MAX_CRITTER_COUNT so gift always triggers direct prop interaction
    for (let i = 0; i < MAX_CRITTER_COUNT; i++) {
      dir.critters.push(createCritter(i + 1, "puppy", 320 + i * 70, 730, "bar"));
    }
    const opener = dir.critters[0];
    const g = gifts.spawnParachuteGift(opener.x, 710, 0);
    const res = gifts.openGift(g, world, dir, trees, fx, true, cards, snowballs, opener);
    assert.equal(res, "bonus");
    assert.equal(cards.slots.length, 0);
    assert.equal(cards.flying.length, 0);
  });
});
