import assert from "node:assert/strict";
import test from "node:test";

import {
  MasonryElasticNoTensionLaw,
  MasonryElastoplasticRectangularSection,
  MasonryOutOfPlaneCapacity,
} from "structural-checks-ts";

const units = { force: "N" as const, length: "mm" as const };
function section(strength: number) {
  const material = new MasonryElasticNoTensionLaw({
    units,
    elasticModulus: 2000,
    compressiveStrength: strength,
  });
  return new MasonryElastoplasticRectangularSection({
    units,
    width: 1000,
    thickness: 300,
    material,
  });
}

void test("centered elastic capacity reproduces Euler load independently", () => {
  const result = new MasonryOutOfPlaneCapacity({
    units,
    height: 3000,
    section: section(100),
    topAxialForce: 1000000,
    topEccentricity: 0,
    uniformPressure: 0,
    designUnitWeight: 0,
    elementCount: 16,
  }).solve({ forceTolerance: 100 });
  const euler = (Math.PI ** 2 * 2000 * 1000 * 300 ** 3) / (12 * 3000 ** 2);
  assert.equal(result.status, "verified");
  assert.ok(Math.abs(result.maximumTopForce! - euler) / euler < 1e-4);
  assert.equal(result.minimumTopForce, 0);
  assert.ok(Math.abs(result.limitMultiplier! - result.maximumTopForce! / 1000000) < 1e-10);
  assert.ok(Math.abs(result.phiTop! - result.maximumTopForce! / 30000000) < 1e-10);
  assert.ok(Math.abs(result.utilization! - 1000000 / result.maximumTopForce!) < 1e-10);
});

void test("stocky centered capacity approaches the finite compression limit", () => {
  const result = new MasonryOutOfPlaneCapacity({
    units,
    height: 500,
    section: section(6),
    topAxialForce: 200000,
    topEccentricity: 0,
    uniformPressure: 0,
    designUnitWeight: 0,
    elementCount: 4,
  }).solve({ forceTolerance: 100 });
  assert.equal(result.status, "verified");
  assert.ok(Math.abs(result.maximumTopForce! - 1800000) < 100);
  assert.ok(Math.abs(result.phiTop! - 1) < 1e-4);
});

void test("fixed wind and self-weight yield a lower and upper stable-load boundary", () => {
  const result = new MasonryOutOfPlaneCapacity({
    units,
    height: 3000,
    section: section(6),
    topAxialForce: 200000,
    topEccentricity: 10,
    uniformPressure: 0.001,
    designUnitWeight: 0.000018,
    elementCount: 8,
  }).solve({ forceTolerance: 100 });
  assert.equal(result.status, "verified");
  assert.ok(result.minimumTopForce! > 0);
  assert.ok(result.minimumTopForce! < 200000);
  assert.ok(result.maximumTopForce! > 200000);
  assert.equal(result.upperContinuation?.status, "found");
  assert.equal(result.lowerContinuation?.status, "found");
  assert.ok(Math.abs(result.phiBase! - (result.maximumTopForce! + 16200) / 1800000) < 1e-10);
});

void test("lower stability boundary keeps the applied top eccentricity in recovered nodes", () => {
  const result = new MasonryOutOfPlaneCapacity({
    units,
    height: 3000,
    section: new MasonryElastoplasticRectangularSection({
      units,
      width: 1000,
      thickness: 300,
      material: new MasonryElasticNoTensionLaw({
        units,
        elasticModulus: 1800,
        compressiveStrength: 5 / 3,
      }),
    }),
    topAxialForce: 90000,
    topEccentricity: 75,
    uniformPressure: 0.0011,
    designUnitWeight: 0.0000234,
    initialImperfection: 4,
    elementCount: 12,
  }).solve({ forceTolerance: 100, maxEvaluations: 80 });
  assert.equal(result.lowerContinuation?.status, "found");
  const nodes = result.lowerContinuation?.stable.nodes;
  assert.equal(nodes?.length, 13);
  const top = nodes?.at(-1);
  assert.equal(top?.status, "resolved");
  assert.ok(top?.section);
  assert.ok(Math.abs(top.section.moment / top.axialForce - 75) < 1e-6);
  assert.ok(nodes?.every((node) => node.status === "resolved"));
});

void test("zero design axial force has an absolute capacity and no multiplier", () => {
  const result = new MasonryOutOfPlaneCapacity({
    units,
    height: 3000,
    section: section(100),
    topAxialForce: 0,
    topEccentricity: 0,
    uniformPressure: 0,
    designUnitWeight: 0,
    elementCount: 8,
  }).solve({ forceTolerance: 100 });
  assert.equal(result.status, "verified");
  assert.equal(result.minimumTopForce, 0);
  assert.equal(result.limitMultiplier, null);
  assert.equal(result.utilization, 0);
  assert.ok(result.maximumTopForce! > 0);
});

void test("self-weight buckling stays below the independent sine Rayleigh bound", () => {
  const materialSection = section(100);
  const weight = 300000;
  const unitWeight = weight / (1000 * 300 * 3000);
  const result = new MasonryOutOfPlaneCapacity({
    units,
    height: 3000,
    section: materialSection,
    topAxialForce: 1000000,
    topEccentricity: 0,
    uniformPressure: 0,
    designUnitWeight: unitWeight,
    elementCount: 16,
  }).solve({ forceTolerance: 100 });
  const rigidity = (2000 * 1000 * 300 ** 3) / 12;
  const sineRayleighBound = (Math.PI ** 2 * rigidity) / 3000 ** 2 - weight / 2;
  assert.equal(result.status, "verified");
  assert.ok(result.maximumTopForce! < sineRayleighBound);
  assert.ok((sineRayleighBound - result.maximumTopForce!) / sineRayleighBound < 0.001);
});
