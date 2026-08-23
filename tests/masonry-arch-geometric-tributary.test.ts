import assert from "node:assert/strict";
import test from "node:test";

import {
  analyzeMasonryArchPath,
  createMasonryArch,
  type BondedLayerReinforcementInput,
  type MasonryArchModelInput,
  type MasonryArchTendonSide,
} from "structural-checks-ts/applications/masonry-arches";
import { compactBandedMatrixToDense } from "../dist/domain/math/index.js";
import {
  assembleDeformableBondedLayers,
  evaluateDeformableBondedLayerVector,
} from "../dist/applications/masonry-arches/deformableBondedLayers.js";
import { getBondedLayerGeometryCache } from "../dist/applications/masonry-arches/bondedLayers.js";

const rigidInterfaceLaw = {
  response: "rigid-plastic" as const,
  normal: { type: "no-tension" as const },
  tangential: { type: "frictionless" as const },
};

function layer(
  side: MasonryArchTendonSide,
  overrides: Partial<BondedLayerReinforcementInput> = {},
): BondedLayerReinforcementInput {
  return {
    id: `${side}-layer`,
    family: "frp",
    side,
    area: 0.01,
    elasticModulus: 200_000,
    tensileStrength: 10_000,
    startStation: 0,
    endStation: 1,
    ...overrides,
  };
}

function arch(
  input: {
    readonly side?: MasonryArchTendonSide;
    readonly voussoirCount?: number;
    readonly profile?: "circular" | "elliptical";
    readonly keystoneArcLength?: number;
    readonly layer?: Partial<BondedLayerReinforcementInput>;
    readonly additionalLayers?: readonly {
      readonly side: MasonryArchTendonSide;
      readonly overrides?: Partial<BondedLayerReinforcementInput>;
    }[];
    readonly startStation?: number;
    readonly endStation?: number;
  } = {},
) {
  const bondedLayer = [
    ...(input.side === undefined
      ? []
      : [
          layer(input.side, {
            ...(input.layer ?? {}),
            startStation: input.startStation ?? input.layer?.startStation ?? 0,
            endStation: input.endStation ?? input.layer?.endStation ?? 1,
          }),
        ]),
    ...(input.additionalLayers ?? []).map(({ side, overrides }, index) =>
      layer(side, { id: `${side}-layer-${index + 2}`, ...(overrides ?? {}) }),
    ),
  ];
  const geometry: MasonryArchModelInput["geometry"] = {
    kind: "simplified-symmetric",
    referenceCurve: "centerline",
    profile:
      input.profile === "elliptical"
        ? { type: "elliptical", springingAngle: 85, angleUnits: "deg" }
        : { type: "circular" },
    span: 10,
    rise: 5,
    thickness: 1,
    outOfPlaneWidth: 1,
    voussoirCount: input.voussoirCount ?? 9,
    ...(input.keystoneArcLength === undefined
      ? {}
      : { keystone: { arcLength: input.keystoneArcLength } }),
  };
  return createMasonryArch({
    id: `geometric-tributary-${input.profile ?? "circular"}-${input.voussoirCount ?? 9}`,
    units: { force: "kN", length: "m" },
    geometry,
    interfaceLaw: rigidInterfaceLaw,
    loads: [],
    bondedLayers: bondedLayer,
  });
}

function emptyConfiguration(blockCount: number): number[] {
  return new Array<number>(3 * blockCount).fill(0);
}

function singleInterfaceConfiguration(
  model: ReturnType<typeof arch>,
  interfaceIndex: number,
  delta: number,
  normalGap = 0,
): number[] {
  const q = emptyConfiguration(model.geometry.voussoirCount);
  const geometry = model.geometry.interfaces[interfaceIndex]!;
  const left = interfaceIndex === 0 ? null : interfaceIndex - 1;
  const right = interfaceIndex === model.geometry.interfaces.length - 1 ? null : interfaceIndex;
  const relative = {
    x: delta * geometry.chainTangent.x + normalGap * geometry.jointAxis.x,
    y: delta * geometry.chainTangent.y + normalGap * geometry.jointAxis.y,
  };
  if (left !== null) {
    q[3 * left] = right === null ? -relative.x : -relative.x / 2;
    q[3 * left + 1] = right === null ? -relative.y : -relative.y / 2;
  }
  if (right !== null) {
    q[3 * right] = left === null ? relative.x : relative.x / 2;
    q[3 * right + 1] = left === null ? relative.y : relative.y / 2;
  }
  return q;
}

