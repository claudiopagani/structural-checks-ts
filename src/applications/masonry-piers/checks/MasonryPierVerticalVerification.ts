import { VerificationResult } from "../../../core/results/VerificationResult.js";
import { governingCheck, round, utilizationCheck } from "../../../core/results/checkUtils.js";
import { RESULT_STATUS } from "../../../core/results/resultStatus.js";
import type { VerificationCheck } from "../../../core/results/VerificationResult.js";
import { withNormativeReferences } from "../../../norms/normativeReference.js";
import {
  ntc2018MasonryGammaM,
  ntc2018MasonryWallPhi,
} from "../../../norms/ntc2018/masonry/ntc2018MasonryWallReduction.js";
import { NTC2018_MASONRY_WALL_STABILITY_REFERENCES } from "../../../norms/ntc2018/normativeReferences.js";
import { MasonryPierModel } from "../models/MasonryPierModel.js";

interface MasonryPierVerticalVerificationOptions {
  code?: string;
  metadata?: Record<string, unknown>;
}

interface MasonryPierVerticalVerificationInput {
  model?: MasonryPierModel | ConstructorParameters<typeof MasonryPierModel>[0] | null;
}

interface Section {
  id: "top" | "bottom" | "maximum-out-of-plane-moment";
  heightFromBase: number;
  axialForce: number;
  eccentricityOutOfPlane: number;
  eccentricityInPlane: number;
  eccentricityRatio: number;
  phi: number | null;
  phiL: number | null;
  reducedStrength: number | null;
  axialResistance: number | null;
}

function resolveModel(
  input: MasonryPierModel | ConstructorParameters<typeof MasonryPierModel>[0],
): MasonryPierModel {
  return input instanceof MasonryPierModel ? input : new MasonryPierModel(input);
}

function isPositiveFinite(value: number | null): value is number {
  return value !== null && Number.isFinite(value) && value > 0;
}

function applicabilityCheck(id: string, demand: number, capacity: number): VerificationCheck {
  return {
    id,
    description: id,
    demand: round(demand),
    capacity: round(capacity),
    utilizationRatio: round(demand / capacity),
    ok: demand <= capacity,
  };
}

/**
 * NTC 2018 § 4.5.6.2 compression and out-of-plane stability check for a hinged wall.
 * One model represents one already factored action combination. In-plane bending is
 * included through the conventional longitudinal reduction of Circolare 2019 § C4.5.6.2.
 */
export class MasonryPierVerticalVerification {
  public code: string;
  public metadata: Record<string, unknown>;

  public constructor({
    code = "NTC2018",
    metadata = {},
  }: MasonryPierVerticalVerificationOptions = {}) {
    this.code = code;
    this.metadata = { ...metadata };
  }

