import {
  addCompactBandedValue,
  createCompactBandedMatrix,
  type CompactBandedMatrix,
} from "../../domain/math/GeneralBandedLinearSolver.js";
import { cross2d } from "../../domain/masonry/rigid-blocks/vector2d.js";
import type {
  RigidBlockPoint2D,
  RigidBlockVector2D,
} from "../../domain/masonry/rigid-blocks/types.js";
import {
  getBondedLayerGeometryCache,
  resolveBondedLayerInterfaceSections,
} from "./bondedLayers.js";
import type { BondedLayerStateResult, NormalizedMasonryArchModel } from "./types.js";

type Vector = number[];

export interface DeformableBondedLayerAssembly {
  readonly vector: Vector;
  readonly tangent: CompactBandedMatrix;
  readonly state: readonly BondedLayerStateResult[];
}

function rotate(vector: RigidBlockVector2D, angle: number): RigidBlockVector2D {
  const cosine = Math.cos(angle);
  const sine = Math.sin(angle);
  return {
    x: cosine * vector.x - sine * vector.y,
    y: sine * vector.x + cosine * vector.y,
  };
}

function subtract(left: RigidBlockPoint2D, right: RigidBlockPoint2D): RigidBlockVector2D {
  return { x: left.x - right.x, y: left.y - right.y };
}

function dot(left: RigidBlockVector2D, right: RigidBlockVector2D): number {
  return left.x * right.x + left.y * right.y;
}

function transformedBlockPoint(
  model: NormalizedMasonryArchModel,
  blockIndex: number,
  referencePoint: RigidBlockPoint2D,
  q: readonly number[],
): RigidBlockPoint2D {
  const block = model.geometry.voussoirs[blockIndex]!;
  const base = 3 * blockIndex;
  const rotated = rotate(subtract(referencePoint, block.centroid), q[base + 2]!);
  return {
    x: block.centroid.x + q[base]! + rotated.x,
    y: block.centroid.y + q[base + 1]! + rotated.y,
  };
}

function zeroVector(size: number): Vector {
  return new Array<number>(size).fill(0);
}

interface MutableLayerState {
  readonly layer: NormalizedMasonryArchModel["bondedLayers"][number];
  readonly interfaces: BondedLayerStateResult["interfaces"] extends readonly (infer T)[]
    ? T[]
    : never;
}