function configurationForInternalOpenings(
  model: ReturnType<typeof arch>,
  openings: Readonly<Record<number, number>>,
): number[] {
  const q = emptyConfiguration(model.geometry.voussoirCount);
  for (
    let interfaceIndex = 1;
    interfaceIndex < model.geometry.interfaces.length - 1;
    interfaceIndex += 1
  ) {
    const opening = openings[interfaceIndex] ?? 0;
    const tangent = model.geometry.interfaces[interfaceIndex]!.chainTangent;
    const previous = 3 * (interfaceIndex - 1);
    const current = 3 * interfaceIndex;
    q[current] = q[previous]! + opening * tangent.x;
    q[current + 1] = q[previous + 1]! + opening * tangent.y;
  }
  return q;
}

function stateAt(model: ReturnType<typeof arch>, q: readonly number[], interfaceIndex: number) {
  const result = evaluateDeformableBondedLayerVector(model, q);
  const state = result.state[0]!.interfaces.find((item) => item.interfaceIndex === interfaceIndex);
  assert.ok(state, `missing bonded state at interface ${interfaceIndex}`);
  return { result, state };
}

function closeTo(actual: number, expected: number, tolerance = 1e-10): void {
  assert.ok(
    Math.abs(actual - expected) <= tolerance * Math.max(1, Math.abs(actual), Math.abs(expected)),
    `expected ${actual} to be within ${tolerance} of ${expected}`,
  );
}

void test("geometric tributary force law matches the analytical oracle on both sides", () => {
  for (const side of ["intrados", "extrados"] as const) {
    const model = arch({ side, voussoirCount: 2 });
    const cache = getBondedLayerGeometryCache(model.geometry);
    const effectiveLength = cache.tributaryLengths[side][1]!;
    const EA = model.bondedLayers[0]!.elasticModulus * model.bondedLayers[0]!.area;
    const capacity = model.bondedLayers[0]!.tensileCapacity;
    const deltaCapacity = (capacity * effectiveLength) / EA;
    for (const delta of [-0.001, 0, 0.001, deltaCapacity * 2]) {
      const { state } = stateAt(model, singleInterfaceConfiguration(model, 1, delta), 1);
      closeTo(state.force!, Math.min(capacity, (EA * Math.max(0, delta)) / effectiveLength), 2e-13);
    }
  }
});

void test("same-side bonded layers act independently in parallel", () => {
  const model = arch({
    side: "intrados",
    voussoirCount: 2,
    layer: { id: "first", area: 0.01, elasticModulus: 200_000, tensileStrength: 10_000 },
    additionalLayers: [
      {
        side: "intrados",
        overrides: { id: "second", area: 0.02, elasticModulus: 100_000, tensileStrength: 5_000 },
      },
    ],
  });
  const q = singleInterfaceConfiguration(model, 1, 0.001);
  const result = evaluateDeformableBondedLayerVector(model, q);
  const effectiveLength = getBondedLayerGeometryCache(model.geometry).tributaryLengths.intrados[1]!;
  const expected =
    (model.bondedLayers[0]!.elasticModulus * model.bondedLayers[0]!.area * 0.001) / effectiveLength;
  assert.equal(result.state.length, 2);
  closeTo(
    result.state[0]!.interfaces.find((item) => item.interfaceIndex === 1)!.force!,
    expected,
    1e-12,
  );
  closeTo(
    result.state[1]!.interfaces.find((item) => item.interfaceIndex === 1)!.force!,
    expected,
    1e-12,
  );
  assert.equal(result.state[0]!.analysisMeaning, "deformable-interface-compatibility");
  assert.equal(result.state[1]!.analysisMeaning, "deformable-interface-compatibility");
});

