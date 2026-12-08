import { DenseLinearSolver } from "../math/DenseLinearSolver.js";
import type {
  MasonryNoTensionRectangularSection,
  MasonryNoTensionSectionState,
} from "../sections/masonry/MasonryNoTensionRectangularSection.js";

export interface MasonryOutOfPlaneBeamColumnInput {
  units: { force: "N"; length: "mm" };
  height: number;
  section: MasonryNoTensionRectangularSection;
  topAxialForce: number;
  topEccentricity: number;
  uniformPressure: number;
  segmentCount?: number;
  maxIterations?: number;
  displacementTolerance?: number;
}

export interface MasonryOutOfPlaneBeamStation {
  heightFromBase: number;
  deflection: number;
  axialForce: number;
  firstOrderMoment: number;
  secondOrderMoment: number;
  section: MasonryNoTensionSectionState;
}

export interface MasonryOutOfPlaneBeamColumnResult {
  status: "converged" | "compression-limit-exceeded" | "not-converged" | "section-inadmissible";
  iterations: number;
  maximumDeflection: number;
  maximumCompressiveStress: number | null;
  compressionLimitExceeded: boolean | null;
  stations: MasonryOutOfPlaneBeamStation[];
}

/**
 * Pinned vertical strip under eccentric top compression and uniform transverse pressure.
 * Equilibrium uses M(z) = N e_top z/h + p b z(h-z)/2 + N y(z).
 * Positive M causes positive y. This is a fixed-load equilibrium analysis, not a capacity check.
 */
export class MasonryOutOfPlaneBeamColumn {
  private readonly input: Required<MasonryOutOfPlaneBeamColumnInput>;

  public constructor(input: MasonryOutOfPlaneBeamColumnInput) {
    if (input.units?.force !== "N" || input.units.length !== "mm") {
      throw new Error("Masonry beam-column inputs require N and mm units.");
    }
    const resolved = {
      ...input,
      segmentCount: input.segmentCount ?? 32,
      maxIterations: input.maxIterations ?? 200,
      displacementTolerance: input.displacementTolerance ?? 1e-9,
    };
    for (const [label, value] of Object.entries({
      height: resolved.height,
      topAxialForce: resolved.topAxialForce,
      topEccentricity: resolved.topEccentricity,
      uniformPressure: resolved.uniformPressure,
      displacementTolerance: resolved.displacementTolerance,
    })) {
      if (!Number.isFinite(value)) throw new Error(`${label} must be finite.`);
    }
    if (
      resolved.height <= 0 ||
      resolved.topAxialForce <= 0 ||
      resolved.displacementTolerance <= 0 ||
      !Number.isInteger(resolved.segmentCount) ||
      resolved.segmentCount < 4 ||
      !Number.isInteger(resolved.maxIterations) ||
      resolved.maxIterations < 1
    ) {
      throw new Error("Masonry beam-column geometry, compression and solver settings are invalid.");
    }
    this.input = resolved;
  }

  public solve(): MasonryOutOfPlaneBeamColumnResult {
    const {
      height,
      section,
      topAxialForce,
      topEccentricity,
      uniformPressure,
      segmentCount,
      maxIterations,
      displacementTolerance,
    } = this.input;
    const dz = height / segmentCount;
    const positions = Array.from({ length: segmentCount + 1 }, (_, index) => index * dz);
    const normals = positions.map(() => topAxialForce);
    const firstMoments = positions.map(
      (z) =>
        topAxialForce * topEccentricity * (z / height) +
        (uniformPressure * section.width * z * (height - z)) / 2,
    );
    let deflections = positions.map(() => 0);
    const linearSolver = new DenseLinearSolver();
    const matrix = Array.from({ length: segmentCount - 1 }, (_, row) =>
      Array.from({ length: segmentCount - 1 }, (_, column) =>
        row === column ? 2 : Math.abs(row - column) === 1 ? -1 : 0,
      ),
    );
    const stations = (): MasonryOutOfPlaneBeamStation[] =>
      positions.map((z, index) => {
        const secondOrderMoment = normals[index]! * deflections[index]!;
        return {
          heightFromBase: z,
          deflection: deflections[index]!,
          axialForce: normals[index]!,
          firstOrderMoment: firstMoments[index]!,
          secondOrderMoment,
          section: section.evaluate(normals[index]!, firstMoments[index]! + secondOrderMoment),
        };
      });
    const result = (
      status: MasonryOutOfPlaneBeamColumnResult["status"],
      iterations: number,
    ): MasonryOutOfPlaneBeamColumnResult => {
      const states = stations();
      const stresses = states.map((station) => station.section.maximumCompressiveStress);
      const valid = stresses.every((stress) => stress !== null);
      const maximumCompressiveStress = valid ? Math.max(...stresses) : null;
      const compressionLimitExceeded =
        status === "converged" && maximumCompressiveStress !== null
          ? maximumCompressiveStress > section.material.compressiveStrength
          : null;
      return {
        status: compressionLimitExceeded ? "compression-limit-exceeded" : status,
        iterations,
        maximumDeflection: Math.max(...deflections.map(Math.abs)),
        maximumCompressiveStress,
        compressionLimitExceeded,
        stations: states,
      };
    };
    for (let iteration = 1; iteration <= maxIterations; iteration += 1) {
      const states = stations();
      if (states.some((station) => station.section.curvature === null)) {
        return result("section-inadmissible", iteration);
      }
      const rhs = states.slice(1, -1).map((station) => dz ** 2 * station.section.curvature!);
      const candidate = [0, ...linearSolver.solve(matrix, rhs), 0];
      const relaxed = candidate.map((value, index) =>
        index === 0 || index === segmentCount ? 0 : 0.5 * value + 0.5 * deflections[index]!,
      );
      const delta = Math.max(
        ...relaxed.map((value, index) => Math.abs(value - deflections[index]!)),
      );
      if (relaxed.some((value) => !Number.isFinite(value))) {
        return result("not-converged", iteration);
      }
      deflections = relaxed;
      if (delta <= displacementTolerance * Math.max(1, Math.max(...deflections.map(Math.abs)))) {
        return result("converged", iteration);
      }
    }
    return result("not-converged", maxIterations);
  }
}
