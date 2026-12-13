import assert from "node:assert/strict";
import test from "node:test";

import {
  MasonryElasticNoTensionLaw,
  MasonryElastoplasticRectangularSection,
  MasonryOutOfPlaneFrame,
} from "structural-checks-ts";

const units = { force: "N" as const, length: "mm" as const };
const material = new MasonryElasticNoTensionLaw({
  units,
  elasticModulus: 2000,
  compressiveStrength: 100,
});
const section = new MasonryElastoplasticRectangularSection({
  units,
  width: 1000,
  thickness: 300,
  material,
});

void test("mesh reproduces the analytical pinned elastic beam-column under wind", () => {
  const normal = 300000;
  const height = 3000;
  const rigidity = (2000 * 1000 * 300 ** 3) / 12;
  const angle = (height * Math.sqrt(normal / rigidity)) / 2;
  const expected =
    (rigidity / normal ** 2) * (1 / Math.cos(angle) - 1) - height ** 2 / (8 * normal);
  const frame = new MasonryOutOfPlaneFrame({
    units,
    height,
    section,
    topAxialForce: normal,
    topEccentricity: 0,
    uniformPressure: 0.001,
    designUnitWeight: 0,
    elementCount: 8,
  });
  const result = frame.solve();
  assert.equal(result.status, "stable");
  const middleDof = frame.freeDofs.indexOf(8);
  assert.ok(Math.abs(result.coordinates[middleDof]! - expected) < 0.00001);
});

void test("self-weight gives distinct element axial forces including zero top load", () => {
  const frame = new MasonryOutOfPlaneFrame({
    units,
    height: 3000,
    section,
    topAxialForce: 0,
    topEccentricity: 0,
    uniformPressure: 0,
    designUnitWeight: 0.000018,
    elementCount: 8,
  });
  const result = frame.solve();
  assert.equal(result.status, "stable");
  assert.ok(Math.abs(result.evaluation!.stations[0]!.axialForce - 15187.5) < 1e-8);
  assert.ok(Math.abs(result.evaluation!.stations.at(-1)!.axialForce - 1012.5) < 1e-8);
  assert.equal(result.nodes?.length, 9);
  assert.equal(result.nodes?.[0]?.heightFromBase, 0);
  assert.equal(result.nodes?.at(-1)?.heightFromBase, 3000);
  const baseNode = result.nodes[0];
  assert.ok(baseNode);
  assert.ok(Math.abs(baseNode.axialForce - 16200) < 1e-8);
  assert.equal(result.nodes?.at(-1)?.axialForce, 0);
  assert.equal(result.nodes?.at(-1)?.status, "zero-axial");
  assert.equal(result.nodes?.at(-1)?.section, null);
});

void test("recovered node moments satisfy the applied boundary couples and section equilibrium", () => {
  const frame = new MasonryOutOfPlaneFrame({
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
    bottomResultantEccentricity: -10,
    uniformPressure: 0.0011,
    designUnitWeight: 0.0000234,
    initialImperfection: 4,
    elementCount: 12,
  });
  const result = frame.solve();
  assert.equal(result.status, "stable");
  assert.equal(result.nodes?.length, 13);
  const totalWeight =
    frame.input.designUnitWeight *
    frame.input.section.width *
    frame.input.section.thickness *
    frame.input.height;
  for (const node of result.nodes ?? []) {
    assert.equal(node.status, "resolved");
    const z = node.heightFromBase;
    const firstOrderMoment =
      (frame.input.topAxialForce * frame.input.topEccentricity * z) / frame.input.height +
      (frame.input.topAxialForce + totalWeight) *
        frame.input.bottomResultantEccentricity *
        (1 - z / frame.input.height) +
      (frame.input.uniformPressure * frame.input.section.width * z * (frame.input.height - z)) / 2;
    const expected = firstOrderMoment + node.axialForce * node.deflection;
    assert.ok(
      Math.abs(node.section!.moment - expected) < 1e-4,
      `Node at ${z} mm: ${node.section!.moment} differs from ${expected}`,
    );
  }
  assert.ok(
    Math.abs(
      (result.nodes?.[0]?.section?.moment ?? Number.NaN) -
        (frame.input.topAxialForce + totalWeight) * frame.input.bottomResultantEccentricity,
    ) < 1e-4,
  );
  assert.ok(
    Math.abs(
      (result.nodes?.at(-1)?.section?.moment ?? Number.NaN) -
        frame.input.topAxialForce * frame.input.topEccentricity,
    ) < 1e-4,
  );
});