void test("unequal physical voussoirs use half-left plus half-right side arc length", () => {
  const model = arch({ side: "intrados", voussoirCount: 9, keystoneArcLength: 2 });
  const cache = getBondedLayerGeometryCache(model.geometry);
  const interfaceIndex = 4;
  const leftLength = cache.tributaryLengths.intrados[interfaceIndex]!;
  const blockLeft = model.geometry.voussoirs[interfaceIndex - 1]!;
  const blockRight = model.geometry.voussoirs[interfaceIndex]!;
  const expected =
    0.5 * cache.blockSideLengths.intrados[interfaceIndex - 1]! +
    0.5 * cache.blockSideLengths.intrados[interfaceIndex]!;
  closeTo(leftLength, expected, 1e-12);
  assert.notEqual(blockLeft.referenceArcLength, blockRight.referenceArcLength);
});

void test("circular and elliptical boundaries retain side-specific cached arc lengths", () => {
  const circular = arch({ side: "intrados", voussoirCount: 9 });
  const circularCache = getBondedLayerGeometryCache(circular.geometry);
  assert.equal(circularCache, getBondedLayerGeometryCache(circular.geometry));
  const interfaceIndex = 4;
  const centroidDistance = Math.hypot(
    circular.geometry.voussoirs[interfaceIndex - 1]!.centroid.x -
      circular.geometry.voussoirs[interfaceIndex]!.centroid.x,
    circular.geometry.voussoirs[interfaceIndex - 1]!.centroid.y -
      circular.geometry.voussoirs[interfaceIndex]!.centroid.y,
  );
  assert.ok(
    Math.abs(circularCache.tributaryLengths.intrados[interfaceIndex]! - centroidDistance) > 1e-4,
  );

  const elliptical = arch({ side: "intrados", profile: "elliptical", voussoirCount: 9 });
  const ellipticalCache = getBondedLayerGeometryCache(elliptical.geometry);
  assert.ok(
    Math.abs(
      ellipticalCache.tributaryLengths.intrados[interfaceIndex]! -
        ellipticalCache.tributaryLengths.extrados[interfaceIndex]!,
    ) > 1e-8,
  );
  assert.ok(ellipticalCache.tributaryLengths.intrados.every((value) => value > 0));
  assert.ok(ellipticalCache.tributaryLengths.extrados.every((value) => value > 0));
});

void test("support interfaces use the validated one-sided half-cell convention", () => {
  for (const side of ["intrados", "extrados"] as const) {
    const leftModel = arch({ side, voussoirCount: 2, startStation: 0, endStation: 0.01 });
    const leftCache = getBondedLayerGeometryCache(leftModel.geometry);
    const EA = leftModel.bondedLayers[0]!.elasticModulus * leftModel.bondedLayers[0]!.area;
    const leftDelta = 0.001;
    const leftState = stateAt(
      leftModel,
      singleInterfaceConfiguration(leftModel, 0, leftDelta),
      0,
    ).state;
    closeTo(leftState.force!, (EA * leftDelta) / leftCache.tributaryLengths[side][0]!, 2e-13);

    const rightModel = arch({ side, voussoirCount: 2, startStation: 0.99, endStation: 1 });
    const rightCache = getBondedLayerGeometryCache(rightModel.geometry);
    const rightState = stateAt(
      rightModel,
      singleInterfaceConfiguration(rightModel, 2, leftDelta),
      2,
    ).state;
    closeTo(rightState.force!, (EA * leftDelta) / rightCache.tributaryLengths[side][2]!, 2e-13);
  }
});

void test("effective interval is inclusive and never clips the complete tributary cell", () => {
  const unbounded = arch({ side: "extrados", voussoirCount: 9 });
  const cache = getBondedLayerGeometryCache(unbounded.geometry);
  const start = cache.interfaceSideStations.extrados[3]!;
  const end = cache.interfaceSideStations.extrados[6]!;
  const model = arch({ side: "extrados", voussoirCount: 9, startStation: start, endStation: end });
  const sections =
    model.bondedLayers[0] === undefined
      ? []
      : model.geometry.interfaces.map((item, index) => {
          const station = getBondedLayerGeometryCache(model.geometry).interfaceSideStations
            .extrados[index]!;
          return station >= start && station <= end ? item.id : null;
        });
  assert.deepEqual(
    sections.map((id, index) => (id === null ? null : index)),
    [null, null, null, 3, 4, 5, 6, null, null, null],
  );
  const EA = model.bondedLayers[0]!.elasticModulus * model.bondedLayers[0]!.area;
  const delta = 0.001;
  const { state } = stateAt(model, singleInterfaceConfiguration(model, 3, delta), 3);
  closeTo(state.force!, (EA * delta) / cache.tributaryLengths.extrados[3]!, 2e-13);
});

