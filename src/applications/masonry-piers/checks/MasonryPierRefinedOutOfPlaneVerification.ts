import { VerificationResult } from "../../../core/results/VerificationResult.js";
import { RESULT_STATUS } from "../../../core/results/resultStatus.js";
import { MasonryOutOfPlaneCapacity } from "../../../domain/beams/MasonryOutOfPlaneCapacity.js";
import type { MasonryFrameSolveResult } from "../../../domain/beams/MasonryOutOfPlaneFrame.js";
import type { StableLoadPointStatus } from "../../../domain/solvers/continuation/StableLoadIntervalSearch.js";
import { MasonryElasticNoTensionLaw } from "../../../domain/materials/masonry/MasonryElasticNoTensionLaw.js";
import { MasonryElastoplasticRectangularSection } from "../../../domain/sections/masonry/MasonryElastoplasticRectangularSection.js";
import { withNormativeReferences } from "../../../norms/normativeReference.js";
import { ntc2018MasonryGammaM } from "../../../norms/ntc2018/masonry/ntc2018MasonryWallReduction.js";
import { NTC2018_MASONRY_WALL_STABILITY_REFERENCES } from "../../../norms/ntc2018/normativeReferences.js";
import { MasonryPierModel } from "../models/MasonryPierModel.js";

export interface MasonryPierRefinedOptions {
  model: MasonryPierModel | ConstructorParameters<typeof MasonryPierModel>[0];
  /** Signed initial sine-shaped crookedness amplitude in mm. */
  initialImperfectionMm: number;
  /** Signed eccentricity of the total base axial resultant, in mm. */
  bottomResultantEccentricityMm?: number;
  elementCount?: number;
  forceTolerance?: number;
  maxEvaluations?: number;
  benchmarkZeroSelfWeight?: boolean;
}

/** Serializable state in the internal N-mm unit system, with elevation measured from the base. */
export interface MasonryPierRefinedStationState {
  heightFromBase: number;
  axialForce: number;
  deflection: number;
  curvature: number;
  moment: number;
  appliedFirstOrderMoment: number;
  axialStrain: number;
  compressedDepth: number;
  compressionInterval: { from: number; to: number };
  plasticDepth: number;
  maximumCompressiveStress: number;
  normalizedAxialForce: number;
}

/** Nodal post-processing; internal curvature is averaged from adjacent element sides. */
export interface MasonryPierRefinedNodeState {
  heightFromBase: number;
  axialForce: number;
  deflection: number;
  curvature: number;
  status: "resolved" | "zero-axial" | "section-limit";
  moment: number | null;
  appliedFirstOrderMoment: number;
  axialStrain: number | null;
  compressionInterval: { from: number; to: number } | null;
  plasticDepth: number | null;
  maximumCompressiveStress: number | null;
}

export interface MasonryPierRefinedEquilibriumState {
  topAxialForce: number;
  /** Null when the design top force is zero, because no relative multiplier exists. */
  loadMultiplier: number | null;
  status: "stable" | "unstable";
  maximumDeflection: number;
  stations: MasonryPierRefinedStationState[];
  nodes: MasonryPierRefinedNodeState[];
}

export interface MasonryPierRefinedPathStep {
  id: string;
  control: "load" | "displacement";
  topAxialForce: number;
  loadMultiplier: number | null;
  status: StableLoadPointStatus | MasonryFrameSolveResult["status"];
  solverStatus: MasonryFrameSolveResult["status"] | null;
  maximumDeflection: number | null;
  /** A non-converged iterate is never exposed as an equilibrium state. */
  state: MasonryPierRefinedEquilibriumState | null;
}

