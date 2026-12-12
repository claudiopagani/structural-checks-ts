import assert from "node:assert/strict";
import test from "node:test";

import {
  MasonryPierModel,
  MasonryPierRefinedOutOfPlaneVerification,
} from "structural-checks-ts/applications/masonry-piers";

const units = { force: "N" as const, length: "mm" as const };
function model(inPlaneMoment = 0, withElasticModulus = true) {
  return new MasonryPierModel({
    id: "refined-wall",
    units,
    geometry: { height: 3000, length: 1000, thickness: 300 },
    material: { units, fm: 14.4, ...(withElasticModulus ? { E: 2000 } : {}), w: 0.000018 },
    actions: {
      axialForce: 200000,
      selfWeightFactor: 1,
      outOfPlaneVerticalLoadEccentricity: 10,
      outOfPlaneUniformPressure: 0.001,
      inPlaneMoment,
    },
    design: { scope: "existing", gammaM: 2, confidenceFactor: 1.2 },
  });
}

void test("refined wall reports capacity and stable design state separately", () => {
  const result = new MasonryPierRefinedOutOfPlaneVerification().verify({
    model: model(),
    initialImperfectionMm: 0,
    elementCount: 8,
    forceTolerance: 100,
    maxEvaluations: 140,
  });
  assert.equal(result.status, "ok");
  assert.equal(result.metadata.schemaVersion, "2.2.0");
  assert.equal(result.outputs.numerical?.maxEvaluations, 140);
  assert.equal(result.metadata.normativeConformityClaimed, false);
  assert.equal(result.checks.length, 2);
  const designState = result.outputs.designState;
  const upperStableState = result.outputs.upperStableBoundaryState;
  const lowerStableState = result.outputs.lowerStableBoundaryState;
  assert.ok(designState);
  assert.ok(upperStableState);
  assert.ok(lowerStableState);
  assert.ok(Array.isArray(designState.stations));
  assert.ok(Array.isArray(upperStableState.stations));
  assert.ok(Array.isArray(lowerStableState.stations));
  assert.equal(designState.nodes.length, 9);
  assert.equal(designState.nodes[0]?.heightFromBase, 0);
  assert.equal(designState.nodes.at(-1)?.heightFromBase, 3000);
  assert.ok(designState.nodes.every((node) => node.status === "resolved"));
  assert.ok((result.capacity as number) > (result.demand as number));
  const designStation = designState.stations[0]!;
  const z = designStation.heightFromBase;
  const expectedFirstOrder = (200000 * 10 * z) / 3000 + (0.001 * 1000 * z * (3000 - z)) / 2;
  assert.ok(Math.abs(designStation.appliedFirstOrderMoment - expectedFirstOrder) < 1e-8);
  const upperPath = result.outputs.upperPath;
  const lowerPath = result.outputs.lowerPath;
  assert.ok(upperPath);
  assert.ok(lowerPath);
  assert.ok(upperPath.length > 2);
  assert.ok(lowerPath.length > 2);
  assert.equal(new Set(upperPath.map((step) => step.id)).size, upperPath.length);
  assert.ok(upperPath.some((step) => step.status === "stable" && step.state !== null));
  assert.ok(upperPath.some((step) => step.status !== "stable" && step.state === null));
  for (const step of [...upperPath, ...lowerPath]) {
    if (step.status !== "stable" && step.status !== "unstable") {
      assert.equal(step.state, null);
    }
  }
  assert.ok(
    upperPath.some((step) =>
      step.state?.stations.some(
        (station) => station.compressionInterval.from <= station.compressionInterval.to,
      ),
    ),
  );
});