function bondedLayerVector(
  model: NormalizedMasonryArchModel,
  q: readonly number[],
): {
  readonly vector: Vector;
  readonly state: readonly BondedLayerStateResult[];
} {
  const vector = zeroVector(3 * model.geometry.voussoirCount);
  const sections = resolveBondedLayerInterfaceSections(model);
  const geometryCache = getBondedLayerGeometryCache(model.geometry);
  const perLayer = new Map<string, MutableLayerState>(
    model.bondedLayers.map((layer) => [layer.id, { layer, interfaces: [] }]),
  );

  for (const [interfaceIndex, section] of sections.entries()) {
    if (section.contributions.length === 0) continue;
    const side = section.contributions[0]!.layer.side;
    const leftBlockIndex = interfaceIndex === 0 ? null : interfaceIndex - 1;
    const rightBlockIndex =
      interfaceIndex === model.geometry.interfaces.length - 1 ? null : interfaceIndex;
    const referencePoint =
      side === "extrados" ? section.interface.extradosPoint : section.interface.intradosPoint;
    const leftPoint =
      leftBlockIndex === null
        ? referencePoint
        : transformedBlockPoint(model, leftBlockIndex, referencePoint, q);
    const rightPoint =
      rightBlockIndex === null
        ? referencePoint
        : transformedBlockPoint(model, rightBlockIndex, referencePoint, q);
    const frameRotation =
      leftBlockIndex === null || rightBlockIndex === null
        ? 0
        : (q[3 * leftBlockIndex + 2]! + q[3 * rightBlockIndex + 2]!) / 2;
    const tangent = rotate(section.interface.chainTangent, frameRotation);
    const opening = dot(subtract(rightPoint, leftPoint), tangent);

    let totalForce = 0;
    for (const contribution of section.contributions) {
      const stiffness =
        (contribution.layer.elasticModulus * contribution.layer.area) /
        geometryCache.tributaryLengths[side][interfaceIndex]!;
      const force = Math.min(contribution.capacity, stiffness * Math.max(0, opening));
      const utilizationRatio = contribution.capacity > 0 ? force / contribution.capacity : null;
      perLayer.get(contribution.layer.id)!.interfaces.push({
        reinforcementId: contribution.layer.id,
        interfaceId: section.interface.id,
        interfaceIndex: section.interface.index,
        side: contribution.layer.side,
        force,
        capacity: contribution.capacity,
        utilizationRatio,
        state:
          force <= 1e-12 * Math.max(1, contribution.capacity)
            ? "inactive"
            : utilizationRatio !== null && utilizationRatio >= 1 - 1e-10
              ? "at-capacity"
              : "active",
      });
      totalForce += force;
    }

    const forceOnRight = { x: -totalForce * tangent.x, y: -totalForce * tangent.y };
    if (leftBlockIndex !== null) {
      const force = { x: -forceOnRight.x, y: -forceOnRight.y };
      const base = 3 * leftBlockIndex;
      const currentCentroid = {
        x: model.geometry.voussoirs[leftBlockIndex]!.centroid.x + q[base]!,
        y: model.geometry.voussoirs[leftBlockIndex]!.centroid.y + q[base + 1]!,
      };
      vector[base] = vector[base]! + force.x;
      vector[base + 1] = vector[base + 1]! + force.y;
      vector[base + 2] = vector[base + 2]! + cross2d(subtract(leftPoint, currentCentroid), force);
    }
    if (rightBlockIndex !== null) {
      const base = 3 * rightBlockIndex;
      const currentCentroid = {
        x: model.geometry.voussoirs[rightBlockIndex]!.centroid.x + q[base]!,
        y: model.geometry.voussoirs[rightBlockIndex]!.centroid.y + q[base + 1]!,
      };
      vector[base] = vector[base]! + forceOnRight.x;
      vector[base + 1] = vector[base + 1]! + forceOnRight.y;
      vector[base + 2] =
        vector[base + 2]! + cross2d(subtract(rightPoint, currentCentroid), forceOnRight);
    }
  }

  const state = [...perLayer.values()].map(({ layer, interfaces }): BondedLayerStateResult => {
    const forces = interfaces
      .map((item) => item.force)
      .filter((value): value is number => value !== null);
    const utilizations = interfaces
      .map((item) => item.utilizationRatio)
      .filter((value): value is number => value !== null);
    return {
      reinforcementId: layer.id,
      family: layer.family,
      side: layer.side,
      startStation: layer.startStation,
      endStation: layer.endStation,
      tensileCapacity: layer.tensileCapacity,
      governingCapacityLimit: layer.governingCapacityLimit,
      analysisMeaning: "deformable-interface-compatibility",
      maximumForce: forces.length === 0 ? 0 : Math.max(...forces),
      maximumUtilizationRatio: utilizations.length === 0 ? 0 : Math.max(...utilizations),
      interfaces,
    };
  });
  return { vector, state };
}

/** @internal Compatibility-force assembly for the nonlinear masonry-arch path. */
export function assembleDeformableBondedLayers(
  model: NormalizedMasonryArchModel,
  q: readonly number[],
  includeTangent: boolean,
): DeformableBondedLayerAssembly {
  const baseline = bondedLayerVector(model, q);
  const size = baseline.vector.length;
  const tangent = createCompactBandedMatrix(size, Math.min(5, size - 1));
  if (includeTangent && model.bondedLayers.length > 0) {
    const relativeStep = 1e-7;
    for (let column = 0; column < size; column += 1) {
      const component = column % 3;
      const step = component === 2 ? relativeStep : relativeStep * Math.max(1, model.geometry.span);
      const plusQ = [...q];
      const minusQ = [...q];
      plusQ[column] = plusQ[column]! + step;
      minusQ[column] = minusQ[column]! - step;
      const plus = bondedLayerVector(model, plusQ).vector;
      const minus = bondedLayerVector(model, minusQ).vector;
      for (let row = Math.max(0, column - 5); row <= Math.min(size - 1, column + 5); row += 1) {
        addCompactBandedValue(tangent, row, column, (plus[row]! - minus[row]!) / (2 * step));
      }
    }
  }
  return { ...baseline, tangent };
}

/** @internal Direct residual-only seam used by numerical regression tests. */
export function evaluateDeformableBondedLayerVector(
  model: NormalizedMasonryArchModel,
  q: readonly number[],
): Pick<DeformableBondedLayerAssembly, "vector" | "state"> {
  return bondedLayerVector(model, q);
}
