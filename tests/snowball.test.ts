import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { MAX_CRITTER_BALLS, SnowballManager } from "../src/snowball.ts";
import { World } from "../src/world.ts";

describe("SnowballManager", () => {
  it("falling snowball lands and rests on a pile", () => {
    const world = new World(1000, 800);
    const mgr = new SnowballManager();
    const b = mgr.spawnBall(300, 720, 10, null, "fall");
    b.dropStartY = 720;

    for (let i = 0; i < 90; i++) {
      mgr.step(1 / 60, world);
    }
    assert.equal(mgr.balls.length, 1);
    assert.equal(mgr.balls[0].state, "rest");
    assert.equal(mgr.balls[0].pileId, "ground");
  });

  it("stacking 3 snowballs converts them into a Snowman", () => {
    const world = new World(1000, 800);
    const mgr = new SnowballManager();

    // Bottom resting ball on ground
    const b1 = mgr.spawnBall(400, 800 - 14 + 1.5, 14, "ground", "rest");
    // Drop 2nd ball right onto b1
    const b2 = mgr.spawnBall(400, b1.y - 40, 11, null, "fall");
    b2.dropStartY = b2.y;
    for (let i = 0; i < 60; i++) mgr.step(1 / 60, world);
    assert.equal(mgr.balls.length, 2);
    assert.equal(b2.state, "rest");
    assert.equal(b2.stackedOnId, b1.id);

    // Drop 3rd ball onto b2 -> should create Snowman!
    let built = false;
    const b3 = mgr.spawnBall(400, b2.y - 40, 8, null, "fall");
    b3.dropStartY = b3.y;
    for (let i = 0; i < 60; i++) {
      mgr.step(1 / 60, world, {
        onSnowmanBuilt: () => {
          built = true;
        },
      });
    }
    assert.equal(built, true);
    assert.equal(mgr.snowmen.length, 1);
    assert.equal(mgr.balls.length, 0);
  });

  it("shatters on hard landing from high altitude", () => {
    const world = new World(1000, 800);
    const mgr = new SnowballManager();
    const b = mgr.spawnBall(500, 100, 12, null, "fall");
    b.dropStartY = 100;

    let shattered = false;
    for (let i = 0; i < 120; i++) {
      mgr.step(1 / 60, world, {
        onShatter: () => {
          shattered = true;
        },
      });
    }
    assert.equal(shattered, true);
    assert.equal(mgr.balls.length, 0);
  });

  it("continuous horizontal cursor sweep rolls and grows a single snowball smoothly", () => {
    const world = new World(1000, 800);
    const ground = world.pileAt("ground")!;
    for (let x = 150; x <= 600; x += 4) {
      ground.add(x, 12);
    }
    const beforeSnow = ground.totalSnow();
    const mgr = new SnowballManager();

    let cx = 200;
    for (let i = 0; i < 16; i++) {
      const cdx = 18;
      cx += cdx;
      mgr.handleCursorSweep(cx, 792, cdx / (1 / 60), cdx, world);
      mgr.step(1 / 60, world);
    }

    assert.equal(mgr.balls.length, 1);
    assert.ok(mgr.balls[0].r > 10, `expected snowball to grow > 10px, got ${mgr.balls[0].r}`);
    assert.ok(mgr.balls[0].x > 400, `expected snowball to track sweep > 400, got ${mgr.balls[0].x}`);
    assert.ok(ground.totalSnow() < beforeSnow - 15, "expected snow trench carved along path");
  });

  it("rolling snowball coasts forward with inertia and decelerates to rest", () => {
    const world = new World(1000, 800);
    const ground = world.pileAt("ground")!;
    for (let x = 150; x <= 700; x += 4) {
      ground.add(x, 8);
    }
    const mgr = new SnowballManager();
    let cx = 220;
    for (let i = 0; i < 6; i++) {
      const cdx = 14;
      cx += cdx;
      mgr.handleCursorSweep(cx, 794, cdx / (1 / 60), cdx, world);
      mgr.step(1 / 60, world);
    }
    assert.equal(mgr.balls.length, 1);
    const releaseX = mgr.balls[0].x;
    assert.ok(mgr.balls[0].vx > 50, `expected positive coast velocity, got ${mgr.balls[0].vx}`);

    // Release cursor and let inertia roll it to a gentle stop
    for (let i = 0; i < 120; i++) {
      mgr.step(1 / 60, world);
    }
    assert.ok(mgr.balls[0].x > releaseX + 20, "expected snowball to coast forward after release");
    assert.equal(mgr.balls[0].vx, 0, "expected snowball to come to rest");
  });

  it("rolling a snowball into another resting snowball chain-pushes it forward", () => {
    const world = new World(1000, 800);
    const ground = world.pileAt("ground")!;
    for (let x = 200; x <= 600; x += 4) {
      ground.add(x, 6);
    }
    const mgr = new SnowballManager();
    const b1 = mgr.spawnBall(300, ground.surfaceY(300) - 10 + 1.8, 10, "ground", "rest");
    const b2 = mgr.spawnBall(332, ground.surfaceY(332) - 10 + 1.8, 10, "ground", "rest");
    const b2Start = b2.x;

    let cx = b1.x;
    for (let i = 0; i < 8; i++) {
      const cdx = 10;
      cx += cdx;
      mgr.handleCursorSweep(cx, 792, cdx / (1 / 60), cdx, world);
      mgr.step(1 / 60, world);
    }

    assert.ok(b2.x > b2Start + 20, `expected ahead ball to be pushed forward, got ${b2.x}`);
  });

  it("caps critter snowballs at MAX_CRITTER_BALLS, melts them over time, and resets cycle", () => {
    const world = new World(1000, 800);
    const ground = world.pileAt("ground")!;
    const mgr = new SnowballManager();

    for (let i = 0; i < MAX_CRITTER_BALLS; i++) {
      mgr.spawnBall(250 + i * 80, ground.surfaceY(250 + i * 80) - 9, 9, "ground", "rest");
    }
    mgr.step(1 / 60, world);
    assert.equal(mgr.ballCycleMelting, true);
    assert.equal(mgr.canCritterSpawnBall(), false);

    // Advance 22 seconds so resting snowballs age past 14s and melt away
    for (let i = 0; i < 22 * 60; i++) {
      mgr.step(1 / 60, world);
    }
    assert.equal(mgr.balls.length, 0);
    assert.equal(mgr.ballCycleMelting, false);
    assert.equal(mgr.canCritterSpawnBall(), true);
  });
});
