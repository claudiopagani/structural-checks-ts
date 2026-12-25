import assert from "node:assert/strict";
import test from "node:test";

import { NTC2018SlabLoadAnalysis as normAnalysis } from "../dist/norms/ntc2018/index.js";
import { FloorSlab, NTC2018SlabLoadAnalysis, SurfaceLoad, VariableLoad } from "../dist/index.js";
import type { NTC2018SlabLoadAnalysisOptions, NTC2018SlabLoadCoefficients } from "../dist/index.js";

type IsAny<T> = 0 extends 1 & T ? true : false;
type AssertFalse<T extends false> = T;
type PublicDeclarationsAreUseful = [
  AssertFalse<IsAny<typeof NTC2018SlabLoadAnalysis>>,
  AssertFalse<IsAny<typeof FloorSlab>>,
];
type ConsumerContracts = [
  ...PublicDeclarationsAreUseful,
  NTC2018SlabLoadAnalysisOptions,
  NTC2018SlabLoadCoefficients,
];

function useConsumerContracts(value: ConsumerContracts | undefined): void {
  void value;
}

void test("NTC 2018 slab-load analysis re-export exposes strict consumer contracts", () => {
  useConsumerContracts(undefined);
  const floorSlab = new FloorSlab({ description: "Solaio μ", loads: [] });
  const analysis = new NTC2018SlabLoadAnalysis(floorSlab);
  const coefficients: NTC2018SlabLoadCoefficients = { qUnfavourable: 1.35 };
  const options: NTC2018SlabLoadAnalysisOptions = { floorSlab };

  void analysis.calculateULS(coefficients);
  void analysis.calculateSLE();
  void options;
});

void test("slab load cases preserve leader order, custom factors and the first maximum on ties", () => {
  assert.equal(NTC2018SlabLoadAnalysis, normAnalysis);
  const units = { force: "kN", length: "m" } as const;
  const g = new SurfaceLoad({ description: "G", units, surfaceWeight: 2, loadGroup: "G1" });
  const a = new VariableLoad({
    description: "A",
    units,
    value: 4,
    psi0: 0.5,
    psi1: 0.25,
    psi2: 0.125,
  });
  const b = new VariableLoad({
    description: "B",
    units,
    value: 2,
    psi0: 0.25,
    psi1: 0.5,
    psi2: 0.25,
  });
  const analysis = new NTC2018SlabLoadAnalysis(
    new FloorSlab({ description: "Two variable loads", loads: [g, a, b] }),
  );
  const cases = (first: number, second: number, role = "leading") => [
    {
      value: first,
      note: `with A as ${role} variable action`,
      dominantVariableLoadId: a.variableLoadId,
    },
    {
      value: second,
      note: `with B as ${role} variable action`,
      dominantVariableLoadId: b.variableLoadId,
    },
  ];
  const uls = cases(11, 10);
  assert.deepEqual(analysis.calculateULS({ g1Unfavourable: 1, qUnfavourable: 2 }), {
    combination: "ULS",
    noVariableLoad: false,
    values: uls,
    maximum: uls[0],
  });
  const rare = cases(6.5, 6);
  const frequent = cases(3.5, 3.5, "main");
  assert.deepEqual(analysis.calculateSLE(), {
    rare: { combination: "SLE_RARE", values: rare, maximum: rare[0] },
    frequent: { combination: "SLE_FREQUENT", values: frequent, maximum: frequent[0] },
    quasiPermanent: { combination: "SLE_QUASI_PERMANENT", value: 3 },
  });
});
