import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { SnowballManager } from "../src/snowball.ts";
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
});
