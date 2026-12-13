import { NonlinearEquilibriumContinuationSolver } from "../solvers/continuation/NonlinearEquilibriumContinuationSolver.js";
import { BandedLinearSolver } from "../math/BandedLinearSolver.js";
import type { NonlinearEquilibriumEvaluation } from "../solvers/continuation/NonlinearEquilibriumContinuationSolver.js";
import type {
  MasonryElastoplasticRectangularSection,
  MasonryElastoplasticSectionState,
} from "../sections/masonry/MasonryElastoplasticRectangularSection.js";

export interface MasonryOutOfPlaneFrameInput {
  units: { force: "N"; length: "mm" };
  height: number;
  section: MasonryElastoplasticRectangularSection;
  topAxialForce: number;
  topEccentricity: number;
  /** Signed eccentricity of the total axial resultant at the base, in mm. */
  bottomResultantEccentricity?: number;
  uniformPressure: number;
  designUnitWeight: number;
  initialImperfection?: number;
  elementCount?: number;
}

export interface MasonryFrameStation {
  heightFromBase: number;
  axialForce: number;
  deflection: number;
  curvature: number;
  moment: number;
  section: MasonryElastoplasticSectionState;
}

/** Recovery at mesh nodes from the equilibrium moment and the section law. */
export interface MasonryFrameNode {
  heightFromBase: number;
  axialForce: number;
  deflection: number;
  curvature: number;
  status: "resolved" | "zero-axial" | "section-limit";
  section: MasonryElastoplasticSectionState | null;
}

export interface MasonryFrameEvaluation extends NonlinearEquilibriumEvaluation {
  readonly tangent: number[][];
  readonly stations: MasonryFrameStation[];
  readonly maximumDeflection: number;
  readonly minimumSectionTangent: number;
}

export interface MasonryFrameSolveResult {
  status: "stable" | "unstable" | "not-converged" | "section-limit";
  loadMultiplier: number;
  iterations: number;
  coordinates: number[];
  evaluation: MasonryFrameEvaluation | null;
  nodes?: MasonryFrameNode[];
  warning: string | null;
}

/** Pinned Euler-Bernoulli mesh with elementwise axial force and exact section integration. */
export class MasonryOutOfPlaneFrame {
  public readonly input: Required<MasonryOutOfPlaneFrameInput>;
  public readonly freeDofs: number[];

  public constructor(input: MasonryOutOfPlaneFrameInput) {
    const resolved = {
      ...input,
      initialImperfection: input.initialImperfection ?? 0,
      bottomResultantEccentricity: input.bottomResultantEccentricity ?? 0,
      elementCount: input.elementCount ?? 16,
    };
    if (resolved.units?.force !== "N" || resolved.units.length !== "mm") {
      throw new Error("Masonry frame inputs require N and mm units.");
    }
    if (
      !Number.isFinite(resolved.height) ||
      resolved.height <= 0 ||
      !Number.isFinite(resolved.topAxialForce) ||
      resolved.topAxialForce < 0 ||
      !Number.isFinite(resolved.topEccentricity) ||
      !Number.isFinite(resolved.bottomResultantEccentricity) ||
      !Number.isFinite(resolved.uniformPressure) ||
      !Number.isFinite(resolved.designUnitWeight) ||
      resolved.designUnitWeight < 0 ||
      !Number.isFinite(resolved.initialImperfection) ||
      !Number.isInteger(resolved.elementCount) ||
      resolved.elementCount < 2
    ) {
      throw new Error("Masonry frame geometry, actions or mesh are invalid.");
    }
    this.input = resolved;
    this.freeDofs = Array.from(
      { length: 2 * (resolved.elementCount + 1) },
      (_, index) => index,
    ).filter((index) => index !== 0 && index !== 2 * resolved.elementCount);
  }

  public initialCoordinates(): number[] {
    return this.freeDofs.map(() => 0);
  }

  private recoverSectionAtMoment(
    axialForce: number,
    targetMoment: number,
  ): MasonryElastoplasticSectionState | null {
    const section = this.input.section;
    const limit = section.plasticMomentCapacity(axialForce);
    if (Math.abs(targetMoment) >= limit) return null;
    if (Math.abs(targetMoment) <= 1e-8) return section.evaluate(axialForce, 0);

    const sign = Math.sign(targetMoment);
    const inertia = (section.width * section.thickness ** 3) / 12;
    const elasticRigidity = section.material.elasticModulus * inertia;
    let lower = 0;
    let upper = Math.max(1e-12, Math.abs(targetMoment) / elasticRigidity);
    let bracketed = false;
    for (let iteration = 0; iteration < 64; iteration += 1) {
      if (sign * section.evaluate(axialForce, sign * upper).moment >= Math.abs(targetMoment)) {
        bracketed = true;
        break;
      }
      upper *= 2;
    }
    if (!bracketed)
      throw new Error("Masonry node moment recovery could not bracket the section response.");
    for (let iteration = 0; iteration < 48; iteration += 1) {
      const middle = (lower + upper) / 2;
      if (sign * section.evaluate(axialForce, sign * middle).moment < Math.abs(targetMoment))
        lower = middle;
      else upper = middle;
    }
    return section.evaluate(axialForce, (sign * (lower + upper)) / 2);
  }