void test("rigid-body motion creates no bonded extension and the historical gap couple remains visible", () => {
  for (const side of ["intrados", "extrados"] as const) {
    const model = arch({ side, voussoirCount: 2, startStation: 0.49, endStation: 0.51 });
    const interfaceIndex = 1;
    const translation = emptyConfiguration(2);
    for (let block = 0; block < 2; block += 1) {
      translation[3 * block] = 0.2;
      translation[3 * block + 1] = -0.13;
    }
    assert.equal(
      Math.max(...evaluateDeformableBondedLayerVector(model, translation).vector.map(Math.abs)),
      0,
    );

    const theta = 0.2;
    const rotation = emptyConfiguration(2);
    for (const block of model.geometry.voussoirs) {
      const cosine = Math.cos(theta);
      const sine = Math.sin(theta);
      const rotatedCentroid = {
        x: cosine * block.centroid.x - sine * block.centroid.y,
        y: sine * block.centroid.x + cosine * block.centroid.y,
      };
      rotation[3 * block.index] = rotatedCentroid.x - block.centroid.x;
      rotation[3 * block.index + 1] = rotatedCentroid.y - block.centroid.y;
      rotation[3 * block.index + 2] = theta;
    }
    assert.ok(
      Math.max(...evaluateDeformableBondedLayerVector(model, rotation).vector.map(Math.abs)) <
        1e-10,
    );

    const combined = rotation.map((value, index) => value + translation[index]!);
    assert.ok(
      Math.max(...evaluateDeformableBondedLayerVector(model, combined).vector.map(Math.abs)) <
        1e-10,
    );

    const noGap = evaluateDeformableBondedLayerVector(
      model,
      singleInterfaceConfiguration(model, interfaceIndex, 0.01),
    ).vector;
    const noGapQ = singleInterfaceConfiguration(model, interfaceIndex, 0.01);
    const noGapMoment = noGap.reduce((sum, value, index) => {
      if (index % 3 === 2) return sum + value;
      const block = model.geometry.voussoirs[Math.floor(index / 3)]!;
      const base = 3 * block.index;
      const centroid = {
        x: block.centroid.x + noGapQ[base]!,
        y: block.centroid.y + noGapQ[base + 1]!,
      };
      return sum + (index % 3 === 0 ? -centroid.y * value : centroid.x * value);
    }, 0);
    closeTo(noGapMoment, 0, 1e-10);

    const gap = 0.005;
    const gapResult = evaluateDeformableBondedLayerVector(
      model,
      singleInterfaceConfiguration(model, interfaceIndex, 0.01, gap),
    );
    const gapQ = singleInterfaceConfiguration(model, interfaceIndex, 0.01, gap);
    const forceSum = model.geometry.voussoirs.reduce(
      (sum, block) => ({
        x: sum.x + gapResult.vector[3 * block.index]!,
        y: sum.y + gapResult.vector[3 * block.index + 1]!,
      }),
      { x: 0, y: 0 },
    );
    closeTo(forceSum.x, 0, 1e-12);
    closeTo(forceSum.y, 0, 1e-12);
    const globalMoment = gapResult.vector.reduce((sum, value, index) => {
      const block = model.geometry.voussoirs[Math.floor(index / 3)]!;
      if (index % 3 === 2) return sum + value;
      const base = 3 * block.index;
      const centroid = {
        x: block.centroid.x + gapQ[base]!,
        y: block.centroid.y + gapQ[base + 1]!,
      };
      return sum + (index % 3 === 0 ? -centroid.y * value : centroid.x * value);
    }, 0);
    assert.ok(Math.abs(globalMoment) > 1e-6);
    closeTo(
      Math.abs(globalMoment),
      gap *
        gapResult.state[0]!.interfaces.find((item) => item.interfaceIndex === interfaceIndex)!
          .force!,
      1e-8,
    );
  }
});

