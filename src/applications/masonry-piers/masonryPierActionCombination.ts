/**
 * NTC 2018 § 2.5.3 fundamental ULS combination, using the unfavorable A1
 * partial factors from Table 2.6.I as defaults. The caller selects the
 * applicable combination and supplies characteristic actions in consistent
 * force and pressure units. No automatic action favorability is inferred.
 */
export const MASONRY_PIER_DEFAULT_LOAD_FACTORS = Object.freeze({
  gammaG1: 1.3,
  gammaG2: 1.5,
  gammaQ: 1.5,
  gammaTransverse: 1.5,
});

export interface MasonryPierCharacteristicActions {
  g1: number;
  g2: number;
  qk: number;
  transverseCharacteristicPressure: number;
}

export interface MasonryPierLoadFactors {
  gammaG1: number;
  gammaG2: number;
  gammaQ: number;
  gammaTransverse: number;
}

export interface MasonryPierCombinedActions {
  axialForce: number;
  transversePressure: number;
}

export function combineMasonryPierActions(
  actions: MasonryPierCharacteristicActions,
  factors: MasonryPierLoadFactors = MASONRY_PIER_DEFAULT_LOAD_FACTORS,
): MasonryPierCombinedActions {
  const values = [
    actions.g1,
    actions.g2,
    actions.qk,
    actions.transverseCharacteristicPressure,
    factors.gammaG1,
    factors.gammaG2,
    factors.gammaQ,
    factors.gammaTransverse,
  ];
  if (values.some((value) => !Number.isFinite(value))) {
    throw new Error("Characteristic actions and partial factors must be finite.");
  }
  if (
    actions.g1 < 0 ||
    actions.g2 < 0 ||
    actions.qk < 0 ||
    factors.gammaG1 <= 0 ||
    factors.gammaG2 <= 0 ||
    factors.gammaQ < 0 ||
    factors.gammaTransverse < 0
  ) {
    throw new Error("Vertical actions must be non-negative and partial factors must be valid.");
  }
  return {
    axialForce:
      factors.gammaG1 * actions.g1 + factors.gammaG2 * actions.g2 + factors.gammaQ * actions.qk,
    transversePressure:
      factors.gammaTransverse === 0
        ? 0
        : factors.gammaTransverse * actions.transverseCharacteristicPressure,
  };
}

/** A reversible UI seed when switching from assigned ULS actions to components. */
export function seedMasonryPierCharacteristicActions(
  design: MasonryPierCombinedActions,
  factors: MasonryPierLoadFactors = MASONRY_PIER_DEFAULT_LOAD_FACTORS,
): MasonryPierCharacteristicActions {
  if (
    !Number.isFinite(design.axialForce) ||
    !Number.isFinite(design.transversePressure) ||
    factors.gammaG1 <= 0 ||
    factors.gammaTransverse <= 0
  ) {
    throw new Error("Finite design actions and positive seed factors are required.");
  }
  return {
    g1: design.axialForce / factors.gammaG1,
    g2: 0,
    qk: 0,
    transverseCharacteristicPressure: design.transversePressure / factors.gammaTransverse,
  };
}
