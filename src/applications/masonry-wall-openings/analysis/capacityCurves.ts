import { round } from "../../../core/results/checkUtils.js";
import { isFiniteNumber } from "../../../core/validation.js";

type JsonRecord = Record<string, unknown>;
type CurvePoint = { id: string; displacement: number; baseShear: number };
const EPS = 1e-9;
export const DEFAULT_SAMPLE_COUNT = 6;

export function sourceString(value: unknown): string {
  if (value == null) return "";
  if (
    typeof value === "string" ||
    typeof value === "number" ||
    typeof value === "boolean" ||
    typeof value === "bigint" ||
    typeof value === "symbol" ||
    typeof value === "function"
  ) {
    return value.toString();
  }
  return Object.prototype.toString.call(value);
}

export function roundCurvePoints(points: readonly CurvePoint[] = []): CurvePoint[] {
  return points.map((point) => ({
    id: point.id,
    displacement: round(point.displacement),
    baseShear: round(point.baseShear),
  }));
}

// Both callers sample in ascending order. Once a segment ends below a query
// (including its tolerance), no later query can select that segment. Keep
// the original point order, even for coincident or descending segments.
function ascendingSampler(points: readonly CurvePoint[]) {
  let index = 0;
  return (displacement: number): number => {
    if (!Number.isFinite(displacement) || points.length === 0) return 0;
    const first = points[0];
    if (first && displacement <= first.displacement + EPS) return first.baseShear;
    for (; index < points.length - 1; index += 1) {
      const start = points[index];
      const end = points[index + 1];
      if (!start || !end || displacement > end.displacement + EPS) continue;
      const span = end.displacement - start.displacement;
      if (span <= EPS) return end.baseShear;
      const ratio = (displacement - start.displacement) / span;
      return start.baseShear + ratio * (end.baseShear - start.baseShear);
    }
    return points.at(-1)?.baseShear ?? 0;
  };
}

export function buildAggregateCapacityCurve(
  contributors: readonly { readonly curvePoints: readonly CurvePoint[] }[],
): CurvePoint[] {
  const displacements = new Set<number>();
  const samplers = contributors.map(({ curvePoints }) => {
    for (const point of curvePoints) {
      if (point && Number.isFinite(point.displacement)) displacements.add(point.displacement);
    }
    return ascendingSampler(curvePoints);
  });
  return [...displacements]
    .sort((a, b) => a - b)
    .map((displacement, index) => ({
      id: `global-point-${index + 1}`,
      displacement,
      baseShear: samplers.reduce((sum, sample) => sum + sample(displacement), 0),
    }));
}

export function metricDelta(
  id: string,
  label: string,
  aggregatedValue: number | null | undefined,
  femValue: number | null | undefined,
): JsonRecord {
  const delta =
    isFiniteNumber(aggregatedValue) && isFiniteNumber(femValue) ? femValue - aggregatedValue : null;
  const variationPercent =
    isFiniteNumber(delta) && isFiniteNumber(aggregatedValue) && Math.abs(aggregatedValue) > EPS
      ? (delta / aggregatedValue) * 100
      : null;

  return {
    id,
    label,
    aggregatedValue: round(aggregatedValue),
    femValue: round(femValue),
    delta: round(delta),
    variationPercent: round(variationPercent),
  };
}

export function sampleCurveComparison({
  aggregatedCurve,
  femCurve,
  yieldDisplacement,
  ultimateDisplacement,
  sampleCount = DEFAULT_SAMPLE_COUNT,
}: {
  aggregatedCurve: CurvePoint[];
  femCurve: CurvePoint[];
  yieldDisplacement: number;
  ultimateDisplacement: number;
  sampleCount?: number;
}): JsonRecord[] {
  const intermediateFractions = Array.from(
    { length: Math.max(1, sampleCount) },
    (_, index) => (index + 1) / (sampleCount + 1),
  );
  const sampleDisplacements = [
    0,
    yieldDisplacement,
    ...intermediateFractions.map((ratio) => ratio * ultimateDisplacement),
    ultimateDisplacement,
  ]
    .filter(Number.isFinite)
    .sort((left, right) => left - right)
    .filter(
      (value, index, values) =>
        index === 0 || Math.abs(value - (values[index - 1] ?? value)) > 1e-8,
    );

  const aggregated = ascendingSampler(aggregatedCurve);
  const fem = ascendingSampler(femCurve);
  return sampleDisplacements.map((displacement, index) => {
    const aggregatedBaseShear = aggregated(displacement);
    const femBaseShear = fem(displacement);
    const delta = femBaseShear - aggregatedBaseShear;
    const variationPercent =
      Math.abs(aggregatedBaseShear) > EPS ? (delta / aggregatedBaseShear) * 100 : null;

    return {
      id: `sample-${index + 1}`,
      displacement: round(displacement),
      aggregatedBaseShear: round(aggregatedBaseShear),
      femBaseShear: round(femBaseShear),
      delta: round(delta),
      variationPercent: round(variationPercent),
    };
  });
}

export function buildReading(
  metricDeltas: JsonRecord[],
  subject: "alignment" | "pier",
): JsonRecord {
  const metricById: Record<string, JsonRecord> = Object.fromEntries(
    metricDeltas.map((metric) => [String(metric.id), metric]),
  );
  const thresholds: Record<string, number> = {
    ks: 10,
    Vy: 10,
    du: 5,
  };
  const failedMetric = ["ks", "Vy", "du"].find((metricId) => {
    const variationPercent = metricById[metricId]?.variationPercent;

    return isFiniteNumber(variationPercent)
      ? Math.abs(variationPercent) > (thresholds[metricId] ?? 0)
      : false;
  });
  const outcome = failedMetric ? "attention" : "consistent";

  const headlines =
    subject === "alignment"
      ? {
          consistent:
            "Il pushover FEM globale dell'allineamento riproduce la curva aggregata con scarti contenuti su rigidezza, resistenza e deformabilita.",
          attention:
            "Il pushover FEM globale dell'allineamento mostra scarti non trascurabili rispetto alla curva aggregata e richiede una lettura cauta.",
        }
      : {
          consistent:
            "Il pushover FEM del maschio riproduce la curva aggregata con scarti contenuti su rigidezza, resistenza e deformabilita.",
          attention:
            "Il pushover FEM del maschio mostra scarti non trascurabili rispetto alla curva aggregata e richiede una lettura cauta.",
        };
  return {
    outcome,
    headline: headlines[outcome],
    governingMetricId: failedMetric ?? "aligned-response",
    messages: [
      `Scarto rigidezza ks: ${sourceString(round(metricById.ks?.variationPercent))}%.`,
      `Scarto resistenza Vy: ${sourceString(round(metricById.Vy?.variationPercent))}%.`,
      `Scarto deformabilita du: ${sourceString(round(metricById.du?.variationPercent))}%.`,
    ],
  };
}
