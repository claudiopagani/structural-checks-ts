import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

import {
  MasonryPierModel,
  MasonryPierVerticalVerification,
  combineMasonryPierActions,
  minimumMasonryPierConstructionEccentricity,
  seedMasonryPierCharacteristicActions,
  type MasonryPierModelOptions,
} from "structural-checks-ts/applications/masonry-piers";
import {
  NTC2018_MASONRY_WALL_STABILITY_REFERENCES,
  ntc2018MasonryGammaM,
  ntc2018MasonryWallPhi,
} from "structural-checks-ts/norms/ntc2018";

const units = { force: "N" as const, length: "mm" as const };

function close(actual: number | null, expected: number, tolerance = 1e-8): void {
  assert.notEqual(actual, null);
  assert.ok(Math.abs(actual! - expected) <= tolerance, `${actual} differs from ${expected}`);
}

function model(overrides: Partial<MasonryPierModelOptions> = {}): MasonryPierModel {
  return new MasonryPierModel({
    id: "wall-1",
    units,
    geometry: { height: 3000, length: 1000, thickness: 300 },
    material: { units, fm: 6, w: 0.000018 },
    actions: {
      axialForce: 200000,
      selfWeightFactor: 1,
      outOfPlaneVerticalLoadEccentricity: 10,
      outOfPlaneMoment: 0,
      inPlaneMoment: 0,
    },
    design: { scope: "existing", gammaM: 2, confidenceFactor: 1.2 },
    ...overrides,
  });
}

function section(result: ReturnType<MasonryPierVerticalVerification["verify"]>, id: string) {
  const sections = result.outputs.sections as Array<Record<string, number | string | null>>;
  const found = sections.find((item) => item.id === id);
  assert.ok(found, `Missing ${id} section`);
  return found;
}

void test("NTC Table 4.5.III reproduces nodes, interpolation and empty-cell boundaries", () => {
  close(ntc2018MasonryWallPhi(10, 0.5), 0.61);
  close(ntc2018MasonryWallPhi(7.5, 0.25), 0.7875);
  close(ntc2018MasonryWallPhi(15, 1.5), 0.17);
  assert.equal(ntc2018MasonryWallPhi(20, 1.5), null);
  assert.equal(ntc2018MasonryWallPhi(17.5, 1.25), null);
  assert.equal(ntc2018MasonryWallPhi(21, 0), null);
  assert.equal(ntc2018MasonryWallPhi(10, 2.01), null);
});

void test("NTC Table 4.5.II selects the material partial factor", () => {
  assert.equal(ntc2018MasonryGammaM(1, "I", "performance"), 2);
  assert.equal(ntc2018MasonryGammaM(2, "I", "performance"), 2.5);
  assert.equal(ntc2018MasonryGammaM(1, "I", "prescribed"), 2.2);
  assert.equal(ntc2018MasonryGammaM(2, "I", "prescribed"), 2.7);
  assert.equal(ntc2018MasonryGammaM(1, "II", "prescribed"), 2.5);
  assert.equal(ntc2018MasonryGammaM(2, "II", "performance"), 3);
});

void test("runtime normative references match versioned identifier evidence", async () => {
  const evidence = JSON.parse(
    await readFile(
      new URL("../evidence/ntc2018-masonry-wall-stability-references.json", import.meta.url),
      "utf8",
    ),
  ) as {
    observedCorpusRevision: string;
    references: Array<{ citation: string; unitId: string; assetIds: string[] }>;
  };
  const runtime = Object.values(NTC2018_MASONRY_WALL_STABILITY_REFERENCES);
  assert.equal(runtime.length, evidence.references.length);
  for (const [index, reference] of runtime.entries()) {
    assert.equal(reference.corpusRevision, evidence.observedCorpusRevision);
    assert.equal(reference.citation, evidence.references[index]?.citation);
    assert.equal(reference.unitId, evidence.references[index]?.unitId);
    assert.deepEqual(reference.assetIds, evidence.references[index]?.assetIds);
  }
});