void test("finite-difference bonded tangent matches an independent oracle on smooth branches", () => {
  for (const profile of ["circular", "elliptical"] as const) {
    for (const opening of [-0.01, 0.01, 0.99]) {
      const model = arch({ side: "intrados", profile, voussoirCount: 5 });
      const cache = getBondedLayerGeometryCache(model.geometry);
      const cap = model.bondedLayers[0]!.tensileCapacity;
      const EA = model.bondedLayers[0]!.elasticModulus * model.bondedLayers[0]!.area;
      const limit = (cap * cache.tributaryLengths.intrados[2]!) / EA;
      const delta = opening < 0 ? opening : opening === 0.99 ? 0.9 * limit : opening;
      const q = configurationForInternalOpenings(model, { 1: delta, 2: delta, 3: delta, 4: delta });
      const assembly = assembleDeformableBondedLayers(model, q, true);
      const dense = compactBandedMatrixToDense(assembly.tangent);
      const expected = emptyConfiguration(model.geometry.voussoirCount);
      const step = 1e-7;
      for (let column = 0; column < expected.length; column += 1) {
        const h = column % 3 === 2 ? step : step * Math.max(1, model.geometry.span);
        const plus = [...q];
        const minus = [...q];
        plus[column] = plus[column]! + h;
        minus[column] = minus[column]! - h;
        const plusVector = evaluateDeformableBondedLayerVector(model, plus).vector;
        const minusVector = evaluateDeformableBondedLayerVector(model, minus).vector;
        for (let row = 0; row < expected.length; row += 1) {
          expected[row] = (plusVector[row]! - minusVector[row]!) / (2 * h);
          assert.ok(Math.abs(dense[row]![column]! - expected[row]!) < 1e-8);
        }
      }
    }
  }
});

void test("prescribed strain is reproduced under regular and nonuniform refinement", () => {
  for (const side of ["intrados", "extrados"] as const) {
    for (const count of [9, 17, 33, 65]) {
      const model = arch({ side, voussoirCount: count });
      const cache = getBondedLayerGeometryCache(model.geometry);
      const EA = model.bondedLayers[0]!.elasticModulus * model.bondedLayers[0]!.area;
      const openings: Record<number, number> = {};
      for (let index = 1; index < model.geometry.interfaces.length - 1; index += 1) {
        const station = cache.interfaceSideStations[side][index]!;
        const strain = 1e-4 * (1 + 0.2 * Math.sin(2 * Math.PI * station));
        openings[index] = strain * cache.tributaryLengths[side][index]!;
      }
      const result = evaluateDeformableBondedLayerVector(
        model,
        configurationForInternalOpenings(model, openings),
      );
      for (const item of result.state[0]!.interfaces) {
        if (item.interfaceIndex > 0 && item.interfaceIndex < model.geometry.interfaces.length - 1) {
          const station = cache.interfaceSideStations[side][item.interfaceIndex]!;
          const strain = 1e-4 * (1 + 0.2 * Math.sin(2 * Math.PI * station));
          closeTo(item.force!, EA * strain, 1e-9);
        }
      }
    }

    const nonuniform = arch({ side, voussoirCount: 9, keystoneArcLength: 2 });
    const cache = getBondedLayerGeometryCache(nonuniform.geometry);
    const openings: Record<number, number> = {};
    for (let index = 1; index < nonuniform.geometry.interfaces.length - 1; index += 1) {
      openings[index] = 1e-4 * cache.tributaryLengths[side][index]!;
    }
    const result = evaluateDeformableBondedLayerVector(
      nonuniform,
      configurationForInternalOpenings(nonuniform, openings),
    );
    for (const item of result.state[0]!.interfaces) {
      if (
        item.interfaceIndex > 0 &&
        item.interfaceIndex < nonuniform.geometry.interfaces.length - 1
      ) {
        closeTo(item.force!, 0.2, 1e-9);
      }
    }
  }
});

