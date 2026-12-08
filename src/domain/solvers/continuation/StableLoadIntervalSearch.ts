export type StableLoadPointStatus = "stable" | "unstable" | "physical-limit" | "indeterminate";

export interface StableLoadPoint<TState> {
  load: number;
  status: StableLoadPointStatus;
  state: TState | null;
}

export interface StableLoadBoundary<TState> {
  status: "found" | "domain-edge" | "indeterminate";
  stablePoint: StableLoadPoint<TState>;
  boundaryPoint: StableLoadPoint<TState> | null;
  evaluations: StableLoadPoint<TState>[];
}

export interface StableLoadBoundaryInput<TState> {
  start: StableLoadPoint<TState>;
  edgeLoad: number;
  direction: -1 | 1;
  tolerance: number;
  maxEvaluations: number;
  evaluate: (load: number, stableState: TState) => StableLoadPoint<TState>;
}

/** Follows one connected stable branch and brackets its boundary without treating solver failure as collapse. */
export function searchStableLoadBoundary<TState>(
  input: StableLoadBoundaryInput<TState>,
): StableLoadBoundary<TState> {
  const { start, edgeLoad, direction, tolerance, maxEvaluations, evaluate } = input;
  if (
    start.status !== "stable" ||
    start.state === null ||
    !Number.isFinite(start.load) ||
    !Number.isFinite(edgeLoad) ||
    !Number.isFinite(tolerance) ||
    tolerance <= 0 ||
    !Number.isInteger(maxEvaluations) ||
    maxEvaluations < 3 ||
    direction * (edgeLoad - start.load) < 0
  ) {
    throw new Error(
      "Stable load search requires a stable seed, ordered edge and positive settings.",
    );
  }
  let stable = start;
  let step = Math.max(tolerance, Math.abs(edgeLoad - start.load) / 12);
  const evaluations: StableLoadPoint<TState>[] = [start];
  let bracket: StableLoadPoint<TState> | null = null;
  while (evaluations.length < maxEvaluations && Math.abs(edgeLoad - stable.load) > tolerance) {
    const trialLoad = stable.load + direction * Math.min(step, Math.abs(edgeLoad - stable.load));
    const trial = evaluate(trialLoad, stable.state!);
    evaluations.push(trial);
    if (trial.status === "stable" && trial.state !== null) {
      stable = trial;
      step *= 1.35;
      continue;
    }
    if (trial.status === "indeterminate") {
      step /= 2;
      if (step <= tolerance) {
        return { status: "indeterminate", stablePoint: stable, boundaryPoint: trial, evaluations };
      }
      continue;
    }
    bracket = trial;
    break;
  }
  if (bracket === null) {
    return {
      status: Math.abs(edgeLoad - stable.load) <= tolerance ? "domain-edge" : "indeterminate",
      stablePoint: stable,
      boundaryPoint: null,
      evaluations,
    };
  }
  while (evaluations.length < maxEvaluations && Math.abs(bracket.load - stable.load) > tolerance) {
    const trial = evaluate((stable.load + bracket.load) / 2, stable.state!);
    evaluations.push(trial);
    if (trial.status === "stable" && trial.state !== null) stable = trial;
    else if (trial.status === "indeterminate") {
      return { status: "indeterminate", stablePoint: stable, boundaryPoint: trial, evaluations };
    } else bracket = trial;
  }
  return {
    status: Math.abs(bracket.load - stable.load) <= tolerance ? "found" : "indeterminate",
    stablePoint: stable,
    boundaryPoint: bracket,
    evaluations,
  };
}
