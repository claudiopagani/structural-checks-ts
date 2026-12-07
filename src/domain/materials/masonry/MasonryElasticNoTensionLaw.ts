/** New monotonic masonry law; compression is positive and tension carries no stress. */
export class MasonryElasticNoTensionLaw {
  public readonly elasticModulus: number;
  public readonly compressiveStrength: number;

  public constructor(input: {
    units: { force: "N"; length: "mm" };
    elasticModulus: number;
    compressiveStrength: number;
  }) {
    if (input.units?.force !== "N" || input.units.length !== "mm") {
      throw new Error("Masonry material inputs require N and mm units.");
    }
    const { elasticModulus, compressiveStrength } = input;
    if (!Number.isFinite(elasticModulus) || elasticModulus <= 0) {
      throw new Error("Masonry elastic modulus must be positive.");
    }
    if (!Number.isFinite(compressiveStrength) || compressiveStrength <= 0) {
      throw new Error("Masonry compressive strength must be positive.");
    }
    this.elasticModulus = elasticModulus;
    this.compressiveStrength = compressiveStrength;
  }

  /** Stress in N/mm² for strain in mm/mm; compression has an unlimited perfect-plastic plateau. */
  public stress(compressiveStrain: number): number {
    if (!Number.isFinite(compressiveStrain)) throw new Error("Masonry strain must be finite.");
    return Math.min(this.compressiveStrength, Math.max(0, this.elasticModulus * compressiveStrain));
  }

  public toJSON(): { elasticModulus: number; compressiveStrength: number } {
    return { elasticModulus: this.elasticModulus, compressiveStrength: this.compressiveStrength };
  }
}
