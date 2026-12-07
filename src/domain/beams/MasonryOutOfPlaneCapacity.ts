import { searchStableLoadBoundary } from "../solvers/continuation/StableLoadIntervalSearch.js";
import type {
  StableLoadBoundary,
  StableLoadPoint,
} from "../solvers/continuation/StableLoadIntervalSearch.js";
import { MasonryOutOfPlaneFrame } from "./MasonryOutOfPlaneFrame.js";
import type {
  MasonryOutOfPlaneFrameInput,
  MasonryFrameSolveResult,
} from "./MasonryOutOfPlaneFrame.js";

export interface MasonryOutOfPlaneCapacityResult {
  status: "verified" | "unstable-at-design" | "section-limit-at-design" | "indeterminate";
  design: MasonryFrameSolveResult;
  minimumTopForce: number | null;
  maximumTopForce: number | null;
  limitMultiplier: number | null;
  phiTop: number | null;
  phiBase: number | null;
  utilization: number | null;
  upperLimitKind: "global-tangent-loss" | "axial-section-limit" | null;
  lowerLimitKind: "global-tangent-loss" | "section-limit" | null;
  upperBoundary: StableLoadBoundary<MasonryFrameSolveResult> | null;
  lowerBoundary: StableLoadBoundary<MasonryFrameSolveResult> | null;
  upperContinuation: MasonryDisplacementBoundary | null;
  lowerContinuation: MasonryDisplacementBoundary | null;
}

export interface MasonryDisplacementBoundary {
  status: "found" | "indeterminate";
  stable: MasonryFrameSolveResult;
  unstable: MasonryFrameSolveResult | null;
  path: MasonryFrameSolveResult[];
}

function traceDisplacementBoundary(
  frame: MasonryOutOfPlaneFrame,
  seed: MasonryFrameSolveResult,
  direction: "upper" | "lower",
): MasonryDisplacementBoundary {
  const controlDof = frame.freeDofs.indexOf(2 * Math.floor(frame.input.elementCount / 2));
  const initialDisplacement = seed.coordinates[controlDof]!;
  let step =
    Math.max(0.05, Math.abs(initialDisplacement) * 0.1) * (initialDisplacement < 0 ? -1 : 1);
  let stable = seed;
  const path = [seed];
  for (let iteration = 0; iteration < 120; iteration += 1) {
    const trial = frame.solveAtDisplacement(stable, step);
    path.push(trial);
    if (trial.status === "not-converged" || trial.status === "section-limit") {
      step /= 2;
      if (Math.abs(step) < 1e-5) {
        return { status: "indeterminate", stable, unstable: null, path };
      }
      continue;
    }
    if (trial.status === "unstable") {
      let unstable = trial;
      for (let refinement = 0; refinement < 25; refinement += 1) {
        const increment = (unstable.coordinates[controlDof]! - stable.coordinates[controlDof]!) / 2;
        if (Math.abs(increment) < 1e-5) {
          return { status: "found", stable, unstable, path };
        }
        const middle = frame.solveAtDisplacement(stable, increment);
        path.push(middle);
        if (middle.status === "stable") stable = middle;
        else if (middle.status === "unstable") unstable = middle;
        else return { status: "indeterminate", stable, unstable, path };
      }
      return { status: "found", stable, unstable, path };
    }
    const loadChange = trial.loadMultiplier - stable.loadMultiplier;
    if (
      (direction === "upper" && loadChange < -1e-8) ||
      (direction === "lower" && loadChange > 1e-8)
    ) {
      return { status: "indeterminate", stable, unstable: null, path };
    }
    stable = trial;
    step *= 1.25;
  }
  return { status: "indeterminate", stable, unstable: null, path };
}

/** Fixed-wind, fixed-self-weight vertical-load capacity on the design point's stable branch. */
export class MasonryOutOfPlaneCapacity {
  public constructor(public readonly input: MasonryOutOfPlaneFrameInput) {}