/** Solver-neutral, serializable results; every force and length uses the declared N-mm units. */
export interface MasonryPierRefinedOutputs extends Record<string, unknown> {
  units: { force: "N"; length: "mm" };
  material: {
    sourceStrength: number;
    elasticModulus: number;
    gammaM: number;
    confidenceFactor: number;
    fd: number;
    unitWeight: number;
  };
  actions: {
    topAxialForce: number;
    topEccentricity: number;
    bottomResultantEccentricity: number;
    uniformPressure: number;
    selfWeightFactor: number;
    initialImperfection: number;
  };
  capacity: {
    minimumTopForce: number | null;
    maximumTopForce: number | null;
    limitMultiplier: number | null;
    phiTop: number | null;
    phiBase: number | null;
    utilization: number | null;
    upperLimitKind: "global-tangent-loss" | "axial-section-limit" | null;
    lowerLimitKind: "global-tangent-loss" | "section-limit" | null;
  };
  designState: MasonryPierRefinedEquilibriumState | null;
  upperStableBoundaryState: MasonryPierRefinedEquilibriumState | null;
  lowerStableBoundaryState: MasonryPierRefinedEquilibriumState | null;
  upperPath: MasonryPierRefinedPathStep[];
  lowerPath: MasonryPierRefinedPathStep[];
  numerical: {
    elementCount: number;
    forceTolerance: number;
    maxEvaluations: number;
    upperBoundaryStatus: "found" | "indeterminate" | "domain-edge" | null;
    lowerBoundaryStatus: "found" | "indeterminate" | "domain-edge" | null;
  };
}

function finitePositive(value: number | null): value is number {
  return value !== null && Number.isFinite(value) && value > 0;
}

function compactState(
  state: MasonryFrameSolveResult | null,
  axialCapacity: number,
  applied: {
    topForceScale: number;
    designTopForce: number;
    topEccentricity: number;
    bottomResultantEccentricity: number;
    totalWeight: number;
    pressure: number;
    width: number;
    height: number;
  },
): MasonryPierRefinedEquilibriumState | null {
  if (
    state === null ||
    state.evaluation === null ||
    (state.status !== "stable" && state.status !== "unstable")
  ) {
    return null;
  }
  const topForce = state.loadMultiplier * applied.topForceScale;
  return {
    topAxialForce: topForce,
    loadMultiplier: applied.designTopForce > 0 ? topForce / applied.designTopForce : null,
    status: state.status,
    maximumDeflection: state.evaluation.maximumDeflection,
    stations: state.evaluation.stations.map((station) => ({
      heightFromBase: station.heightFromBase,
      axialForce: station.axialForce,
      deflection: station.deflection,
      curvature: station.curvature,
      moment: station.moment,
      appliedFirstOrderMoment:
        (topForce * applied.topEccentricity * station.heightFromBase) / applied.height +
        (topForce + applied.totalWeight) *
          applied.bottomResultantEccentricity *
          (1 - station.heightFromBase / applied.height) +
        (applied.pressure *
          applied.width *
          station.heightFromBase *
          (applied.height - station.heightFromBase)) /
          2,
      axialStrain: station.section.axialStrain,
      compressedDepth: station.section.compressedDepth,
      compressionInterval: station.section.compressionInterval,
      plasticDepth: station.section.plasticDepth,
      maximumCompressiveStress: station.section.maximumCompressiveStress,
      normalizedAxialForce: station.axialForce / axialCapacity,
    })),
    nodes: (state.nodes ?? []).map((node) => ({
      heightFromBase: node.heightFromBase,
      axialForce: node.axialForce,
      deflection: node.deflection,
      curvature: node.curvature,
      status: node.status,
      moment: node.section?.moment ?? null,
      appliedFirstOrderMoment:
        (topForce * applied.topEccentricity * node.heightFromBase) / applied.height +
        (topForce + applied.totalWeight) *
          applied.bottomResultantEccentricity *
          (1 - node.heightFromBase / applied.height) +
        (applied.pressure *
          applied.width *
          node.heightFromBase *
          (applied.height - node.heightFromBase)) /
          2,
      axialStrain: node.section?.axialStrain ?? null,
      compressionInterval: node.section?.compressionInterval ?? null,
      plasticDepth: node.section?.plasticDepth ?? null,
      maximumCompressiveStress: node.section?.maximumCompressiveStress ?? null,
    })),
  };
}

function compactPathStep(
  id: string,
  control: MasonryPierRefinedPathStep["control"],
  topAxialForce: number,
  status: MasonryPierRefinedPathStep["status"],
  state: MasonryFrameSolveResult | null,
  axialCapacity: number,
  applied: Parameters<typeof compactState>[2],
): MasonryPierRefinedPathStep {
  const equilibrium = compactState(state, axialCapacity, applied);
  return {
    id,
    control,
    topAxialForce,
    loadMultiplier: applied.designTopForce > 0 ? topAxialForce / applied.designTopForce : null,
    status,
    solverStatus: state?.status ?? null,
    maximumDeflection: equilibrium?.maximumDeflection ?? null,
    state: equilibrium,
  };
}