  /** Post-process a solved displacement field without changing Gauss integration or equilibrium. */
  public recoverNodes(coordinates: readonly number[], multiplier: number): MasonryFrameNode[] {
    if (
      coordinates.length !== this.freeDofs.length ||
      !Number.isFinite(multiplier) ||
      multiplier < 0
    ) {
      throw new Error("Masonry node recovery requires valid coordinates and load multiplier.");
    }
    const {
      height,
      section,
      topAxialForce,
      topEccentricity,
      bottomResultantEccentricity,
      uniformPressure,
      designUnitWeight,
      initialImperfection,
      elementCount,
    } = this.input;
    const full = new Array<number>(2 * (elementCount + 1)).fill(0);
    this.freeDofs.forEach((fullIndex, index) => {
      full[fullIndex] = coordinates[index]!;
    });
    const length = height / elementCount;
    const area = section.width * section.thickness;
    const topForce = multiplier * topAxialForce;
    const totalWeight = designUnitWeight * area * height;
    const lineLoad = uniformPressure * section.width;
    return Array.from({ length: elementCount + 1 }, (_, node): MasonryFrameNode => {
      const z = node * length;
      const curvatures: number[] = [];
      for (const [element, local] of [
        [node - 1, 1],
        [node, 0],
      ] as const) {
        if (element < 0 || element >= elementCount) continue;
        const shape = this.shape(local, length);
        const indices = [2 * element, 2 * element + 1, 2 * element + 2, 2 * element + 3];
        curvatures.push(
          indices.reduce(
            (sum, index, component) => sum + shape.curvature[component]! * full[index]!,
            0,
          ),
        );
      }
      const geometricCurvature =
        curvatures.reduce((sum, value) => sum + value, 0) / curvatures.length;
      const axialForce = topForce + designUnitWeight * area * (height - z);
      const deflection = full[2 * node]! + initialImperfection * Math.sin((Math.PI * z) / height);
      const firstOrderMoment =
        (topForce * topEccentricity * z) / height +
        (topForce + totalWeight) * bottomResultantEccentricity * (1 - z / height) +
        (lineLoad * z * (height - z)) / 2;
      const targetMoment = firstOrderMoment + axialForce * deflection;
      if (!Number.isFinite(targetMoment))
        throw new Error("Masonry node equilibrium moment is not finite.");
      let status: MasonryFrameNode["status"] =
        axialForce <= 0
          ? "zero-axial"
          : axialForce >= section.axialCapacity
            ? "section-limit"
            : "resolved";
      const recoveredSection =
        status === "resolved" ? this.recoverSectionAtMoment(axialForce, targetMoment) : null;
      if (status === "resolved" && recoveredSection === null) status = "section-limit";
      return {
        heightFromBase: z,
        axialForce,
        deflection,
        curvature: recoveredSection?.curvature ?? geometricCurvature,
        status,
        section: recoveredSection,
      };
    });
  }

  private shape(
    s: number,
    length: number,
  ): {
    displacement: number[];
    slope: number[];
    curvature: number[];
  } {
    return {
      displacement: [
        1 - 3 * s * s + 2 * s * s * s,
        length * (s - 2 * s * s + s * s * s),
        3 * s * s - 2 * s * s * s,
        length * (-s * s + s * s * s),
      ],
      slope: [
        (-6 * s + 6 * s * s) / length,
        1 - 4 * s + 3 * s * s,
        (6 * s - 6 * s * s) / length,
        -2 * s + 3 * s * s,
      ],
      curvature: [
        (6 - 12 * s) / length ** 2,
        (4 - 6 * s) / length,
        (-6 + 12 * s) / length ** 2,
        (2 - 6 * s) / length,
      ],
    };
  }

