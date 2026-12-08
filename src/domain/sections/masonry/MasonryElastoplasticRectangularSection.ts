import type { MasonryElasticNoTensionLaw } from "../../materials/masonry/MasonryElasticNoTensionLaw.js";

export interface MasonryElastoplasticSectionState {
  axialForce: number;
  curvature: number;
  axialStrain: number;
  moment: number;
  momentTangent: number;
  momentAxialTangent: number;
  compressedDepth: number;
  /** Bounds in mm from the section mid-thickness; positive x has positive strain under positive curvature. */
  compressionInterval: { from: number; to: number };
  plasticDepth: number;
  maximumCompressiveStress: number;
}

interface SectionIntegrals {
  axialForce: number;
  moment: number;
  elasticArea: number;
  elasticFirstMoment: number;
  elasticSecondMoment: number;
  compressedDepth: number;
  plasticDepth: number;
}

/** Exact integration of an affine strain field over a no-tension elastoplastic rectangle. */
export class MasonryElastoplasticRectangularSection {
  public readonly width: number;
  public readonly thickness: number;
  public readonly material: MasonryElasticNoTensionLaw;

  public constructor(input: {
    units: { force: "N"; length: "mm" };
    width: number;
    thickness: number;
    material: MasonryElasticNoTensionLaw;
  }) {
    if (input.units?.force !== "N" || input.units.length !== "mm") {
      throw new Error("Masonry section inputs require N and mm units.");
    }
    if (
      !Number.isFinite(input.width) ||
      input.width <= 0 ||
      !Number.isFinite(input.thickness) ||
      input.thickness <= 0
    ) {
      throw new Error("Masonry section width and thickness must be positive.");
    }
    this.width = input.width;
    this.thickness = input.thickness;
    this.material = input.material;
  }

  public get axialCapacity(): number {
    return this.width * this.thickness * this.material.compressiveStrength;
  }

  /** Exact section plastic moment bound at prescribed axial compression. */
  public plasticMomentCapacity(axialForce: number): number {
    if (!Number.isFinite(axialForce) || axialForce < 0 || axialForce > this.axialCapacity) {
      throw new Error("Axial force lies outside the masonry plastic section domain.");
    }
    return ((axialForce * this.thickness) / 2) * (1 - axialForce / this.axialCapacity);
  }

  private integrate(axialStrain: number, curvature: number): SectionIntegrals {
    const half = this.thickness / 2;
    const yieldStrain = this.material.compressiveStrength / this.material.elasticModulus;
    const cuts = [-half, half];
    if (curvature !== 0) {
      for (const threshold of [0, yieldStrain]) {
        const x = (threshold - axialStrain) / curvature;
        if (x > -half && x < half) cuts.push(x);
      }
    }
    cuts.sort((a, b) => a - b);
    let axialForce = 0;
    let moment = 0;
    let elasticArea = 0;
    let elasticFirstMoment = 0;
    let elasticSecondMoment = 0;
    let compressedDepth = 0;
    let plasticDepth = 0;
    const E = this.material.elasticModulus;
    const fd = this.material.compressiveStrength;
    for (let index = 0; index < cuts.length - 1; index += 1) {
      const left = cuts[index]!;
      const right = cuts[index + 1]!;
      const strain = axialStrain + (curvature * (left + right)) / 2;
      if (strain <= 0) continue;
      const width = right - left;
      compressedDepth += width;
      if (strain >= yieldStrain) {
        plasticDepth += width;
        axialForce += this.width * fd * width;
        moment += (this.width * fd * (right ** 2 - left ** 2)) / 2;
      } else {
        const first = (right ** 2 - left ** 2) / 2;
        const second = (right ** 3 - left ** 3) / 3;
        axialForce += this.width * E * (axialStrain * width + curvature * first);
        moment += this.width * E * (axialStrain * first + curvature * second);
        elasticArea += this.width * E * width;
        elasticFirstMoment += this.width * E * first;
        elasticSecondMoment += this.width * E * second;
      }
    }
    return {
      axialForce,
      moment,
      elasticArea,
      elasticFirstMoment,
      elasticSecondMoment,
      compressedDepth,
      plasticDepth,
    };
  }

  /** Solve the axial strain at fixed N and curvature; returns the consistent bending tangent. */
  public evaluate(axialForce: number, curvature: number): MasonryElastoplasticSectionState {
    if (
      !Number.isFinite(axialForce) ||
      !Number.isFinite(curvature) ||
      axialForce <= 0 ||
      axialForce >= this.axialCapacity
    ) {
      throw new Error("Masonry section requires 0 < N < A fd and finite curvature.");
    }
    const half = this.thickness / 2;
    const yieldStrain = this.material.compressiveStrength / this.material.elasticModulus;
    let lower = -Math.abs(curvature) * half;
    let upper = yieldStrain + Math.abs(curvature) * half;
    for (let iteration = 0; iteration < 64; iteration += 1) {
      const middle = (lower + upper) / 2;
      if (this.integrate(middle, curvature).axialForce < axialForce) lower = middle;
      else upper = middle;
    }
    const axialStrain = (lower + upper) / 2;
    const values = this.integrate(axialStrain, curvature);
    const neutralAxis = curvature === 0 ? 0 : -axialStrain / curvature;
    const compressionInterval =
      curvature > 0
        ? { from: Math.max(-half, Math.min(half, neutralAxis)), to: half }
        : curvature < 0
          ? { from: -half, to: Math.max(-half, Math.min(half, neutralAxis)) }
          : { from: -half, to: half };
    const momentTangent =
      values.elasticArea > 0
        ? Math.max(
            0,
            values.elasticSecondMoment - values.elasticFirstMoment ** 2 / values.elasticArea,
          )
        : 0;
    return {
      axialForce,
      curvature,
      axialStrain,
      moment: values.moment,
      momentTangent,
      momentAxialTangent:
        values.elasticArea > 0 ? values.elasticFirstMoment / values.elasticArea : 0,
      compressedDepth: values.compressedDepth,
      compressionInterval,
      plasticDepth: values.plasticDepth,
      maximumCompressiveStress: this.material.stress(axialStrain + Math.abs(curvature) * half),
    };
  }
}