void test("top, bottom and mid-height use their actual axial forces and table factors", () => {
  const result = new MasonryPierVerticalVerification().verify({ model: model() });
  assert.equal(result.status, "ok");
  const top = section(result, "top");
  const bottom = section(result, "bottom");
  const middle = section(result, "maximum-out-of-plane-moment");
  close(top.axialForce as number, 200000);
  close(bottom.axialForce as number, 216200);
  close(middle.axialForce as number, 208100);
  close(top.phi as number, 0.61);
  close(bottom.eccentricityOutOfPlane as number, 15);
  close(bottom.phi as number, 0.71);
  close(middle.phi as number, 0.71);
  close(top.phiL as number, 1);
  close(top.axialResistance as number, 457500);
  close(top.eccentricityRatio as number, 0.5);
  close(top.reducedStrength as number, 1.525);
  close(bottom.axialResistance as number, 532500);
  close(middle.axialResistance as number, 532500);
  assert.equal(result.outputs.governingSection, "masonry-wall-compression-top");
  assert.deepEqual(result.outputs.topToMinimumResistance, {
    demand: 200000,
    capacity: 457500,
    ok: true,
  });
  close((result.outputs.eccentricities as { ev: number }).ev, 0);
  assert.equal(result.metadata.schemaVersion, "2.0.0");
  assert.equal(result.metadata.normativeConformityClaimed, false);
  assert.ok(Array.isArray(result.metadata.normativeReferences));
});

void test("uniform out-of-plane pressure contributes its pinned-wall maximum moment", () => {
  const result = new MasonryPierVerticalVerification().verify({
    model: model({
      actions: {
        axialForce: 200000,
        selfWeightFactor: 1,
        outOfPlaneVerticalLoadEccentricity: 10,
        outOfPlaneUniformPressure: 0.001,
        inPlaneMoment: 0,
      },
    }),
  });
  assert.equal(result.status, "ok");
  const middle = section(result, "maximum-out-of-plane-moment");
  close((result.outputs.actions as { outOfPlaneMoment: number }).outOfPlaneMoment, 1125000);
  close(middle.heightFromBase as number, 1500);
  close(middle.eccentricityOutOfPlane as number, 12.5 + 1125000 / 208100, 1e-6);
  close((result.outputs.eccentricities as { ev: number }).ev, 1125000 / 208100, 1e-6);
});

void test("fundamental combination API uses the supplied factors and preserves a seeded design action", () => {
  close(minimumMasonryPierConstructionEccentricity(3000), 15);
  assert.deepEqual(
    combineMasonryPierActions({
      g1: 100,
      g2: 20,
      qk: 10,
      transverseCharacteristicPressure: 2,
    }),
    { axialForce: 175, transversePressure: 3 },
  );
  const design = { axialForce: 175, transversePressure: 3 };
  const seeded = seedMasonryPierCharacteristicActions(design);
  const restored = combineMasonryPierActions(seeded);
  close(restored.axialForce, design.axialForce);
  close(restored.transversePressure, design.transversePressure);
  assert.equal(
    combineMasonryPierActions(
      {
        g1: 0,
        g2: 0,
        qk: 0,
        transverseCharacteristicPressure: -2,
      },
      { gammaG1: 1.3, gammaG2: 1.5, gammaQ: 0, gammaTransverse: 0 },
    ).transversePressure,
    0,
  );
});

void test("the wall self-weight uses its assigned design-combination factor", () => {
  const result = new MasonryPierVerticalVerification().verify({
    model: model({
      actions: {
        axialForce: 200000,
        selfWeightFactor: 1.3,
        outOfPlaneVerticalLoadEccentricity: 10,
        outOfPlaneMoment: 0,
        inPlaneMoment: 0,
      },
    }),
  });
  assert.equal(result.status, "ok");
  close(section(result, "bottom").axialForce as number, 221060);
  close(section(result, "maximum-out-of-plane-moment").axialForce as number, 210530);
});

void test("longitudinal reduction uses signed section moments when supplied", () => {
  const result = new MasonryPierVerticalVerification().verify({
    model: model({
      actions: {
        axialForce: 200000,
        selfWeightFactor: 1,
        outOfPlaneVerticalLoadEccentricity: 10,
        outOfPlaneMoment: 0,
        inPlaneVerticalLoadEccentricity: 20,
        inPlaneSectionMoments: {
          top: -4000000,
          bottom: 0,
          outOfPlaneMomentSection: 2000000,
        },
      },
    }),
  });
  assert.equal(result.status, "ok");
  close(section(result, "top").phiL as number, 1);
  close(section(result, "bottom").eccentricityInPlane as number, 4000000 / 216200, 1e-6);
  close(
    section(result, "maximum-out-of-plane-moment").eccentricityInPlane as number,
    6000000 / 208100,
    1e-6,
  );
});