  public evaluate(coordinates: readonly number[], multiplier: number): MasonryFrameEvaluation {
    if (
      coordinates.length !== this.freeDofs.length ||
      !Number.isFinite(multiplier) ||
      multiplier < 0
    ) {
      throw new Error("Masonry frame coordinates or load multiplier are invalid.");
    }
    const {
      height,
      section,
      topAxialForce,
      topEccentricity,
      bottomResultantEccentricity,
      uniformPressure,
      designUnitWeight,
      initialImperfection,
      elementCount,
    } = this.input;
    const full = new Array<number>(2 * (elementCount + 1)).fill(0);
    this.freeDofs.forEach((fullIndex, index) => {
      full[fullIndex] = coordinates[index]!;
    });
    const size = full.length;
    const residual = new Array<number>(size).fill(0);
    const scalableDerivative = new Array<number>(size).fill(0);
    const tangent = Array.from({ length: size }, () => new Array<number>(size).fill(0));
    const length = height / elementCount;
    const area = section.width * section.thickness;
    const lineLoad = uniformPressure * section.width;
    const stations: MasonryFrameStation[] = [];
    let minimumSectionTangent = Number.POSITIVE_INFINITY;
    const gauss = [(1 - 1 / Math.sqrt(3)) / 2, (1 + 1 / Math.sqrt(3)) / 2];
    for (let element = 0; element < elementCount; element += 1) {
      const start = element * length;
      const middle = start + length / 2;
      const axialForce = multiplier * topAxialForce + designUnitWeight * area * (height - middle);
      if (axialForce <= 0 || axialForce >= section.axialCapacity) {
        throw new Error("Masonry frame section axial force lies outside 0 < N < A fd.");
      }
      const indices = [2 * element, 2 * element + 1, 2 * element + 2, 2 * element + 3];
      for (const s of gauss) {
        const z = start + s * length;
        const shape = this.shape(s, length);
        const component = (values: number[]) =>
          indices.reduce((sum, index, local) => sum + values[local]! * full[index]!, 0);
        const displacement = component(shape.displacement);
        const slope = component(shape.slope);
        const curvature = component(shape.curvature);
        const initialSlope =
          ((initialImperfection * Math.PI) / height) * Math.cos((Math.PI * z) / height);
        const initialDisplacement = initialImperfection * Math.sin((Math.PI * z) / height);
        const state = section.evaluate(axialForce, curvature);
        minimumSectionTangent = Math.min(minimumSectionTangent, state.momentTangent);
        const weight = length / 2;
        for (let a = 0; a < 4; a += 1) {
          const row = indices[a]!;
          residual[row]! +=
            weight *
            (shape.curvature[a]! * state.moment -
              axialForce * shape.slope[a]! * (slope + initialSlope) -
              lineLoad * shape.displacement[a]!);
          scalableDerivative[row]! +=
            weight *
            topAxialForce *
            (shape.curvature[a]! * state.momentAxialTangent -
              shape.slope[a]! * (slope + initialSlope));
          for (let b = 0; b < 4; b += 1) {
            tangent[row]![indices[b]!]! +=
              weight *
              (shape.curvature[a]! * state.momentTangent * shape.curvature[b]! -
                axialForce * shape.slope[a]! * shape.slope[b]!);
          }
        }
        stations.push({
          heightFromBase: z,
          axialForce,
          deflection: displacement + initialDisplacement,
          curvature,
          moment: state.moment,
          section: state,
        });
      }
    }
    const topRotation = 2 * elementCount + 1;
    residual[topRotation]! += multiplier * topAxialForce * topEccentricity;
    scalableDerivative[topRotation]! += topAxialForce * topEccentricity;
    const baseAxialForce = multiplier * topAxialForce + designUnitWeight * area * height;
    residual[1]! -= baseAxialForce * bottomResultantEccentricity;
    scalableDerivative[1]! -= topAxialForce * bottomResultantEccentricity;
    const freeResidual = this.freeDofs.map((index) => residual[index]!);
    const freeTangent = this.freeDofs.map((row) =>
      this.freeDofs.map((column) => tangent[row]![column]!),
    );
    for (let row = 0; row < freeTangent.length; row += 1) {
      for (let column = 0; column < row; column += 1) {
        const symmetric = (freeTangent[row]![column]! + freeTangent[column]![row]!) / 2;
        freeTangent[row]![column] = symmetric;
        freeTangent[column]![row] = symmetric;
      }
    }
    return {
      residual: freeResidual,
      tangent: freeTangent,
      scalableDerivative: this.freeDofs.map((index) => scalableDerivative[index]!),
      stations,
      maximumDeflection: Math.max(...stations.map((station) => Math.abs(station.deflection))),
      minimumSectionTangent,
    };
  }

