# How to trace a calculation

Use this guide to answer questions about what a specific version computes. For a released result,
identify the package version with `npm ls structural-checks-ts` in the consuming project. Inspect
the corresponding `vX.Y.Z` tag. For a checkout, record `git rev-parse HEAD` and any local changes.
Follow links within that revision. The [changelog](../CHANGELOG.md) and [decisions](decisions)
explain changes in behavior.

## Start with the question

- **Which rule was used?** Locate the [public entry point](public-api-policy.md), then the branch
  selected by the input. Trace the model's unit conversion, signs, defaults and rejected inputs
  before reading the calculation. Source links below are for inspection. Use package imports in
  code.
- **Why this result?** Match the exact check ID, section or station and combination. Read `status`,
  `checks`, `outputs`, `assumptions`, `warnings` and `metadata` where present. Report the published
  verdict for that method. Preserve missing data, unsupported cases and numerical uncertainty.
- **Where does the criterion come from?** Match `metadata.normativeReferences` to the actual branch.
  Cite the relevant unit and asset IDs verbatim. Distinguish standard provisions, research models,
  library choices and caller inputs. Follow [reference policy](normative-traceability.md) for
  missing material. A reference on the whole result may cover several checks.
- **How was it checked?** Read test assertions and compare the fixture to the user's inputs. Type
  checks establish a contract. For numerical claims identify an actual numerical assertion,
  independent calculation or benchmark, with its scope and tolerance. Report gaps explicitly.

## Method index

The following starting points cover common questions. For other workflows browse the
[application directories](../src/applications) and check [package exports](../package.json). Follow
imports into [norms](../src/norms) and [domain](../src/domain) for delegated rules and mechanics.

