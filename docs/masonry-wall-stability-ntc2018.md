# NTC 2018 hinged-wall compression and stability

`MasonryPierVerticalVerification` evaluates one already factored action combination under the
simplified hinged-wall method of NTC 2018 § 4.5.6.2. It reports the resistance at the wall top, wall
base, and the section of maximum moment from transverse actions. The Circolare 2019 longitudinal
reduction is included at every section.

```ts
import {
  MasonryPierModel,
  MasonryPierVerticalVerification,
  combineMasonryPierActions,
} from "structural-checks-ts/applications/masonry-piers";

const units = { force: "N", length: "mm" } as const;
const wall = new MasonryPierModel({
  id: "wall-a",
  units,
  geometry: { height: 3000, length: 1000, thickness: 300 },
  material: { units, fm: 6, w: 0.000018 },
  actions: {
    combinationId: "uls-1",
    selfWeightFactor: 1.3,
    verticalLoads: [
      {
        id: "upper-wall",
        force: 150000,
        outOfPlaneEccentricity: 10,
        inPlaneEccentricity: 0,
      },
      {
        id: "floor",
        force: 50000,
        outOfPlaneEccentricity: -5,
        inPlaneEccentricity: 20,
      },
    ],
    outOfPlaneUniformPressure: 0.001,
    inPlaneSectionMoments: {
      top: 0,
      bottom: 0,
      outOfPlaneMomentSection: 0,
    },
  },
  design: { scope: "existing", gammaM: 2, confidenceFactor: 1.2 },
});

const result = new MasonryPierVerticalVerification().verify({ model: wall });
```

For a fundamental ULS combination, `combineMasonryPierActions` accepts characteristic `g1`, `g2`,
`qk`, and `transverseCharacteristicPressure` in consistent units. Its default unfavorable A1 factors
are 1.3, 1.5, 1.5, and 1.5 respectively (NTC 2018 § 2.5.3 and Table 2.6.I). Pass explicit factors
when the selected action combination requires different values. The returned `axialForce` and
`transversePressure` are design actions for the model. The API does not select the governing
combination or classify an action as favorable.

The model converts explicit input units to N and mm. Material stress is force per length squared;
unit weight is force per length cubed; uniform pressure is force per length squared. Positive
`axialForce` and vertical-load components mean compression unless an explicit axial-force convention
is assigned for a direct resultant. Vertical-load offsets and in-plane section moments are signed.
Uniform transverse pressure acts over the wall length and gives the simply supported vertical-strip
moment `|p| l h²/8` at mid-height. For another transverse load pattern, supply its maximum moment
and `outOfPlaneMomentHeight` measured from the base. Supplying a single `inPlaneMoment` instead of
section moments requests a conservative absolute envelope at every checked section. Axial,
transverse and in-plane actions must each be present in the input; use an explicit zero moment when
that action is absent from the combination. Section moments must cover the governing in-plane action
at each checked section. If its maximum may occur elsewhere, supply the global absolute moment
envelope instead. `selfWeightFactor` is the action factor assigned to this wall's own weight in the
same combination. The vertical loads at the wall top must exclude this wall's own weight to avoid
double counting.

The transverse eccentricity is `e1 = |es| + ea` at the top, at least `ea` at the bottom, and
`e2 = max(ea, e1/2 + |Mv|/N)` at the section of maximum transverse moment. The bottom check uses
`ea` under Circolare 2019 § C4.5.6.2. The resistance is evaluated with the axial force local to each
section.

The material strength input is `fk` for `scope: "new"` and `fm` for `scope: "existing"`; existing
masonry also requires an explicit confidence factor. The selected strength, partial factor, and
confidence factor must reflect the engineering assessment and the applicable construction. For Table
4.5.II selection, assign `executionClass`, `elementCategory`, and `mortarSpecification`; the
verifier then derives `gammaM` and rejects a conflicting override. A wall unit weight is required
because the check includes wall self-weight. Reduction of `rho` below one requires either documented
transverse-wall eligibility through `design.transverseRestraint` or an explicit
`design.transverseWallsQualified: true` attestation by the caller that both transverse walls meet
the requirements of Table 4.5.IV. Spacing alone does not establish the restraint. The two forms of
evidence are mutually exclusive. The simplified attestation does not document individual wall
dimensions or openings and must be supported by the engineering assessment outside this model. The
refined pinned full-height verifier does not represent transverse restraint and reports it as
`not-supported` for either form of evidence.

The result uses `not-analyzed` for missing required data, `not-supported` when the simplified method
or tabulated domain cannot be used, `not-verified` when an evaluated resistance is below demand, and
`ok` when all checked sections pass. `outputs.sections` contains the section forces, eccentricities,
factors and axial resistances. `metadata.normativeReferences` records the canonical sources.
`normativeConformityClaimed` is false.

The sections also expose `eccentricityRatio = 6e/t` and `reducedStrength = Φ fd`;
`eccentricities.ev` is the transverse eccentricity at the maximum-moment section.
`topToMinimumResistance` is an informative strict comparison of the top axial force with the
smallest section resistance. The actual verification status continues to use each section's local
axial force and resistance.

This calculation addresses compression and out-of-plane stability with the conventional longitudinal
reduction. In-plane shear, local concentrated loads, seismic local mechanisms, and other ultimate
limit states require separate checks. For existing buildings, Circolare 2019 § C8.7.1.1 makes the
non-seismic use of NTC 2018 § 4.5.6 conditional on compatibility with the actual masonry
construction.
