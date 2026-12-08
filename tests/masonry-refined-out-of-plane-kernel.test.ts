import assert from "node:assert/strict";
import test from "node:test";

import {
  MasonryElasticNoTensionLaw,
  MasonryNoTensionRectangularSection,
  MasonryOutOfPlaneBeamColumn,
} from "structural-checks-ts";

function close(actual: number | null, expected: number, tolerance: number): void {
  assert.notEqual(actual, null);
  assert.ok(Math.abs(actual! - expected) <= tolerance, `${actual} differs from ${expected}`);
}

const units = { force: "N" as const, length: "mm" as const };
const material = new MasonryElasticNoTensionLaw({
  units,
  elasticModulus: 2000,
  compressiveStrength: 6,
});
const section = new MasonryNoTensionRectangularSection({
  units,
  width: 1000,
  thickness: 300,
  material,
});

void test("masonry law has no tension and reaches its declared compression cap", () => {
  assert.equal(material.stress(-0.001), 0);
  assert.equal(material.stress(0.001), 2);
  assert.equal(material.stress(0.01), 6);
});

void test("exact section response preserves full and partial compression", () => {
  const full = section.evaluate(300000, 3000000);
  close(full.curvature, 3000000 / 4.5e12, 1e-14);
  close(full.maximumCompressiveStress, 1.2, 1e-12);
  close(full.compressedDepth, 300, 1e-12);
  const partial = section.evaluate(300000, 30000000);
  close(partial.compressedDepth, 150, 1e-12);
  close(partial.maximumCompressiveStress, 4, 1e-12);
  close(partial.curvature, 600000 / (2000 * 1000 * 150 ** 2), 1e-14);
  assert.equal(section.evaluate(300000, 36000000).admissible, false);
  assert.equal(section.evaluate(300000, 36000000).crushingOnset, true);
  assert.equal(section.evaluate(300000, 150000000).curvature, null);
});

void test("pinned wall combines top eccentricity, uniform wind and P-delta moments", () => {
  const result = new MasonryOutOfPlaneBeamColumn({
    units: { force: "N", length: "mm" },
    height: 3000,
    section,
    topAxialForce: 300000,
    topEccentricity: 10,
    uniformPressure: 0.001,
    segmentCount: 48,
  }).solve();
  assert.equal(result.status, "converged");
  const middle = result.stations[24]!;
  const top = result.stations[48]!;
  close(middle.firstOrderMoment, (300000 * 10) / 2 + (0.001 * 1000 * 3000 ** 2) / 8, 1e-6);
  close(top.firstOrderMoment, 3000000, 1e-6);
  assert.ok(middle.deflection > 0);
  assert.ok(middle.secondOrderMoment > 0);
  assert.ok(result.maximumDeflection > 0);
  assert.equal(result.compressionLimitExceeded, false);
});

void test("wind sign reversal reverses deflection without changing peak compression", () => {
  const solve = (sign: number) =>
    new MasonryOutOfPlaneBeamColumn({
      units: { force: "N", length: "mm" },
      height: 3000,
      section,
      topAxialForce: 300000,
      topEccentricity: sign * 10,
      uniformPressure: sign * 0.001,
      segmentCount: 32,
    }).solve();
  const positive = solve(1);
  const negative = solve(-1);
  assert.equal(positive.status, "converged");
  assert.equal(negative.status, "converged");
  close(positive.stations[16]!.deflection, -negative.stations[16]!.deflection, 1e-8);
  close(positive.maximumCompressiveStress, negative.maximumCompressiveStress!, 1e-8);
});

void test("full-contact wind deflection agrees with the closed-form beam-column solution", () => {
  const normalForce = 300000;
  const flexuralRigidity = (2000 * 1000 * 300 ** 3) / 12;
  const lineLoad = 0.001 * 1000;
  const height = 3000;
  const angle = (height * Math.sqrt(normalForce / flexuralRigidity)) / 2;
  const exactMiddle =
    ((lineLoad * flexuralRigidity) / normalForce ** 2) * (1 / Math.cos(angle) - 1) -
    (lineLoad * height ** 2) / (8 * normalForce);
  const result = new MasonryOutOfPlaneBeamColumn({
    units: { force: "N", length: "mm" },
    height,
    section,
    topAxialForce: normalForce,
    topEccentricity: 0,
    uniformPressure: 0.001,
    segmentCount: 64,
  }).solve();
  assert.equal(result.status, "converged");
  close(result.stations[32]!.deflection, exactMiddle, 0.001);
  close(result.stations[32]!.section.compressedDepth, 300, 1e-12);
});

void test("inadmissible load eccentricity cannot yield an equilibrium verdict", () => {
  const result = new MasonryOutOfPlaneBeamColumn({
    units: { force: "N", length: "mm" },
    height: 3000,
    section,
    topAxialForce: 300000,
    topEccentricity: 150,
    uniformPressure: 0,
  }).solve();
  assert.equal(result.status, "section-inadmissible");
  assert.equal(result.compressionLimitExceeded, null);
});

void test("an elastic continuation beyond crushing is marked as a limit exceedance", () => {
  const weakSection = new MasonryNoTensionRectangularSection({
    units,
    width: 1000,
    thickness: 300,
    material: new MasonryElasticNoTensionLaw({
      units,
      elasticModulus: 2000,
      compressiveStrength: 0.5,
    }),
  });
  const result = new MasonryOutOfPlaneBeamColumn({
    units: { force: "N", length: "mm" },
    height: 3000,
    section: weakSection,
    topAxialForce: 300000,
    topEccentricity: 0,
    uniformPressure: 0,
  }).solve();
  assert.equal(result.status, "compression-limit-exceeded");
  assert.equal(result.compressionLimitExceeded, true);
});