void test("path analysis publishes actual deformable force and leaves the static route distinct", () => {
  const model = createMasonryArch({
    id: "deformable-path-result",
    units: { force: "kN", length: "m" },
    geometry: {
      kind: "simplified-symmetric",
      referenceCurve: "centerline",
      profile: { type: "circular" },
      span: 10,
      rise: 5,
      thickness: 1,
      outOfPlaneWidth: 1,
      voussoirCount: 9,
    },
    masonry: { unitWeight: 20 },
    interfaceLaw: {
      response: "deformable",
      normal: {
        type: "elastic-no-tension",
        elasticModulus: 1_000_000,
        characteristicLength: 0.5,
        integrationPointCount: 8,
      },
      tangential: {
        type: "elastic-coulomb",
        shearModulus: 400_000,
        characteristicLength: 0.5,
        frictionCoefficient: 0.5,
        cohesion: 0,
        flowRule: { type: "non-associated", dilationAngle: 0 },
      },
    },
    loads: [
      { id: "SW", type: "self-weight", loadCaseId: "G" },
      {
        id: "Q",
        type: "point",
        loadCaseId: "Q",
        station: 0.5,
        targetVoussoirId: "V-004",
        force: { x: 0, y: -10 },
      },
    ],
    bondedLayers: [layer("extrados", { area: 0.0005, tensileStrength: 60_000 })],
  });
  const result = analyzeMasonryArchPath(model, {
    units: { force: "kN", length: "m" },
    analysisObjective: "design-state-check",
    scalableLoadCaseIds: ["Q"],
    equilibriumTolerance: 1e-7,
    maxIterations: 50,
    maxSteps: 200,
  });
  assert.equal(result.status, "ok");
  const state = result.outputs.steps.at(-1)!.state.bondedLayerState[0]!;
  assert.equal(state.analysisMeaning, "deformable-interface-compatibility");
  assert.ok(state.maximumForce! > 0);
  assert.ok(state.interfaces.every((item) => item.force !== null));
  assert.ok(result.outputs.steps.at(-1)!.state.equilibrium.maximumNormalizedBlockResidual < 1e-6);
});

function nonlinearBenchmarkArch(forceY: number, side?: MasonryArchTendonSide, voussoirCount = 9) {
  return createMasonryArch({
    id: `geometric-bonded-benchmark-${forceY}-${side ?? "urm"}-${voussoirCount}`,
    units: { force: "kN", length: "m" },
    geometry: {
      kind: "simplified-symmetric",
      referenceCurve: "centerline",
      profile: { type: "circular" },
      span: 10,
      rise: 5,
      thickness: 1,
      outOfPlaneWidth: 1,
      voussoirCount,
    },
    masonry: { unitWeight: 20 },
    interfaceLaw: {
      response: "deformable",
      normal: {
        type: "elastic-no-tension",
        elasticModulus: 1_000_000,
        characteristicLength: 0.5,
        integrationPointCount: 8,
      },
      tangential: { type: "elastic-unbounded", shearModulus: 400_000, characteristicLength: 0.5 },
    },
    loads: [
      { id: "SW", type: "self-weight", loadCaseId: "G" },
      { id: "Q", type: "point", loadCaseId: "Q", station: 0.5, force: { x: 0, y: forceY } },
    ],
    bondedLayers:
      side === undefined
        ? []
        : [
            layer(side, {
              area: 0.001,
              elasticModulus: 100_000_000,
              tensileStrength: 30_000,
            }),
          ],
  });
}

function benchmarkOptions() {
  return {
    units: { force: "kN" as const, length: "m" as const },
    analysisObjective: "design-state-check" as const,
    scalableLoadCaseIds: ["Q"],
    equilibriumTolerance: 1e-7,
    maxIterations: 80,
    maxSteps: 400,
  };
}