  public solve(
    multiplier = 1,
    initialCoordinates = this.initialCoordinates(),
  ): MasonryFrameSolveResult {
    const { height, section, topAxialForce, uniformPressure } = this.input;
    const forceScale = Math.max(
      1,
      topAxialForce,
      Math.abs(uniformPressure * section.width * height),
    );
    const solver = new NonlinearEquilibriumContinuationSolver<MasonryFrameEvaluation>({
      scaling: {
        coordinateScales: this.freeDofs.map((index) => (index % 2 === 0 ? 1 / height : 1)),
        residualScales: this.freeDofs.map((index) =>
          index % 2 === 0 ? 1 / forceScale : 1 / (forceScale * height),
        ),
      },
      tolerance: 1e-8,
      maxIterations: 40,
      maximumLineSearchIterations: 16,
      minimumLineSearchFactor: 1e-5,
    });
    try {
      const result = solver.solve({
        initialCoordinates,
        initialLambda: multiplier,
        evaluate: (values, alpha) => this.evaluate(values, alpha),
      });
      let status: MasonryFrameSolveResult["status"] = "not-converged";
      if (result.converged) {
        const scales = this.freeDofs.map((index) => (index % 2 === 0 ? height : 1));
        const scaledTangent = result.evaluation.tangent.map((row, i) =>
          row.map((value, j) => value * scales[i]! * scales[j]!),
        );
        try {
          new BandedLinearSolver().factorize(scaledTangent);
          status = "stable";
        } catch {
          status = "unstable";
        }
      }
      return {
        status,
        loadMultiplier: multiplier,
        iterations: result.iterations,
        coordinates: [...result.coordinates],
        evaluation: result.evaluation,
        ...(result.converged ? { nodes: this.recoverNodes(result.coordinates, multiplier) } : {}),
        warning: result.warning,
      };
    } catch (error) {
      const warning = error instanceof Error ? error.message : String(error);
      return {
        status: warning.includes("section axial force lies outside")
          ? "section-limit"
          : "not-converged",
        loadMultiplier: multiplier,
        iterations: 0,
        coordinates: [...initialCoordinates],
        evaluation: null,
        warning,
      };
    }
  }

  /** Follow an equilibrium branch through a fold by prescribing a midpoint displacement increment. */
  public solveAtDisplacement(
    reference: MasonryFrameSolveResult,
    displacementIncrement: number,
  ): MasonryFrameSolveResult {
    if (reference.evaluation === null || !Number.isFinite(displacementIncrement)) {
      throw new Error(
        "Displacement continuation requires a solved reference state and finite increment.",
      );
    }
    const { height, section, topAxialForce, uniformPressure, elementCount } = this.input;
    const forceScale = Math.max(
      1,
      topAxialForce,
      Math.abs(uniformPressure * section.width * height),
    );
    const controlDof = this.freeDofs.indexOf(2 * Math.floor(elementCount / 2));
    const solver = new NonlinearEquilibriumContinuationSolver<MasonryFrameEvaluation>({
      scaling: {
        coordinateScales: this.freeDofs.map((index) => (index % 2 === 0 ? 1 / height : 1)),
        residualScales: this.freeDofs.map((index) =>
          index % 2 === 0 ? 1 / forceScale : 1 / (forceScale * height),
        ),
      },
      tolerance: 1e-8,
      maxIterations: 40,
      maximumLineSearchIterations: 16,
      minimumLineSearchFactor: 1e-5,
    });
    try {
      const solved = solver.solve({
        initialCoordinates: reference.coordinates,
        initialLambda: reference.loadMultiplier,
        evaluate: (values, alpha) => this.evaluate(values, alpha),
        constraint: {
          type: "displacement",
          dof: controlDof,
          reference: reference.coordinates[controlDof]!,
          target: displacementIncrement,
        },
      });
      let status: MasonryFrameSolveResult["status"] = "not-converged";
      if (solved.converged) {
        const scales = this.freeDofs.map((index) => (index % 2 === 0 ? height : 1));
        const scaledTangent = solved.evaluation.tangent.map((row, i) =>
          row.map((value, j) => value * scales[i]! * scales[j]!),
        );
        try {
          new BandedLinearSolver().factorize(scaledTangent);
          status = "stable";
        } catch {
          status = "unstable";
        }
      }
      return {
        status,
        loadMultiplier: solved.lambda,
        iterations: solved.iterations,
        coordinates: [...solved.coordinates],
        evaluation: solved.evaluation,
        ...(solved.converged
          ? { nodes: this.recoverNodes(solved.coordinates, solved.lambda) }
          : {}),
        warning: solved.warning,
      };
    } catch (error) {
      return {
        status: "not-converged",
        loadMultiplier: reference.loadMultiplier,
        iterations: 0,
        coordinates: [...reference.coordinates],
        evaluation: null,
        warning: error instanceof Error ? error.message : String(error),
      };
    }
  }
}