  public solve(
    options: { forceTolerance?: number; maxEvaluations?: number } = {},
  ): MasonryOutOfPlaneCapacityResult {
    const tolerance = options.forceTolerance ?? 100;
    const maxEvaluations = options.maxEvaluations ?? 120;
    if (
      !Number.isFinite(tolerance) ||
      tolerance <= 0 ||
      !Number.isInteger(maxEvaluations) ||
      maxEvaluations < 3
    ) {
      throw new Error("Masonry capacity search requires positive numerical settings.");
    }
    const designTop = this.input.topAxialForce;
    const scale = designTop > 0 ? designTop : 1;
    const frame = new MasonryOutOfPlaneFrame({ ...this.input, topAxialForce: scale });
    const totalWeight =
      this.input.designUnitWeight *
      this.input.section.width *
      this.input.section.thickness *
      this.input.height;
    const upperEdge = this.input.section.axialCapacity - totalWeight;
    const trivialZeroState =
      designTop === 0 && totalWeight === 0 && this.input.uniformPressure === 0;
    const design: MasonryFrameSolveResult = trivialZeroState
      ? {
          status: "stable",
          loadMultiplier: 0,
          iterations: 0,
          coordinates: frame.initialCoordinates(),
          evaluation: null,
          warning: "The unloaded state has no compressive section response.",
        }
      : frame.solve(designTop / scale);
    const empty = (
      status: MasonryOutOfPlaneCapacityResult["status"],
    ): MasonryOutOfPlaneCapacityResult => ({
      status,
      design,
      minimumTopForce: null,
      maximumTopForce: null,
      limitMultiplier: null,
      phiTop: null,
      phiBase: null,
      utilization: null,
      upperLimitKind: null,
      lowerLimitKind: null,
      upperBoundary: null,
      lowerBoundary: null,
      upperContinuation: null,
      lowerContinuation: null,
    });
    if (design.status === "section-limit" || designTop >= upperEdge) {
      return empty("section-limit-at-design");
    }
    if (design.status === "unstable") return empty("unstable-at-design");
    if (design.status !== "stable") return empty("indeterminate");
    const seedForce = trivialZeroState
      ? Math.min(upperEdge / 2, Math.max(upperEdge * 1e-5, tolerance))
      : designTop;
    const seed = trivialZeroState ? frame.solve(seedForce / scale) : design;
    if (seed.status !== "stable") return empty("indeterminate");
    const initial: StableLoadPoint<MasonryFrameSolveResult> = {
      load: seedForce,
      status: "stable",
      state: seed,
    };
    const evaluate = (
      load: number,
      seed: MasonryFrameSolveResult,
    ): StableLoadPoint<MasonryFrameSolveResult> => {
      if (load >= upperEdge) return { load, status: "physical-limit", state: null };
      if (load === 0 && totalWeight === 0 && this.input.uniformPressure === 0) {
        return { load, status: "stable", state: seed };
      }
      const state = frame.solve(load / scale, seed.coordinates);
      return {
        load,
        status:
          state.status === "stable"
            ? "stable"
            : state.status === "unstable"
              ? "unstable"
              : state.status === "section-limit"
                ? "physical-limit"
                : "indeterminate",
        state,
      };
    };
    const upperBoundary = searchStableLoadBoundary({
      start: initial,
      edgeLoad: upperEdge,
      direction: 1,
      tolerance,
      maxEvaluations,
      evaluate,
    });
    const lowerBoundary: StableLoadBoundary<MasonryFrameSolveResult> = trivialZeroState
      ? {
          status: "domain-edge",
          stablePoint: { load: 0, status: "stable", state: design },
          boundaryPoint: null,
          evaluations: [{ load: 0, status: "stable", state: design }],
        }
      : searchStableLoadBoundary({
          start: initial,
          edgeLoad: 0,
          direction: -1,
          tolerance,
          maxEvaluations,
          evaluate,
        });
    const upperContinuation =
      upperBoundary.status === "indeterminate" && upperBoundary.stablePoint.state !== null
        ? traceDisplacementBoundary(frame, upperBoundary.stablePoint.state, "upper")
        : null;
    const lowerContinuation =
      lowerBoundary.status === "indeterminate" && lowerBoundary.stablePoint.state !== null
        ? traceDisplacementBoundary(frame, lowerBoundary.stablePoint.state, "lower")
        : null;
    if (
      (upperBoundary.status === "indeterminate" && upperContinuation?.status !== "found") ||
      (lowerBoundary.status === "indeterminate" && lowerContinuation?.status !== "found")
    ) {
      return {
        ...empty("indeterminate"),
        upperBoundary,
        lowerBoundary,
        upperContinuation,
        lowerContinuation,
      };
    }
    const maximumTopForce =
      upperContinuation?.status === "found"
        ? upperContinuation.stable.loadMultiplier * scale
        : upperBoundary.status === "domain-edge"
          ? upperEdge
          : upperBoundary.stablePoint.load;
    const minimumTopForce =
      lowerContinuation?.status === "found"
        ? lowerContinuation.stable.loadMultiplier * scale
        : lowerBoundary.status === "domain-edge"
          ? 0
          : lowerBoundary.stablePoint.load;
    const axialCapacity = this.input.section.axialCapacity;
    const upperLimitKind =
      upperContinuation?.status === "found" || upperBoundary.boundaryPoint?.status === "unstable"
        ? "global-tangent-loss"
        : "axial-section-limit";
    const lowerLimitKind =
      lowerContinuation?.status === "found" || lowerBoundary.boundaryPoint?.status === "unstable"
        ? "global-tangent-loss"
        : lowerBoundary.status === "found"
          ? "section-limit"
          : null;
    return {
      status: "verified",
      design,
      minimumTopForce,
      maximumTopForce,
      limitMultiplier: designTop > 0 ? maximumTopForce / designTop : null,
      phiTop: maximumTopForce / axialCapacity,
      phiBase: (maximumTopForce + totalWeight) / axialCapacity,
      utilization: maximumTopForce > 0 ? designTop / maximumTopForce : null,
      upperLimitKind,
      lowerLimitKind,
      upperBoundary,
      lowerBoundary,
      upperContinuation,
      lowerContinuation,
    };
  }
}