void test("nine-block nonlinear benchmark protects U/BE/BI deformable coupling", () => {
  const unreinforcedDown = analyzeMasonryArchPath(nonlinearBenchmarkArch(-20), benchmarkOptions());
  const bondedExtradosDown = analyzeMasonryArchPath(
    nonlinearBenchmarkArch(-20, "extrados"),
    benchmarkOptions(),
  );
  const unreinforcedUp = analyzeMasonryArchPath(nonlinearBenchmarkArch(200), benchmarkOptions());
  const bondedIntradosUp = analyzeMasonryArchPath(
    nonlinearBenchmarkArch(200, "intrados"),
    benchmarkOptions(),
  );

  assert.equal(unreinforcedDown.outputs.engineeringAssessment?.status, "PASS");
  assert.equal(bondedExtradosDown.outputs.engineeringAssessment?.status, "PASS");
  const unreinforcedDownState = unreinforcedDown.outputs.steps.at(-1)!.state;
  const bondedExtradosDownState = bondedExtradosDown.outputs.steps.at(-1)!.state;
  const bondedExtrados = bondedExtradosDownState.bondedLayerState[0]!;
  assert.equal(unreinforcedDownState.bondedLayerState.length, 0);
  closeTo(bondedExtrados.maximumForce!, 5.5835023994789825, 1e-8);
  closeTo(bondedExtrados.maximumUtilizationRatio!, 0.18611674664929942, 1e-8);
  closeTo(
    bondedExtradosDownState.deformedConfiguration[4]!.translation.y,
    -0.0011248770024103044,
    1e-8,
  );
  assert.notEqual(
    bondedExtradosDownState.deformedConfiguration[4]!.translation.y,
    unreinforcedDownState.deformedConfiguration[4]!.translation.y,
  );
  closeTo(unreinforcedDownState.reactions.left.force.y, 163.90908690419457, 1e-8);
  closeTo(bondedExtradosDownState.reactions.left.force.y, 163.90906828654832, 1e-8);

  assert.equal(unreinforcedUp.outputs.engineeringAssessment?.status, "FAIL");
  assert.equal(unreinforcedUp.outputs.engineeringAssessment?.failureMode, "instability");
  closeTo(unreinforcedUp.outputs.capacity.lambdaVerificationLimit!, 0.40091676394304476, 1e-8);

  assert.equal(bondedIntradosUp.outputs.engineeringAssessment?.status, "FAIL");
  assert.equal(
    bondedIntradosUp.outputs.engineeringAssessment?.failureMode,
    "reinforcement-failure",
  );
  closeTo(bondedIntradosUp.outputs.capacity.lambdaVerificationLimit!, 0.5341684294582643, 1e-8);
  const bondedIntrados = bondedIntradosUp.outputs.steps.at(-1)!.state.bondedLayerState[0]!;
  closeTo(bondedIntrados.maximumForce!, 30, 1e-10);
  closeTo(bondedIntrados.maximumUtilizationRatio!, 1, 1e-10);
  assert.ok(
    bondedIntradosUp.outputs.events.some(
      (event) =>
        event.kind === "bonded-layer-capacity-reached" &&
        event.entityIds.includes("intrados-layer"),
    ),
  );
  const criterion = bondedIntradosUp.outputs.engineeringAssessment?.failedCriteria.find(
    (item) => item.kind === "bonded-layer-capacity-reached",
  );
  assert.ok(criterion !== undefined);
  assert.equal(criterion?.demand, 30);
  assert.equal(criterion?.capacity, 30);
  assert.equal(criterion?.utilizationRatio, 1);
});

void test("33-block OCFEM-scale cases complete and remain mechanically coupled", () => {
  const unreinforced = analyzeMasonryArchPath(
    nonlinearBenchmarkArch(-20, undefined, 33),
    benchmarkOptions(),
  );
  const extrados = analyzeMasonryArchPath(
    nonlinearBenchmarkArch(-20, "extrados", 33),
    benchmarkOptions(),
  );
  const intrados = analyzeMasonryArchPath(
    nonlinearBenchmarkArch(200, "intrados", 33),
    benchmarkOptions(),
  );
  assert.equal(unreinforced.outputs.engineeringAssessment?.status, "PASS");
  assert.equal(extrados.outputs.engineeringAssessment?.status, "PASS");
  assert.equal(intrados.outputs.engineeringAssessment?.status, "FAIL");
  assert.equal(intrados.outputs.engineeringAssessment?.failureMode, "reinforcement-failure");
  assert.ok(extrados.outputs.steps.at(-1)!.state.bondedLayerState[0]!.maximumForce! > 0);
  assert.ok(intrados.outputs.steps.at(-1)!.state.bondedLayerState[0]!.maximumForce! > 0);
  assert.notEqual(
    extrados.outputs.steps.at(-1)!.state.deformedConfiguration[16]!.translation.y,
    unreinforced.outputs.steps.at(-1)!.state.deformedConfiguration[16]!.translation.y,
  );
});