void test("rho below one requires both eligible transverse walls", () => {
  const geometry = { height: 3000, length: 1000, thickness: 300, transverseWallSpacing: 3000 };
  const withoutEvidence = new MasonryPierVerticalVerification().verify({
    model: model({ geometry }),
  });
  close((withoutEvidence.outputs.stability as { rho: number }).rho, 1);
  const withEvidence = new MasonryPierVerticalVerification().verify({
    model: model({
      geometry,
      design: {
        scope: "existing",
        gammaM: 2,
        confidenceFactor: 1.2,
        transverseRestraint: {
          restrainedWallHasOpenings: false,
          effectiveConnections: true,
          walls: [
            { thickness: 200, length: 500 },
            { thickness: 200, length: 500, openingSetback: 600 },
          ],
        },
      },
    }),
  });
  close((withEvidence.outputs.stability as { rho: number }).rho, 0.5);
  close(section(withEvidence, "top").phi as number, 0.71);
  const withDeclaration = new MasonryPierVerticalVerification().verify({
    model: model({
      geometry,
      design: {
        scope: "existing",
        gammaM: 2,
        confidenceFactor: 1.2,
        transverseWallsQualified: true,
      },
    }),
  });
  close((withDeclaration.outputs.stability as { rho: number }).rho, 0.5);
  assert.equal(
    withDeclaration.warnings.some((warning) => String(warning).includes("spacing alone")),
    false,
  );
});

void test("missing inputs and table violations never produce a resistance verdict", () => {
  const verify = (options: Partial<MasonryPierModelOptions>) =>
    new MasonryPierVerticalVerification().verify({ model: model(options) });
  assert.equal(verify({ design: { gammaM: 2, confidenceFactor: 1.2 } }).status, "not-analyzed");
  assert.equal(verify({ material: { units, fm: 6 } }).status, "not-analyzed");
  assert.equal(
    verify({
      actions: {
        axialForce: 200000,
        selfWeightFactor: 1,
        outOfPlaneMoment: 1000000,
        inPlaneMoment: 0,
      },
    }).status,
    "not-analyzed",
  );
  assert.equal(verify({ actions: { axialForce: 200000 } }).status, "not-analyzed");
  assert.equal(
    verify({ actions: { axialForce: 200000, outOfPlaneMoment: 0, inPlaneMoment: 0 } }).status,
    "not-analyzed",
  );
  assert.equal(
    verify({
      actions: {
        axialForce: -200000,
        axialForceConvention: "absolute",
        selfWeightFactor: 1,
        outOfPlaneMoment: 0,
        inPlaneMoment: 0,
      },
    }).status,
    "not-supported",
  );
  const outOfTable = verify({ geometry: { height: 6300, length: 1000, thickness: 300 } });
  assert.equal(outOfTable.status, "not-supported");
  assert.equal(outOfTable.capacity, null);
  assert.throws(
    () =>
      model({
        design: {
          scope: "existing",
          gammaM: 2,
          confidenceFactor: 1.2,
          allowExtrapolation: true,
        } as NonNullable<MasonryPierModelOptions["design"]>,
      }),
    /does not permit extrapolation/,
  );
});

void test("vertical-load components produce the signed NTC resultant eccentricity", () => {
  const resolved = model({
    actions: {
      selfWeightFactor: 1,
      verticalLoads: [
        { id: "upper-wall", force: 100000, outOfPlaneEccentricity: 20, inPlaneEccentricity: 30 },
        { id: "slab", force: 100000, outOfPlaneEccentricity: -10, inPlaneEccentricity: -10 },
      ],
      outOfPlaneMoment: 0,
      inPlaneMoment: 0,
    },
  });
  close(resolved.actions.outOfPlaneVerticalLoadEccentricity, 5);
  close(resolved.actions.inPlaneVerticalLoadEccentricity, 10);
  close(new MasonryPierModel(resolved.toJSON()).actions.outOfPlaneVerticalLoadEccentricity, 5);
  const result = new MasonryPierVerticalVerification().verify({ model: resolved });
  assert.equal(result.status, "ok");
  close(section(result, "top").eccentricityOutOfPlane as number, 20);
});

