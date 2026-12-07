import type { MasonryElasticNoTensionLaw } from "../../materials/masonry/MasonryElasticNoTensionLaw.js";

export interface MasonryNoTensionSectionState {
  axialForce: number;
  moment: number;
  curvature: number | null;
  compressedDepth: number | null;
  maximumCompressiveStress: number | null;
  crushingOnset: boolean;
  admissible: boolean;
}

/** Exact linear-elastic, no-tension rectangular section before compression crushing. N/mm units. */
export class MasonryNoTensionRectangularSection {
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
    const { width, thickness, material } = input;
    if (!Number.isFinite(width) || width <= 0 || !Number.isFinite(thickness) || thickness <= 0) {
      throw new Error("Masonry section width and thickness must be positive in mm.");
    }
    this.width = width;
    this.thickness = thickness;
    this.material = material;
  }

  public evaluate(axialForce: number, moment: number): MasonryNoTensionSectionState {
    if (!Number.isFinite(axialForce) || !Number.isFinite(moment) || axialForce <= 0) {
      throw new Error("Masonry section requires finite compressive N > 0 and finite M.");
    }
    const eccentricity = Math.abs(moment) / axialForce;
    if (eccentricity >= this.thickness / 2) {
      return {
        axialForce,
        moment,
        curvature: null,
        compressedDepth: null,
        maximumCompressiveStress: null,
        crushingOnset: false,
        admissible: false,
      };
    }
    const { width, thickness } = this;
    const elasticModulus = this.material.elasticModulus;
    let curvature: number;
    let compressedDepth: number;
    let maximumCompressiveStress: number;
    if (eccentricity <= thickness / 6) {
      curvature = (12 * moment) / (elasticModulus * width * thickness ** 3);
      compressedDepth = thickness;
      maximumCompressiveStress =
        axialForce / (width * thickness) + (6 * Math.abs(moment)) / (width * thickness ** 2);
    } else {
      compressedDepth = 3 * (thickness / 2 - eccentricity);
      maximumCompressiveStress = (2 * axialForce) / (width * compressedDepth);
      curvature =
        (Math.sign(moment) * (2 * axialForce)) / (elasticModulus * width * compressedDepth ** 2);
    }
    return {
      axialForce,
      moment,
      curvature,
      compressedDepth,
      maximumCompressiveStress,
      crushingOnset: maximumCompressiveStress >= this.material.compressiveStrength,
      admissible: maximumCompressiveStress <= this.material.compressiveStrength,
    };
  }
}