| Question or public symbol                                | Implementation and method                                                                                                                                                                                                                                                         | Tests or evidence                                                                                                                                                                                  |
| -------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Hinged wall, `MasonryPierVerticalVerification`           | [Actions](../src/applications/masonry-piers/masonryPierActionCombination.ts), [verification](../src/applications/masonry-piers/checks/MasonryPierVerticalVerification.ts), [table interpolation](../src/norms/ntc2018/masonry/ntc2018MasonryWallReduction.ts)                     | [Numerical cases](../tests/masonry-wall-ntc2018-stability.test.ts), [hand calculations](../evidence/ntc2018-masonry-wall-stability-validation.md)                                                  |
| Refined wall, `MasonryPierRefinedOutOfPlaneVerification` | [Pinned beam-column model and exclusions](masonry-refined-out-of-plane.md), [verification](../src/applications/masonry-piers/checks/MasonryPierRefinedOutOfPlaneVerification.ts)                                                                                                  | [Result states](../tests/masonry-pier-refined-verification.test.ts), [capacity evidence](../evidence/refined-masonry-wall-capacity-validation.md)                                                  |
| Arch design verdict, `analyzeMasonryArchVerification`    | [Route and failure criteria](masonry-arch-analysis.md#standard-verification), [implementation](../src/applications/masonry-arches/analyzeMasonryArchVerification.ts)                                                                                                              | [Verification tests](../tests/masonry-arch-verification-facade.test.ts), [benchmarks](../benchmarks/masonry-arches)                                                                                |
| RC beam shear and deflection                             | [ReinforcedConcreteShearVerification](../src/applications/reinforced-concrete-sections/checks/ReinforcedConcreteShearVerification.ts), [ReinforcedConcreteBeamVerification](../src/applications/reinforced-concrete-sections/checks/ReinforcedConcreteBeamVerification.ts)        | [Reference inventory](../migration/normative-references.json) and historical comparisons only in [shear](../tests/concrete-shear.test.ts) and [beam member](../tests/concrete-beam-member.test.ts) |
| RC plates and slab loads                                 | [Plate workflows](../src/applications/reinforced-concrete-plates/README.md), [NTC2018SlabLoadAnalysis](../src/norms/ntc2018/loads/NTC2018SlabLoadAnalysis.ts)                                                                                                                     | [Slab load contract](../tests/ntc2018-slab-load-analysis-compile-time.test.ts), [historical plate comparison](../tests/concrete-plate.test.ts)                                                     |
| Global FEM demands and RC building coverage              | [Extraction](../src/applications/global-fem-postprocessing/GlobalFemDemandExtractor.ts), [RcBuildingVerificationApplication](../src/applications/rc-building-verification/RcBuildingVerificationApplication.ts), [scope](rc-building-verification.md)                             | [Demand tests](../tests/global-fem-postprocessing.test.ts), [building fixture](../tests/rc-building-closure.test.ts)                                                                               |
| Steel and timber members                                 | [SteelMemberVerification](../src/applications/steel-frames/checks/SteelMemberVerification.ts), [TimberBeamVerification](../src/applications/timber-beams/checks/TimberBeamVerification.ts), [XlamBeamVerification](../src/applications/xlam-beams/checks/XlamBeamVerification.ts) | [Steel contract](../tests/steel-member-verification-compile-time.test.ts), [timber contract](../tests/timber-beam-verification-compile-time.test.ts)                                               |
| Retaining walls                                          | [GeotechnicalRetainingWallApplication](../src/applications/geotechnical-retaining-walls/GeotechnicalRetainingWallApplication.ts), [embedded walls](../src/applications/geotechnical-embedded-retaining-walls/GeotechnicalEmbeddedRetainingWallApplication.ts)                     | [Wall contract](../tests/geotechnical-retaining-wall-application-compile-time.test.ts), [embedded wall contract](../tests/geotechnical-embedded-retaining-wall-application-compile-time.test.ts)   |

Historical comparisons are provenance. Use the current TypeScript implementation and
[canonical tests](../scripts/run-tests.ts) for current behavior. A useful local search is

```sh
git grep -n -F 'conventional-slenderness-lambda-at-most-20' -- src tests evidence
git grep -n -F 'ntc2018MasonryWallPhi' -- src tests
```

## Worked example — What does a ratio of 0.5 mean?

Run the [hinged-wall example](masonry-wall-stability-ntc2018.md) and inspect these fields after
`verify`. This trace uses the inputs in that example with version `0.3.4`.

```ts
console.log(result.outputs.stability);
console.log(
  result.checks.find((check) => check.id === "conventional-slenderness-lambda-at-most-20"),
);
console.log(result.checks.find((check) => check.id === "masonry-wall-compression-top"));
```

1. The simplified hinged-wall branch reports `rho = 1`. With height 3000 mm and thickness 300 mm,
   `lambda = rho × height / thickness = 10`. The dimensionless applicability check compares 10 with
   20, giving `utilizationRatio = 0.5`. Other applicability conditions still apply.
2. The top compression check uses `phi = 0.6475`, `phiL = 0.9844`, `fd = 2.5 N/mm²` and a gross area
   of 300000 mm². Their product gives 478049.25 N of capacity. The demand of 200000 N gives
   `utilizationRatio = 0.418367` as reported. The base and maximum-moment section have their own
   local demands and resistances. The model returns `ok` for this example.
3. See [Decision 0019](decisions/0019-ntc2018-masonry-wall-stability-verification.md) and the
   [reference list](../evidence/ntc2018-masonry-wall-stability-references.json) for the distinction
   between slenderness (`urn:structural-codes:it:unit:ntc2018:4.5.4`), the simplified method
   (`urn:structural-codes:it:unit:ntc2018:4.5.6.2`) and longitudinal reduction
   (`urn:structural-codes:it:unit:circ2019:c4.5.6.2`). The hand calculation linked above uses
   different eccentricities and self-weight factor. Compare like inputs before comparing outputs.

## Worked example — Does a failed arch run mean physical failure?

In the [standard verification](masonry-arch-analysis.md#standard-verification), read
`outputs.engineeringAssessment.status`. The
[fixed-load numerical failure test](../tests/masonry-arch-verification-facade.test.ts) selects the
static route with `maxSimplexIterations: 1` and scalable load case `Q1`. The solver exhausts its
iteration budget during the fixed-load check. The result is `status: "failed"`, the assessment is
`INDETERMINATE`, `failedCriteria` is empty, and `failureMode` and `lambdaVerificationLimit` are both
`null`. Report that the solver could not establish the fixed state. There is no demonstrated
physical failure or capacity value for this run.

Compare the same test file's crushing case, which explicitly reports `FAIL` with
`failureMode: "masonry-crushing"`. Reproduce the two cases after `npm run build` with

```sh
node --experimental-strip-types --test --test-name-pattern="fixed loads numerical failure|stop-at-onset crushing" tests/masonry-arch-verification-facade.test.ts
```

See [Decision 0013](decisions/0013-standard-verification-arc-length.md) for the verification routes
and the [benchmark report](../benchmarks/masonry-arches/results/validation-report.md) for model
limits and discrepancies. No example, passing test or resolved identifier establishes professional
or regulatory conformity.