void test("strength failure remains distinct from an unavailable table result", () => {
  const failure = new MasonryPierVerticalVerification().verify({
    model: model({
      actions: {
        axialForce: 500000,
        selfWeightFactor: 1,
        outOfPlaneVerticalLoadEccentricity: 10,
        outOfPlaneMoment: 0,
        inPlaneMoment: 0,
      },
    }),
  });
  assert.equal(failure.status, "not-verified");
  assert.ok((failure.utilizationRatio ?? 0) > 1);
  assert.ok((failure.capacity as number) > 0);
});

void test("new masonry uses characteristic compressive strength without FC", () => {
  const result = new MasonryPierVerticalVerification().verify({
    model: model({
      material: { units, fk: 6, w: 0.000018 },
      design: { scope: "new", gammaM: 2 },
    }),
  });
  assert.equal(result.status, "ok");
  close(section(result, "top").axialResistance as number, 549000);
});

void test("table-selected gammaM is used and a conflicting override is rejected", () => {
  const design = {
    scope: "new" as const,
    executionClass: 2 as const,
    elementCategory: "I" as const,
    mortarSpecification: "performance" as const,
  };
  const selected = new MasonryPierVerticalVerification().verify({
    model: model({ material: { units, fk: 6, w: 0.000018 }, design }),
  });
  assert.equal(selected.status, "ok");
  close((selected.outputs.material as { gammaM: number }).gammaM, 2.5);
  const conflicting = new MasonryPierVerticalVerification().verify({
    model: model({ material: { units, fk: 6, w: 0.000018 }, design: { ...design, gammaM: 2 } }),
  });
  assert.equal(conflicting.status, "not-supported");
});

void test("direct lateral moment uses its supplied location", () => {
  const result = new MasonryPierVerticalVerification().verify({
    model: model({
      actions: {
        axialForce: 200000,
        selfWeightFactor: 1,
        outOfPlaneVerticalLoadEccentricity: 10,
        outOfPlaneMoment: 1000000,
        outOfPlaneMomentHeight: 2000,
        inPlaneMoment: 0,
      },
    }),
  });
  assert.equal(result.status, "ok");
  const critical = section(result, "maximum-out-of-plane-moment");
  close(critical.axialForce as number, 205400);
  close(critical.eccentricityOutOfPlane as number, 12.5 + 1000000 / 205400, 1e-6);
});

void test("kN-m inputs give the same physical resistance as N-mm inputs", () => {
  const metric = new MasonryPierModel({
    id: "metric-wall",
    units: { force: "kN", length: "m" },
    geometry: { height: 3, length: 1, thickness: 0.3 },
    material: { units: { force: "kN", length: "m" }, fm: 6000, w: 18 },
    actions: {
      axialForce: 200,
      selfWeightFactor: 1,
      outOfPlaneVerticalLoadEccentricity: 0.01,
      outOfPlaneUniformPressure: 1,
      inPlaneMoment: 0,
    },
    design: { scope: "existing", gammaM: 2, confidenceFactor: 1.2 },
  });
  const result = new MasonryPierVerticalVerification().verify({ model: metric });
  assert.equal(result.status, "ok");
  close(section(result, "top").axialResistance as number, 457500);
  close((result.outputs.actions as { outOfPlaneMoment: number }).outOfPlaneMoment, 1125000);
});

void test("nested material properties retain stress and unit-weight conversion", () => {
  const metricUnits = { force: "kN" as const, length: "m" as const };
  const metric = new MasonryPierModel({
    id: "nested-material-wall",
    units: metricUnits,
    geometry: { height: 3, length: 1, thickness: 0.3 },
    material: {
      units: metricUnits,
      properties: { fm: 6000, w: 18 },
      adjustedProperties: { fm: 7000 },
    },
    actions: {
      axialForce: 200,
      selfWeightFactor: 1,
      outOfPlaneVerticalLoadEccentricity: 0.01,
      outOfPlaneMoment: 0,
      inPlaneMoment: 0,
    },
    design: { scope: "existing", gammaM: 2, confidenceFactor: 1.2 },
  });
  const result = new MasonryPierVerticalVerification().verify({ model: metric });
  assert.equal(result.status, "ok");
  close((result.outputs.material as { sourceStrength: number }).sourceStrength, 7);
  close((result.outputs.material as { unitWeight: number }).unitWeight, 0.000018);
  close(section(result, "top").axialResistance as number, 533750);
});
