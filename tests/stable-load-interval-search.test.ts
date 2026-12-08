import assert from "node:assert/strict";
import test from "node:test";
import { searchStableLoadBoundary } from "structural-checks-ts";

void test("boundary search follows both ends of a stable interval", () => {
  const start = { load: 5, status: "stable" as const, state: [0] };
  const evaluate = (load: number) => ({
    load,
    status: load >= 2 && load <= 8 ? ("stable" as const) : ("physical-limit" as const),
    state: [load],
  });
  const upper = searchStableLoadBoundary({
    start,
    edgeLoad: 10,
    direction: 1,
    tolerance: 1e-4,
    maxEvaluations: 100,
    evaluate,
  });
  const lower = searchStableLoadBoundary({
    start,
    edgeLoad: 0,
    direction: -1,
    tolerance: 1e-4,
    maxEvaluations: 100,
    evaluate,
  });
  assert.equal(upper.status, "found");
  assert.equal(lower.status, "found");
  assert.ok(Math.abs(upper.stablePoint.load - 8) < 1e-4);
  assert.ok(Math.abs(lower.stablePoint.load - 2) < 1e-4);
});

void test("numerical indeterminacy is never relabeled a physical limit", () => {
  const result = searchStableLoadBoundary({
    start: { load: 1, status: "stable", state: 0 },
    edgeLoad: 3,
    direction: 1,
    tolerance: 1e-4,
    maxEvaluations: 100,
    evaluate: (load) => ({ load, status: load < 1.5 ? "stable" : "indeterminate", state: 0 }),
  });
  assert.equal(result.status, "indeterminate");
});
