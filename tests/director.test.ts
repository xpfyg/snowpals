import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { ALL_CRITTER_KINDS, createCritter } from "../src/critters/base.ts";
import {
  CritterDirector,
  INITIAL_CRITTER_COUNT,
  MAX_CRITTER_COUNT,
} from "../src/critters/director.ts";
import { FxPool } from "../src/fx.ts";
import { MAX_SNOWMEN, SnowballManager } from "../src/snowball.ts";
import { World } from "../src/world.ts";

describe("CritterDirector", () => {
  it("supports 14 distinct critter kinds and spawns 3 on Dock bar by default", () => {
    assert.equal(ALL_CRITTER_KINDS.length, 14);
    assert.ok(ALL_CRITTER_KINDS.includes("tuxcat"));
    assert.ok(ALL_CRITTER_KINDS.includes("puppy"));
    const world = new World(1400, 900);
    world.applySurfaces(
      { windows: [], bar: { id: 1, x: 200, y: 830, w: 1000, h: 65 }, fullscreen: false },
      1400,
      900,
    );
    const dir = new CritterDirector();
    dir.ensureSpawned(world, true);
    assert.equal(dir.critters.length, INITIAL_CRITTER_COUNT);
    for (const c of dir.critters) {
      assert.equal(c.pileId, "bar");
    }
  });

  it("relocates fallback-ground critters onto Dock bar once bar arrives", () => {
    const world = new World(1400, 900);
    const dir = new CritterDirector();
    dir.ensureSpawned(world, true);
    assert.equal(dir.critters[0].pileId, "ground");

    world.applySurfaces(
      { windows: [], bar: { id: 1, x: 200, y: 830, w: 1000, h: 65 }, fullscreen: false },
      1400,
      900,
    );
    dir.ensureSpawned(world, true);
    for (const c of dir.critters) {
      assert.equal(c.pileId, "bar");
    }
  });

  it("pairs two critters for a snowball fight without requiring thick natural snow", () => {
    const world = new World(1000, 800);
    const dir = new CritterDirector();
    const a = createCritter(1, "penguin", 200, 800, "ground");
    const b = createCritter(2, "fox", 320, 800, "ground");
    dir.critters.push(a, b);

    const pair = dir.findFightPair(world);
    assert.ok(pair !== null);
    assert.equal(pair[0].id, 1);
    assert.equal(pair[1].id, 2);

    // Too far apart (> 420 px)
    b.x = 760;
    assert.equal(dir.findFightPair(world), null);
  });

  it("unboxes new critters up to MAX_CRITTER_COUNT (6) and resets cleanly to 3", () => {
    const world = new World(1400, 900);
    world.applySurfaces(
      { windows: [], bar: { id: 1, x: 200, y: 830, w: 1000, h: 65 }, fullscreen: false },
      1400,
      900,
    );
    const dir = new CritterDirector();
    const fx = new FxPool();
    for (let i = 0; i < MAX_CRITTER_COUNT; i++) {
      const c = dir.spawnUnboxedCritter(300, 700, "bar", fx);
      assert.ok(c !== null);
    }
    assert.equal(dir.critters.length, MAX_CRITTER_COUNT);
    assert.equal(dir.spawnUnboxedCritter(300, 700, "bar", fx), null);

    dir.resetToDefault(world, fx);
    assert.equal(dir.critters.length, INITIAL_CRITTER_COUNT);
  });

  it("deploys Christmas parachute when dropped from high altitude", () => {
    const world = new World(1000, 800);
    const dir = new CritterDirector();
    const snowballs = new SnowballManager();
    const fx = new FxPool();
    const c = createCritter(1, "shiba", 400, 120, null);
    c.state = "falling";
    c.vy = 240;
    dir.critters.push(c);

    dir.step(1 / 60, 1.0, world, snowballs, fx, null);
    assert.equal(c.parachute, true);
  });

  it("drops critters to ground when their window pile vanishes", () => {
    const world = new World(1000, 800);
    world.applySurfaces(
      { windows: [{ id: 5, x: 100, y: 300, w: 300, h: 200 }], bar: null, fullscreen: false },
      1000,
      800,
    );
    const dir = new CritterDirector();
    const snowballs = new SnowballManager();
    const fx = new FxPool();
    dir.critters.push(createCritter(1, "bunny", 200, 300, "w:5"));

    world.applySurfaces({ windows: [], bar: null, fullscreen: false }, 1000, 800);
    dir.shakePile("w:5");
    assert.equal(dir.critters[0].state, "falling");

    for (let i = 0; i < 420; i++) {
      dir.step(1 / 60, i / 60, world, snowballs, fx, null);
    }
    assert.equal(dir.critters[0].pileId, "ground");
  });

  it("critter autonomously rolls a growing snowball and can build a snowman solo", () => {
    const world = new World(1200, 800);
    world.applySurfaces(
      { windows: [], bar: { id: 1, x: 200, y: 730, w: 800, h: 65 }, fullscreen: false },
      1200,
      800,
    );
    const bar = world.pileAt("bar")!;
    for (let x = 240; x <= 900; x += 4) bar.add(x, 6);

    const dir = new CritterDirector();
    const snowballs = new SnowballManager();
    const fx = new FxPool();
    const critter = createCritter(1, "puppy", 350, bar.surfaceY(350), "bar");
    dir.critters.push(critter);

    assert.equal(dir.startAutonomousRoll(critter, world, snowballs, true), true);
    assert.equal(critter.state, "roll_ball");
    assert.equal(snowballs.balls.length, 1);

    for (let i = 0; i < 480; i++) {
      dir.step(1 / 60, i / 60, world, snowballs, fx, null);
    }
    assert.equal(snowballs.snowmen.length, 1);
  });

  it("stops building snowmen at MAX_SNOWMEN and lets critters topple snowmen to cycle", () => {
    const world = new World(1200, 800);
    world.applySurfaces(
      { windows: [], bar: { id: 1, x: 200, y: 730, w: 800, h: 65 }, fullscreen: false },
      1200,
      800,
    );
    const bar = world.pileAt("bar")!;
    const dir = new CritterDirector();
    const snowballs = new SnowballManager();
    const fx = new FxPool();

    for (let i = 0; i < MAX_SNOWMEN; i++) {
      snowballs.addBuiltSnowman(350 + i * 260, "bar", world);
    }
    assert.equal(snowballs.canCritterBuildSnowman(), false);

    const critter = createCritter(1, "fox", 300, bar.surfaceY(300), "bar");
    dir.critters.push(critter);
    assert.equal(dir.startAutonomousRoll(critter, world, snowballs, true), false);

    // Topple both snowmen via critter
    for (const sm of [...snowballs.snowmen]) {
      assert.equal(dir.startToppleSnowman(critter, sm.id, world, snowballs), true);
      for (let i = 0; i < 420; i++) {
        dir.step(1 / 60, i / 60, world, snowballs, fx, null);
        snowballs.step(1 / 60, world);
      }
    }
    assert.equal(snowballs.snowmen.length, 0);
    assert.equal(snowballs.snowmanCycleClearing, false);
    assert.equal(snowballs.canCritterBuildSnowman(), true);
  });
});