void test("signed total-base eccentricity reaches the base and includes factored self-weight", () => {
  const eccentricity = -12;
  const result = new MasonryPierRefinedOutOfPlaneVerification().verify({
    model: model(),
    initialImperfectionMm: 0,
    bottomResultantEccentricityMm: eccentricity,
    elementCount: 16,
    forceTolerance: 100,
  });
  assert.equal(result.status, "ok");
  assert.equal(result.outputs.actions?.bottomResultantEccentricity, eccentricity);
  const design = result.outputs.designState;
  const upper = result.outputs.upperStableBoundaryState;
  assert.ok(design);
  assert.ok(upper);
  const centered = new MasonryPierRefinedOutOfPlaneVerification().verify({
    model: model(),
    initialImperfectionMm: 0,
    elementCount: 16,
    forceTolerance: 100,
  });
  assert.equal(centered.status, "ok");
  assert.ok(result.outputs.capacity?.maximumTopForce);
  assert.ok(centered.outputs.capacity?.maximumTopForce);
  assert.ok(
    Math.abs(result.outputs.capacity.maximumTopForce - centered.outputs.capacity.maximumTopForce) >
      100,
  );
  const weight = 0.000018 * 1000 * 300 * 3000;
  for (const state of [design, upper]) {
    const base = state.nodes[0]!;
    const top = state.nodes.at(-1)!;
    assert.equal(base.axialForce, state.topAxialForce + weight);
    assert.ok(Math.abs(base.appliedFirstOrderMoment - base.axialForce * eccentricity) < 1e-8);
    assert.ok(Math.abs(top.appliedFirstOrderMoment - state.topAxialForce * 10) < 1e-8);
    assert.ok(base.moment !== null);
    assert.ok(Math.abs(base.moment / base.axialForce - eccentricity) < 1);
  }
});

void test("in-plane bending is explicitly outside the refined verification", () => {
  const result = new MasonryPierRefinedOutOfPlaneVerification().verify({
    model: model(1000000),
    initialImperfectionMm: 0,
  });
  assert.equal(result.status, "not-supported");
  assert.equal(result.capacity, null);
});

void test("missing elastic modulus cannot produce a refined verdict", () => {
  const result = new MasonryPierRefinedOutOfPlaneVerification().verify({
    model: model(0, false),
    initialImperfectionMm: 0,
  });
  assert.equal(result.status, "not-analyzed");
});

void test("rigid end zones are rejected when the refined model assumes full-height pinned ends", () => {
  const wall = model();
  wall.idealization.rigidEndZoneTop = 200;
  const result = new MasonryPierRefinedOutOfPlaneVerification().verify({
    model: wall,
    initialImperfectionMm: 0,
  });
  assert.equal(result.status, "not-supported");
  const overridden = model();
  overridden.idealization.flexuralRigidity = 1e12;
  assert.equal(
    new MasonryPierRefinedOutOfPlaneVerification().verify({
      model: overridden,
      initialImperfectionMm: 0,
    }).status,
    "not-supported",
  );
});

void test("declared transverse walls remain outside the pinned refined model", () => {
  const wall = model();
  wall.geometry.transverseWallSpacing = 3000;
  wall.design.transverseWallsQualified = true;
  assert.equal(
    new MasonryPierRefinedOutOfPlaneVerification().verify({
      model: wall,
      initialImperfectionMm: 0,
    }).status,
    "not-supported",
  );
});

void test("zero design top compression has absolute capacity and null path multipliers", () => {
  const wall = model();
  wall.actions.axialForce = 0;
  wall.actions.outOfPlaneUniformPressure = 0;
  wall.actions.outOfPlaneVerticalLoadEccentricity = 0;
  const result = new MasonryPierRefinedOutOfPlaneVerification().verify({
    model: wall,
    initialImperfectionMm: 0,
    elementCount: 8,
  });
  assert.equal(result.status, "ok");
  assert.equal(result.outputs.capacity?.limitMultiplier, null);
  assert.equal(result.outputs.capacity?.minimumTopForce, 0);
  assert.ok(result.outputs.capacity?.maximumTopForce);
  assert.ok(result.outputs.upperPath?.every((step) => step.loadMultiplier === null));
});
