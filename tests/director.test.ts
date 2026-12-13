import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createCritter } from "../src/critters/base.ts";
import { CritterDirector } from "../src/critters/director.ts";
import { FxPool } from "../src/fx.ts";
import { SnowballManager } from "../src/snowball.ts";
import { World } from "../src/world.ts";

describe("CritterDirector", () => {
  it("pairs two critters for a snowball fight only when distance and snow height qualify", () => {
    const world = new World(1000, 800);
    const dir = new CritterDirector();
    const a = createCritter(1, "penguin", 200, 800, "ground");
    const b = createCritter(2, "fox", 320, 800, "ground");
    dir.critters.push(a, b);

    // Not enough snow yet
    assert.equal(dir.findFightPair(world), null);

    // Add snow under both
    world.pileAt("ground")!.h.fill(5);
    const pair = dir.findFightPair(world);
    assert.ok(pair !== null);
    assert.equal(pair[0].id, 1);
    assert.equal(pair[1].id, 2);

    // Too far apart (> 320 px)
    b.x = 700;
    assert.equal(dir.findFightPair(world), null);
  });

  it("requires sufficient snow depth (> 6) to start building a snowman and prefers bear", () => {
    const world = new World(1000, 800);
    const snowballs = new SnowballManager();
    const dir = new CritterDirector();
    dir.critters.push(
      createCritter(1, "penguin", 260, 800, "ground"),
      createCritter(2, "bear", 340, 800, "ground"),
    );

    world.pileAt("ground")!.h.fill(4);
    assert.equal(dir.findBuildPair(world, snowballs), null);

    world.pileAt("ground")!.h.fill(9);
    const job = dir.findBuildPair(world, snowballs);
    assert.ok(job !== null);
    assert.equal(job.lead.kind, "bear");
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

    // Window disappears
    world.applySurfaces({ windows: [], bar: null, fullscreen: false }, 1000, 800);
    dir.shakePile("w:5");
    assert.equal(dir.critters[0].state, "falling");

    for (let i = 0; i < 120; i++) {
      dir.step(1 / 60, world, snowballs, fx, null);
    }
    assert.equal(dir.critters[0].pileId, "ground");
  });
});
