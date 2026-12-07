# Decision 0019: NTC 2018 hinged-wall stability verification

Status: accepted

## Context

The migrated `MasonryPierVerticalVerification` interpolated NTC 2018 Table 4.5.III and multiplied
the transverse and longitudinal reduction factors. Its public contract also allowed table
extrapolation, inferred transverse restraint from spacing alone, allowed an accidental eccentricity
below `h/200`, replaced checked sections with two self-weight stages, and substituted zero when unit
weight was unavailable. These behaviors could publish a resistance verdict without the information
required by NTC 2018 § 4.5.6.2 and Circolare 2019 § C4.5.6.2.

## Decision

1. The simplified normative check accepts one factored action combination per model. The action
   resultant at the wall top may be given directly or assembled from signed vertical load components
   and their transverse and longitudinal offsets. The source of design compressive strength is
   explicit: `fk` for new masonry and `fm` with an explicit confidence factor for existing masonry.
   A Table 4.5.II partial factor is selected from declared execution class, unit category and mortar
   specification, or a tabulated value is supplied explicitly. A conflicting selection is rejected.
   The supplied material classification remains an engineering input; the software does not certify
   its provenance. Axial, transverse and in-plane actions must each be explicitly represented,
   including an explicit zero for an action absent from the combination.
2. The check evaluates the wall top, wall base, and the section of maximum moment from transverse
   horizontal actions. Normal force includes the appropriate fraction of wall self-weight at each
   section, multiplied by an explicit action factor for the combination. Uniform transverse pressure
   uses the simply supported vertical-strip moment `|p| l h²/8` at mid-height. A supplied transverse
   maximum moment requires its section height.
3. Transverse eccentricities follow NTC 2018 formulas [4.5.7]–[4.5.10], with `ea >= h/200`,
   `e1 = |es| + ea` at the top, at least `ea` at the bottom under Circolare 2019 § C4.5.6.2, and
   `e2 = max(ea, e1/2 + |Mv|/N)` at the maximum-moment section. The stated `0.33t` limits are
   checked without replacing them by `t/3`.
4. The lateral restraint factor is below one only when the two transverse walls, their effective
   connections, dimensions, and opening setbacks are documented. Spacing alone yields `rho = 1`. A
   conflicting manually supplied factor makes the check unsupported.
5. Table 4.5.III is linearly interpolated only where all required cells exist. Empty cells and
   out-of-range values are unavailable. For each section, the Circolare longitudinal reduction is
   evaluated at `lambda = 0` using that section's longitudinal eccentricity. Signed in-plane section
   moments are supported. A single supplied in-plane moment is treated as an absolute envelope at
   all checked sections, without cancellation.
6. Missing material, weight, section location, or scope yields `not-analyzed`; violation of the
   simplified method's applicability or table domain yields `not-supported`; a computed resistance
   below demand yields `not-verified`. The serialized verification result retains `status`,
   `outputs`, `checks`, `warnings`, `assumptions`, `metadata`, `demand`, `capacity`, and
   `utilizationRatio`. Its metadata schema is `2.0.0` and includes canonical references and
   `normativeConformityClaimed: false`.

## Scope and limitations

This verifies axial compression and out-of-plane stability under the hinged-wall method, with the
longitudinal compression reduction. It does not claim to verify in-plane shear, local concentrated
loads, seismic local mechanisms, or the full set of masonry ultimate limit states. For an existing
building, the non-seismic use of NTC 2018 § 4.5.6 requires compatibility with the actual
construction, as stated by Circolare 2019 § C8.7.1.1. The user must classify the wall and each
factored action combination accordingly.

The separate research model of De Falco and Lucchesi may subsequently admit a distributed transverse
load. In that case the first-order load moment and the eccentric axial-force moment enter the same
out-of-plane equilibrium equation; deflection changes the axial-force moment. This extension
requires a nonlinear boundary-value solution and validation. In-plane action remains outside the
planned refined model.

## Validation and compatibility

The normative table, interpolation boundaries, self-weight section forces, uniform-pressure moment,
longitudinal factor, lateral-restraint eligibility, unavailable statuses, unit conversion, and
strength failure are covered by independent numerical tests in
`tests/masonry-wall-ntc2018-stability.test.ts`. Canonical corpus identifiers are recorded in
`evidence/ntc2018-masonry-wall-stability-references.json` and checked against the selected current
schema-compatible corpus. The recorded revision is validation evidence, not a required checkout.

This is a deliberate pre-production breaking change from the historical migrated verifier. The
historical migration record remains provenance evidence; live parity with the previous repository
does not govern this engineering correction.