  public verify({ model }: MasonryPierVerticalVerificationInput = {}): VerificationResult {
    const resolved = resolveModel(model ?? {});
    const metadata = withNormativeReferences(
      {
        ...this.metadata,
        code: this.code,
        modelId: resolved.id,
        schemaVersion: "2.0.0",
        normativeConformityClaimed: false,
        reductionTableScheme: resolved.design.reductionTableScheme,
      },
      Object.values(NTC2018_MASONRY_WALL_STABILITY_REFERENCES),
    );
    const assumptions = [
      "One model is one design action combination; supplied forces and moments are already factored.",
      "The wall is hinged at its floor levels for the simplified NTC 2018 method.",
      "The bottom-section transverse eccentricity is the minimum construction eccentricity under Circolare 2019 § C4.5.6.2.",
    ];
    const warnings: string[] = [];
    const unavailable = (
      status: typeof RESULT_STATUS.NOT_ANALYZED | typeof RESULT_STATUS.NOT_SUPPORTED,
      reason: string,
      checks: VerificationCheck[] = [],
      outputs: Record<string, unknown> = {},
    ): VerificationResult =>
      new VerificationResult({
        applicationId: "masonry-piers",
        status,
        summary: reason,
        checks,
        outputs,
        warnings: [...warnings, reason],
        assumptions,
        metadata,
      });

    const { geometry, actions, design } = resolved;
    if (design.scope !== "new" && design.scope !== "existing") {
      return unavailable("not-analyzed", "design.scope must identify new or existing masonry.");
    }
    if (
      !actions.axialForceSpecified ||
      !actions.outOfPlaneActionSpecified ||
      !actions.inPlaneActionSpecified
    ) {
      return unavailable(
        "not-analyzed",
        "Axial, out-of-plane and in-plane design actions must each be supplied explicitly, including zero actions.",
      );
    }
    if (actions.axialForceConvention === "absolute") {
      return unavailable(
        "not-supported",
        "An absolute axial-force convention cannot establish compression for a design verification.",
      );
    }
    const axialTop = resolved.compressiveAxialForce();
    if (!isPositiveFinite(axialTop)) {
      return unavailable(
        "not-supported",
        "The simplified compression check requires positive compressive axial force at the wall top.",
      );
    }
    const gammaSelectionCount = [
      design.executionClass,
      design.elementCategory,
      design.mortarSpecification,
    ].filter((value) => value !== null).length;
    if (gammaSelectionCount > 0 && gammaSelectionCount < 3) {
      return unavailable(
        "not-analyzed",
        "Table 4.5.II selection requires execution class, unit category and mortar specification together.",
      );
    }
    const gammaFromTable =
      design.executionClass !== null &&
      design.elementCategory !== null &&
      design.mortarSpecification !== null
        ? ntc2018MasonryGammaM(
            design.executionClass,
            design.elementCategory,
            design.mortarSpecification,
          )
        : null;
    const assignedGamma = resolved.resolvedGammaM();
    const gammaM = assignedGamma ?? gammaFromTable;
    const confidenceFactor = resolved.resolvedConfidenceFactor();
    if (!isPositiveFinite(gammaM) || !isPositiveFinite(confidenceFactor)) {
      return unavailable(
        "not-analyzed",
        "A positive partial factor and confidence factor are required.",
      );
    }
    if (
      ![2, 2.2, 2.5, 2.7, 3].includes(gammaM) ||
      (gammaFromTable !== null && Math.abs(gammaM - gammaFromTable) > 1e-10)
    ) {
      return unavailable(
        "not-supported",
        "The partial material factor is inconsistent with NTC 2018 Table 4.5.II.",
      );
    }
    if (design.scope === "new" && confidenceFactor !== 1) {
      return unavailable(
        "not-supported",
        "New masonry uses characteristic strength without an existing-building confidence factor.",
      );
    }
    if (
      design.scope === "existing" &&
      design.confidenceFactor == null &&
      (typeof resolved.material !== "object" ||
        resolved.material === null ||
        !("confidenceFactor" in resolved.material))
    ) {
      return unavailable(
        "not-analyzed",
        "Existing masonry requires an explicit confidence factor.",
      );
    }
    const strengthName = design.scope === "new" ? "fk" : "fm";
    const sourceStrength = resolved.resolveMaterialProperty(strengthName);
    if (!isPositiveFinite(sourceStrength)) {
      return unavailable(
        "not-analyzed",
        `A positive ${strengthName} is required for ${design.scope} masonry.`,
      );
    }
    const unitWeight = resolved.resolvedUnitWeight();
    if (!isPositiveFinite(unitWeight)) {
      return unavailable(
        "not-analyzed",
        "Wall unit weight is required to include self-weight in each section.",
      );
    }
    if (!isPositiveFinite(actions.selfWeightFactor)) {
      return unavailable(
        "not-analyzed",
        "A positive wall self-weight factor for this design combination is required.",
      );
    }
    const rho = resolved.resolvedLateralRestraintFactor();
    if (
      design.lateralRestraintFactor != null &&
      (!Number.isFinite(design.lateralRestraintFactor) ||
        Math.abs(design.lateralRestraintFactor - rho) > 1e-10)
    ) {
      return unavailable(
        "not-supported",
        "The supplied lateral restraint factor is inconsistent with documented transverse-wall eligibility.",
      );
    }
    if (
      geometry.transverseWallSpacing !== null &&
      design.transverseRestraint === null &&
      !design.transverseWallsQualified
    ) {
      warnings.push(
        "Transverse-wall spacing alone does not establish effective lateral restraint; rho = 1 was used.",
      );
    }
    const lambda = (rho * geometry.height) / geometry.thickness;
    const ea = resolved.resolvedConstructionEccentricity();
    const e1 = Math.abs(actions.outOfPlaneVerticalLoadEccentricity) + ea;
    const selfWeight =
      actions.selfWeightFactor * unitWeight * geometry.height * resolved.grossArea();
    const momentHeight =
      actions.outOfPlaneUniformPressure !== null
        ? geometry.height / 2
        : (actions.outOfPlaneMomentHeight ??
          (actions.outOfPlaneMoment === 0 ? geometry.height / 2 : null));
    if (momentHeight === null) {
      return unavailable(
        "not-analyzed",
        "A supplied maximum out-of-plane moment requires its section height from the wall base.",
      );
    }
    const lateralMoment =
      actions.outOfPlaneUniformPressure !== null
        ? (Math.abs(actions.outOfPlaneUniformPressure) * geometry.length * geometry.height ** 2) / 8
        : Math.abs(actions.outOfPlaneMoment);
    if (actions.outOfPlaneUniformPressure !== null) {
      assumptions.push(
        "Uniform out-of-plane pressure is reduced to its maximum simply supported vertical-strip moment at mid-height.",
      );
    }
    if (actions.inPlaneSectionMoments === null && actions.inPlaneMoment !== 0) {
      assumptions.push(
        "The single supplied in-plane moment is treated as an absolute envelope at every checked section; it is added to the vertical-load moment without cancellation.",
      );
    }
    const axialAtMoment =
      axialTop +
      actions.selfWeightFactor *
        unitWeight *
        resolved.grossArea() *
        (geometry.height - momentHeight);
    const ev = lateralMoment / axialAtMoment;
    const e2 = Math.max(ea, e1 / 2 + ev);
    const fd = sourceStrength / gammaM / confidenceFactor;
    const verticalInPlaneMoment = axialTop * actions.inPlaneVerticalLoadEccentricity;
    const sectionInPlaneEccentricity = (section: Section["id"], normalForce: number): number => {
      const sectionMoments = actions.inPlaneSectionMoments;
      if (sectionMoments !== null) {
        const externalMoment =
          section === "top"
            ? sectionMoments.top
            : section === "bottom"
              ? sectionMoments.bottom
              : sectionMoments.outOfPlaneMomentSection;
        return Math.abs(verticalInPlaneMoment + externalMoment) / normalForce;
      }
      return (Math.abs(verticalInPlaneMoment) + Math.abs(actions.inPlaneMoment)) / normalForce;
    };
    const makeSection = (
      id: Section["id"],
      heightFromBase: number,
      normalForce: number,
      transverseEccentricity: number,
    ): Section => {
      const longitudinalEccentricity = sectionInPlaneEccentricity(id, normalForce);
      const eccentricityRatio = (6 * transverseEccentricity) / geometry.thickness;
      const phi = ntc2018MasonryWallPhi(lambda, eccentricityRatio);
      const phiL = ntc2018MasonryWallPhi(0, (6 * longitudinalEccentricity) / geometry.length);
      return {
        id,
        heightFromBase,
        axialForce: normalForce,
        eccentricityOutOfPlane: transverseEccentricity,
        eccentricityInPlane: longitudinalEccentricity,
        eccentricityRatio,
        phi,
        phiL,
        reducedStrength: phi === null ? null : phi * fd,
        axialResistance:
          phi === null || phiL === null ? null : phi * phiL * fd * resolved.grossArea(),
      };
    };
    const sections = [
      makeSection("top", geometry.height, axialTop, e1),
      makeSection("bottom", 0, axialTop + selfWeight, ea),
      makeSection("maximum-out-of-plane-moment", momentHeight, axialAtMoment, e2),
    ];
    const checks: VerificationCheck[] = [
      applicabilityCheck("conventional-slenderness-lambda-at-most-20", lambda, 20),
      applicabilityCheck("transverse-eccentricity-e1-at-most-0.33t", e1, 0.33 * geometry.thickness),
      applicabilityCheck("transverse-eccentricity-e2-at-most-0.33t", e2, 0.33 * geometry.thickness),
    ];
    const outputs = {
      geometry: { ...geometry, grossArea: round(resolved.grossArea()) },
      material: {
        scope: design.scope,
        strengthName,
        sourceStrength: round(sourceStrength),
        gammaM: round(gammaM),
        confidenceFactor: round(confidenceFactor),
        fd: round(fd),
        unitWeight: round(unitWeight),
      },
      stability: { rho: round(rho), h0: round(rho * geometry.height), lambda: round(lambda) },
      eccentricities: {
        ea: round(ea),
        es: round(actions.outOfPlaneVerticalLoadEccentricity),
        e1: round(e1),
        eBottom: round(ea),
        e2: round(e2),
        ev: round(ev),
      },
      actions: {
        combinationId: actions.combinationId,
        compressionForce: round(axialTop),
        selfWeight: round(selfWeight),
        selfWeightFactor: round(actions.selfWeightFactor),
        outOfPlaneMoment: round(lateralMoment),
        outOfPlaneMomentHeight: round(momentHeight),
        inPlaneMoment: round(actions.inPlaneMoment),
      },
      sections: sections.map((section) => ({
        ...section,
        heightFromBase: round(section.heightFromBase),
        axialForce: round(section.axialForce),
        eccentricityOutOfPlane: round(section.eccentricityOutOfPlane),
        eccentricityInPlane: round(section.eccentricityInPlane),
        eccentricityRatio: round(section.eccentricityRatio),
        phi: round(section.phi),
        phiL: round(section.phiL),
        reducedStrength: round(section.reducedStrength),
        axialResistance: round(section.axialResistance),
      })),
      /** Informative top-demand/minimum-resistance comparison requested by the consumer. */
      topToMinimumResistance: {
        demand: round(axialTop),
        capacity: sections.every((section) => section.axialResistance !== null)
          ? round(Math.min(...sections.map((section) => section.axialResistance!)))
          : null,
        ok: sections.every((section) => section.axialResistance !== null)
          ? axialTop < Math.min(...sections.map((section) => section.axialResistance!))
          : null,
      },
    };
    if (
      checks.some((check) => check.ok !== true) ||
      sections.some((section) => section.axialResistance === null)
    ) {
      return unavailable(
        "not-supported",
        "The simplified NTC 2018 table method is outside its applicable eccentricity or interpolation domain.",
        checks,
        outputs,
      );
    }
    const compressionChecks = sections.map((section) =>
      utilizationCheck({
        id: `masonry-wall-compression-${section.id}`,
        description: `Axial compression and stability at the ${section.id} section`,
        demand: section.axialForce,
        capacity: section.axialResistance!,
        metadata: {
          heightFromBase: round(section.heightFromBase),
          phi: round(section.phi),
          phiL: round(section.phiL),
          fd: round(fd),
        },
      }),
    );
    checks.push(...compressionChecks);
    const governing = governingCheck(compressionChecks);
    return new VerificationResult({
      applicationId: "masonry-piers",
      status: compressionChecks.every((check) => check.ok)
        ? RESULT_STATUS.OK
        : RESULT_STATUS.NOT_VERIFIED,
      summary: "NTC 2018 hinged-wall axial compression and out-of-plane stability verification.",
      demand: governing?.demand ?? null,
      capacity: governing?.capacity ?? null,
      utilizationRatio: governing?.utilizationRatio ?? null,
      checks,
      outputs: { ...outputs, governingSection: governing?.id ?? null },
      warnings,
      assumptions,
      metadata,
    });
  }
}