void test("base couple follows the total base resultant while self-weight remains fixed", () => {
  const topForce = 200000;
  const height = 3000;
  const unitWeight = 0.000018;
  const eccentricity = -12;
  const common = {
    units,
    height,
    section,
    topAxialForce: topForce,
    topEccentricity: 0,
    uniformPressure: 0,
    designUnitWeight: unitWeight,
    elementCount: 8,
  };
  const centered = new MasonryOutOfPlaneFrame(common);
  const eccentric = new MasonryOutOfPlaneFrame({
    ...common,
    bottomResultantEccentricity: eccentricity,
  });
  const weight = unitWeight * section.width * section.thickness * height;
  for (const multiplier of [0.5, 1, 1.5]) {
    const zero = centered.evaluate(centered.initialCoordinates(), multiplier);
    const shifted = eccentric.evaluate(eccentric.initialCoordinates(), multiplier);
    const bottomRotation = eccentric.freeDofs.indexOf(1);
    assert.ok(bottomRotation >= 0);
    assert.ok(
      Math.abs(
        shifted.residual[bottomRotation]! -
          zero.residual[bottomRotation]! +
          (multiplier * topForce + weight) * eccentricity,
      ) < 1e-8,
    );
    assert.ok(
      Math.abs(
        shifted.scalableDerivative[bottomRotation]! -
          zero.scalableDerivative[bottomRotation]! +
          topForce * eccentricity,
      ) < 1e-8,
    );
    for (let index = 0; index < shifted.residual.length; index += 1) {
      if (index !== bottomRotation) assert.equal(shifted.residual[index], zero.residual[index]);
    }
  }
});

void test("global tangent detects Euler bifurcation of a centered pinned member", () => {
  const rigidity = (2000 * 1000 * 300 ** 3) / 12;
  const euler = (Math.PI ** 2 * rigidity) / 3000 ** 2;
  const solve = (normal: number) =>
    new MasonryOutOfPlaneFrame({
      units,
      height: 3000,
      section,
      topAxialForce: normal,
      topEccentricity: 0,
      uniformPressure: 0,
      designUnitWeight: 0,
      elementCount: 16,
    }).solve();
  assert.equal(solve(0.9 * euler).status, "stable");
  assert.equal(solve(1.1 * euler).status, "unstable");
});

void test("imperfection creates a transverse response under axial compression", () => {
  const frame = new MasonryOutOfPlaneFrame({
    units,
    height: 3000,
    section,
    topAxialForce: 300000,
    topEccentricity: 0,
    uniformPressure: 0,
    designUnitWeight: 0,
    initialImperfection: 5,
    elementCount: 8,
  });
  const result = frame.solve();
  assert.equal(result.status, "stable");
  assert.ok(result.evaluation!.maximumDeflection > 5);
});

void test("reversing wind and eccentric top compression mirrors the meshed response", () => {
  const solve = (sign: number) =>
    new MasonryOutOfPlaneFrame({
      units,
      height: 3000,
      section,
      topAxialForce: 300000,
      topEccentricity: sign * 10,
      uniformPressure: sign * 0.001,
      designUnitWeight: 0,
      elementCount: 8,
    }).solve();
  const positive = solve(1);
  const negative = solve(-1);
  assert.equal(positive.status, "stable");
  assert.equal(negative.status, "stable");
  for (let index = 0; index < positive.evaluation!.stations.length; index += 1) {
    const first = positive.evaluation!.stations[index]!;
    const second = negative.evaluation!.stations[index]!;
    assert.ok(Math.abs(first.deflection + second.deflection) < 1e-8);
    assert.ok(Math.abs(first.moment + second.moment) < 1e-6);
    assert.ok(Math.abs(first.section.compressedDepth - second.section.compressedDepth) < 1e-8);
  }
});
