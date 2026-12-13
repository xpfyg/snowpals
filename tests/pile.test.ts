import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { Pile } from "../src/pile.ts";

describe("Pile", () => {
  it("caps snow accumulation at max height", () => {
    const p = new Pile("bar", "bar", 100, 900, 200, 12);
    for (let i = 0; i < 100; i++) {
      p.add(150, 5);
    }
    assert.ok(p.heightAt(150) <= 12 + 1e-6);
    assert.ok(p.heightAt(150) > 11);
  });

  it("conserves total snow during relax", () => {
    const p = new Pile("w:1", "window", 0, 400, 80, 18);
    // Create a tall central spike
    p.h[10] = 16;
    p.h[11] = 14;
    const before = p.totalSnow();
    for (let i = 0; i < 30; i++) {
      p.relax(1 / 60);
    }
    const after = p.totalSnow();
    assert.ok(Math.abs(before - after) < 1e-3, `expected ${before} ≈ ${after}`);
    // Spike should have spread to neighbors
    assert.ok(p.h[9] > 0.5 && p.h[12] > 0.5);
  });

  it("ignores occluded columns when adding and reading height", () => {
    const p = new Pile("w:2", "window", 0, 300, 40, 18);
    p.occ[3] = 1;
    const wx = p.colX(3);
    p.add(wx, 10);
    assert.equal(p.h[3], 0);
    assert.equal(p.isOccludedAt(wx), true);
  });

  it("tapers edge caps smoothly and dents footprints on snow", () => {
    const p = new Pile("bar", "bar", 100, 900, 400, 15);
    const mid = Math.floor(p.count / 2);
    assert.ok(p.caps[0] < p.caps[mid], "left edge cap should taper below center");
    assert.ok(p.caps[p.count - 1] < p.caps[mid], "right edge cap should taper below center");

    p.h[mid] = 10;
    p.dent(p.colX(mid), 2.0);
    assert.ok(p.h[mid] < 9.0, "dent should compress snow at footprint");
  });
});