/** Research-based one-plane stability check; it makes no normative conformity claim. */
export class MasonryPierRefinedOutOfPlaneVerification {
  public verify(
    options: MasonryPierRefinedOptions,
  ): VerificationResult<Partial<MasonryPierRefinedOutputs>> {
    const model =
      options.model instanceof MasonryPierModel
        ? options.model
        : new MasonryPierModel(options.model);
    const { actions, design, geometry } = model;
    const metadata = withNormativeReferences(
      {
        modelId: model.id,
        schemaVersion: "2.2.0",
        method: "refined-out-of-plane-elastoplastic-beam-column",
        normativeConformityClaimed: false,
      },
      design.scope === "existing"
        ? [
            NTC2018_MASONRY_WALL_STABILITY_REFERENCES.designStrength,
            NTC2018_MASONRY_WALL_STABILITY_REFERENCES.existingMasonryScope,
          ]
        : [NTC2018_MASONRY_WALL_STABILITY_REFERENCES.designStrength],
    );
    const assumptions = [
      "Pinned vertical ends and no in-plane bending or shear interaction.",
      "No tensile stress, elastic-perfectly plastic compression and unlimited compressive ductility.",
      "The supplied initial imperfection is a sine-shaped, stress-free geometry.",
      "Wind and factored wall self-weight remain fixed while the top axial force increases.",
      "The signed base eccentricity applies to the total base axial resultant, including fixed factored self-weight.",
    ];
    const unavailable = (
      status: "not-analyzed" | "not-supported",
      reason: string,
    ): VerificationResult<Partial<MasonryPierRefinedOutputs>> =>
      new VerificationResult({
        applicationId: "masonry-piers",
        status,
        summary: reason,
        warnings: [reason],
        assumptions,
        metadata,
      });
    if (design.scope !== "new" && design.scope !== "existing") {
      return unavailable("not-analyzed", "The masonry scope must be new or existing.");
    }
    if (
      !actions.axialForceSpecified ||
      !actions.outOfPlaneActionSpecified ||
      !actions.inPlaneActionSpecified
    ) {
      return unavailable(
        "not-analyzed",
        "Axial, transverse and in-plane actions must be explicit, including zero actions.",
      );
    }
    if (actions.axialForceConvention === "absolute" || model.compressiveAxialForce() < 0) {
      return unavailable(
        "not-supported",
        "The refined model requires a signed non-negative compression force.",
      );
    }
    if (actions.outOfPlaneUniformPressure === null || actions.outOfPlaneMoment !== 0) {
      return unavailable(
        "not-supported",
        "The refined model requires signed uniform transverse pressure, including an explicit zero.",
      );
    }
    if (
      actions.inPlaneMoment !== 0 ||
      actions.inPlaneVerticalLoadEccentricity !== 0 ||
      (actions.inPlaneSectionMoments !== null &&
        Object.values(actions.inPlaneSectionMoments).some((value) => value !== 0))
    ) {
      return unavailable(
        "not-supported",
        "The refined result excludes nonzero in-plane bending actions.",
      );
    }
    if (
      model.idealization.rigidEndZoneBottom !== 0 ||
      model.idealization.rigidEndZoneTop !== 0 ||
      model.idealization.axialRigidity !== null ||
      model.idealization.flexuralRigidity !== null ||
      model.idealization.shearRigidity !== null ||
      design.transverseRestraint !== null ||
      design.transverseWallsQualified ||
      (design.lateralRestraintFactor !== null && design.lateralRestraintFactor !== 1)
    ) {
      return unavailable(
        "not-supported",
        "The pinned full-height refined model does not include rigid end zones, rigidity overrides or transverse restraints.",
      );
    }
    if (!Number.isFinite(options.initialImperfectionMm)) {
      return unavailable(
        "not-analyzed",
        "A finite signed initial imperfection, including zero, is required.",
      );
    }
    if (!Number.isFinite(options.bottomResultantEccentricityMm ?? 0)) {
      return unavailable(
        "not-analyzed",
        "A finite signed total-base eccentricity, including zero, is required.",
      );
    }
    const elasticModulus = model.resolvedElasticModulus();
    const sourceStrength = model.resolveMaterialProperty(design.scope === "new" ? "fk" : "fm");
    const selectionCount = [
      design.executionClass,
      design.elementCategory,
      design.mortarSpecification,
    ].filter((value) => value !== null).length;
    if (selectionCount > 0 && selectionCount < 3) {
      return unavailable(
        "not-analyzed",
        "Material class selection requires all three Table 4.5.II fields.",
      );
    }
    if (
      design.scope === "existing" &&
      design.confidenceFactor === null &&
      (typeof model.material !== "object" ||
        model.material === null ||
        !("confidenceFactor" in model.material))
    ) {
      return unavailable(
        "not-analyzed",
        "Existing masonry requires an explicit confidence factor.",
      );
    }
    const selection =
      design.executionClass !== null &&
      design.elementCategory !== null &&
      design.mortarSpecification !== null
        ? ntc2018MasonryGammaM(
            design.executionClass,
            design.elementCategory,
            design.mortarSpecification,
          )
        : null;
    const gammaM = model.resolvedGammaM() ?? selection;
    const confidenceFactor = model.resolvedConfidenceFactor();
    if (
      !finitePositive(elasticModulus) ||
      !finitePositive(sourceStrength) ||
      !finitePositive(gammaM) ||
      !finitePositive(confidenceFactor)
    ) {
      return unavailable(
        "not-analyzed",
        "Positive E, compressive strength, gammaM and FC are required.",
      );
    }
    if (
      (selection !== null && Math.abs(selection - gammaM) > 1e-10) ||
      ![2, 2.2, 2.5, 2.7, 3].includes(gammaM) ||
      (design.scope === "new" && confidenceFactor !== 1)
    ) {
      return unavailable(
        "not-supported",
        "Material design factors conflict with the declared masonry scope or classification.",
      );
    }
    const unitWeight = model.resolvedUnitWeight();
    if (
      !finitePositive(unitWeight) ||
      actions.selfWeightFactor === null ||
      !Number.isFinite(actions.selfWeightFactor) ||
      actions.selfWeightFactor < 0
    ) {
      return unavailable(
        "not-analyzed",
        "Unit weight and a non-negative combination factor for self-weight are required.",
      );
    }
    if (actions.selfWeightFactor === 0 && !options.benchmarkZeroSelfWeight) {
      return unavailable(
        "not-supported",
        "Zero wall self-weight is reserved for an explicitly declared benchmark.",
      );
    }
    const fd = sourceStrength / gammaM / confidenceFactor;
    const units = { force: "N", length: "mm" } as const;
    const material = new MasonryElasticNoTensionLaw({
      units,
      elasticModulus,
      compressiveStrength: fd,
    });
    const section = new MasonryElastoplasticRectangularSection({
      units,
      width: geometry.length,
      thickness: geometry.thickness,
      material,
    });
    const capacity = new MasonryOutOfPlaneCapacity({
      units,
      height: geometry.height,
      section,
      topAxialForce: model.compressiveAxialForce(),
      topEccentricity: actions.outOfPlaneVerticalLoadEccentricity,
      bottomResultantEccentricity: options.bottomResultantEccentricityMm ?? 0,
      uniformPressure: actions.outOfPlaneUniformPressure,
      designUnitWeight: unitWeight * actions.selfWeightFactor,
      initialImperfection: options.initialImperfectionMm,
      ...(options.elementCount === undefined ? {} : { elementCount: options.elementCount }),
    });
    const solved = capacity.solve({
      ...(options.forceTolerance === undefined ? {} : { forceTolerance: options.forceTolerance }),
      ...(options.maxEvaluations === undefined ? {} : { maxEvaluations: options.maxEvaluations }),
    });
    const upperState =
      solved.upperContinuation?.status === "found"
        ? solved.upperContinuation.stable
        : (solved.upperBoundary?.stablePoint.state ?? null);
    const lowerState =
      solved.lowerContinuation?.status === "found"
        ? solved.lowerContinuation.stable
        : (solved.lowerBoundary?.stablePoint.state ?? null);
    const applied = {
      topForceScale: Math.max(1, model.compressiveAxialForce()),
      designTopForce: model.compressiveAxialForce(),
      topEccentricity: actions.outOfPlaneVerticalLoadEccentricity,
      bottomResultantEccentricity: options.bottomResultantEccentricityMm ?? 0,
      totalWeight:
        unitWeight *
        actions.selfWeightFactor *
        geometry.length *
        geometry.thickness *
        geometry.height,
      pressure: actions.outOfPlaneUniformPressure,
      width: geometry.length,
      height: geometry.height,
    };
    const outputs: MasonryPierRefinedOutputs = {
      units,
      material: { sourceStrength, elasticModulus, gammaM, confidenceFactor, fd, unitWeight },
      actions: {
        topAxialForce: model.compressiveAxialForce(),
        topEccentricity: actions.outOfPlaneVerticalLoadEccentricity,
        bottomResultantEccentricity: options.bottomResultantEccentricityMm ?? 0,
        uniformPressure: actions.outOfPlaneUniformPressure,
        selfWeightFactor: actions.selfWeightFactor,
        initialImperfection: options.initialImperfectionMm,
      },
      capacity: {
        minimumTopForce: solved.minimumTopForce,
        maximumTopForce: solved.maximumTopForce,
        limitMultiplier: solved.limitMultiplier,
        phiTop: solved.phiTop,
        phiBase: solved.phiBase,
        utilization: solved.utilization,
        upperLimitKind: solved.upperLimitKind,
        lowerLimitKind: solved.lowerLimitKind,
      },
      designState: compactState(solved.design, section.axialCapacity, applied),
      upperStableBoundaryState: compactState(upperState, section.axialCapacity, applied),
      lowerStableBoundaryState: compactState(lowerState, section.axialCapacity, applied),
      upperPath: [
        ...(solved.upperBoundary?.evaluations.map((point, index) =>
          compactPathStep(
            `upper-load-${index}`,
            "load",
            point.load,
            point.status,
            point.state,
            section.axialCapacity,
            applied,
          ),
        ) ?? []),
        ...(solved.upperContinuation?.path.map((point, index) =>
          compactPathStep(
            `upper-displacement-${index}`,
            "displacement",
            point.loadMultiplier * applied.topForceScale,
            point.status,
            point,
            section.axialCapacity,
            applied,
          ),
        ) ?? []),
      ],
      lowerPath: [
        ...(solved.lowerBoundary?.evaluations.map((point, index) =>
          compactPathStep(
            `lower-load-${index}`,
            "load",
            point.load,
            point.status,
            point.state,
            section.axialCapacity,
            applied,
          ),
        ) ?? []),
        ...(solved.lowerContinuation?.path.map((point, index) =>
          compactPathStep(
            `lower-displacement-${index}`,
            "displacement",
            point.loadMultiplier * applied.topForceScale,
            point.status,
            point,
            section.axialCapacity,
            applied,
          ),
        ) ?? []),
      ],
      numerical: {
        elementCount: options.elementCount ?? 16,
        forceTolerance: options.forceTolerance ?? 100,
        maxEvaluations: options.maxEvaluations ?? 120,
        upperBoundaryStatus:
          solved.upperContinuation?.status ?? solved.upperBoundary?.status ?? null,
        lowerBoundaryStatus:
          solved.lowerContinuation?.status ?? solved.lowerBoundary?.status ?? null,
      },
    };
    if (solved.status !== "verified") {
      const physical =
        solved.status === "section-limit-at-design" || solved.status === "unstable-at-design";
      return new VerificationResult({
        applicationId: "masonry-piers",
        status: physical ? RESULT_STATUS.NOT_VERIFIED : RESULT_STATUS.NOT_ANALYZED,
        summary: `Refined out-of-plane analysis: ${solved.status}.`,
        outputs,
        warnings: physical ? [] : ["A numerical boundary could not be certified."],
        assumptions,
        metadata,
      });
    }
    const topForce = model.compressiveAxialForce();
    const lower = solved.minimumTopForce!;
    const upper = solved.maximumTopForce!;
    return new VerificationResult({
      applicationId: "masonry-piers",
      status: RESULT_STATUS.OK,
      summary: "Refined out-of-plane equilibrium is stable at the design combination.",
      demand: topForce,
      capacity: upper,
      utilizationRatio: solved.utilization,
      checks: [
        {
          id: "minimum-stable-top-force",
          demand: lower,
          capacity: topForce,
          utilizationRatio: topForce > 0 ? lower / topForce : 0,
          ok: topForce >= lower,
        },
        {
          id: "maximum-stable-top-force",
          demand: topForce,
          capacity: upper,
          utilizationRatio: solved.utilization,
          ok: topForce <= upper,
        },
      ],
      outputs,
      assumptions,
      metadata,
    });
  }
}
