import assert from "node:assert/strict";
import test from "node:test";

import {
  MasonryElasticNoTensionLaw,
  MasonryElastoplasticRectangularSection,
} from "structural-checks-ts";

const units = { force: "N" as const, length: "mm" as const };
const material = new MasonryElasticNoTensionLaw({
  units,
  elasticModulus: 2000,
  compressiveStrength: 6,
});
const section = new MasonryElastoplasticRectangularSection({
  units,
  width: 1000,
  thickness: 300,
  material,
});

void test("centered elastic section has exact force, stiffness and no plastic fibers", () => {
  const state = section.evaluate(300000, 0);
  assert.ok(Math.abs(state.axialStrain - 0.0005) < 1e-12);
  assert.ok(Math.abs(state.moment) < 1e-6);
  assert.ok(Math.abs(state.momentTangent - 4.5e12) < 1);
  assert.equal(state.compressedDepth, 300);
  assert.deepEqual(state.compressionInterval, { from: -150, to: 150 });
  assert.equal(state.plasticDepth, 0);
});

void test("yielding and no-tension response agree with independent fine integration", () => {
  const state = section.evaluate(300000, 0.00004);
  const count = 100000;
  const dx = 300 / count;
  let normal = 0;
  let moment = 0;
  for (let index = 0; index < count; index += 1) {
    const x = -150 + (index + 0.5) * dx;
    const stress = material.stress(state.axialStrain + state.curvature * x);
    normal += stress * 1000 * dx;
    moment += stress * 1000 * dx * x;
  }
  assert.ok(Math.abs(normal - 300000) < 1);
  assert.ok(Math.abs(moment - state.moment) < 100);
  assert.ok(state.compressedDepth < 300);
  assert.ok(
    Math.abs(
      state.compressionInterval.to - state.compressionInterval.from - state.compressedDepth,
    ) < 1e-8,
  );
  assert.equal(state.compressionInterval.to, 150);
  assert.ok(state.plasticDepth > 0);
  assert.ok(state.momentTangent >= 0);
  assert.ok(state.moment < section.plasticMomentCapacity(300000));
});

void test("perfect-plastic section domain is symmetric and vanishes at axial bounds", () => {
  assert.equal(section.axialCapacity, 1800000);
  assert.equal(section.plasticMomentCapacity(0), 0);
  assert.equal(section.plasticMomentCapacity(section.axialCapacity), 0);
  assert.ok(Math.abs(section.plasticMomentCapacity(300000) - 37500000) < 1e-6);
  const positive = section.evaluate(300000, 0.00004);
  const negative = section.evaluate(300000, -0.00004);
  assert.ok(Math.abs(positive.moment + negative.moment) < 1e-6);
  assert.ok(Math.abs(positive.compressionInterval.from + negative.compressionInterval.to) < 1e-8);
  assert.ok(Math.abs(positive.compressionInterval.to + negative.compressionInterval.from) < 1e-8);
});
