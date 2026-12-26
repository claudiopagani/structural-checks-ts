# Public API policy

The public API is the set of entry points declared in `package.json#exports`. Private source paths
are not supported consumer APIs.

## Choosing an entry point

The npm package is [structural-checks-ts](https://www.npmjs.com/package/structural-checks-ts). Use
ES module imports. In the table, `.` means `structural-checks-ts`. Replace the leading dot of a
subpath with the package name, for example `structural-checks-ts/norms/ntc2018`. The
[export map](../package.json) and declaration files for the installed version define the available
imports. The wildcard is one map key covering multiple application entry points.

| Export key                        | Use                                                                                                   |
| --------------------------------- | ----------------------------------------------------------------------------------------------------- |
| `.`                               | Shared units, results, materials, sections and re-exported tools and checks                           |
| `./applications`                  | [Default registry and selected workflows](../src/applications/index.ts)                               |
| `./applications/*`                | Individual [application modules](../src/applications), including `masonry-arches` and `masonry-piers` |
| `./domain/fem`                    | Solver-neutral FEM models, analysis and results                                                       |
| `./domain/geotechnics`            | Geotechnical models and calculations                                                                  |
| `./domain/math`                   | Linear solvers, array operations and radial polygon capacity                                          |
| `./domain/terrain`                | Terrain geometry and operations                                                                       |
| `./domain/strut-and-tie`          | Strut-and-tie models and tools                                                                        |
| `./catalogs/soil-types`           | Soil catalog                                                                                          |
| `./catalogs/wall-interface-types` | Wall interface catalog                                                                                |
| `./catalogs/steel-profiles`       | Steel profile catalog                                                                                 |
| `./norms/en1992`                  | EN 1992 helpers                                                                                       |
| `./norms/italian-historical`      | Historical Italian rules                                                                              |
| `./norms/ntc2018`                 | NTC 2018 rules, catalogs and references                                                               |

Use the [calculation guide](calculation-criteria.md) to trace a particular criterion. For example,
the [standard arch verification](masonry-arch-analysis.md#standard-verification) is available from
`structural-checks-ts/applications/masonry-arches`. The default registry includes a subset of
workflows. Check the relevant subpath for additional functions.

## Selected calculation boundaries

Italian NTC-linked names and serialized compatibility strings retain their original meaning under
[Decision 0002](decisions/0002-language-and-migrated-public-strings.md). New API material uses
English. The RC section application supports `uls-uniaxial-resistance`, `uls-uniaxial-domain`,
`uls-biaxial-domain`, `service-stress` and `moment-curvature`. The service-stress result includes a
structured Circolare 2019 reference for the inherited default modular ratio.

The public shear verifier preserves the source NTC 2018 capacities and parameter-resolution
behavior. Its circular empirical branch adds an `outside-corpus` structured reference to the
identified Cosenza-Maddaloni-Cuomo publication; no normative status is inferred for that research
formulation.

The public torsion verifier preserves the source NTC 2018 concrete-strut, transverse-reinforcement,
longitudinal-reinforcement, and combined shear-torsion checks. It retains the source result fields
and explicit missing-input behavior.

The public detailing verifiers preserve the source ordinary and dissipative beam/column rules,
anchorage inputs, and confinement calculations. The shared EN 1992 helper functions are exported for
source compatibility and remain explicitly `outside-corpus`.

The public column verifier aggregates second-order screening or nominal-stiffness generation,
biaxial section resistance, optional shear capacity design, and optional detailing. Effective
lengths and solver-neutral member actions remain explicit consumer inputs.

The public beam verifier aggregates solver-neutral sampled ULS and serviceability (`SLE`) actions,
uniaxial or biaxial section resistance, service stress and indirect crack control, optional shear
and torsion, optional detailing, and explicit station selection. The
[beam verifier](../src/applications/reinforced-concrete-sections/checks/ReinforcedConcreteBeamVerification.ts)
can run cracked-section deflection analysis when serviceability is enabled. Setting
`serviceability.deflection` to `false` skips it. The combined result includes the deflection checks
when the analysis reports combinations.

The public plate application preserves the source 1000 mm conventional-strip boundary. It supports
rotated Wood-Armer ULS bending and shear, SLS stress and indirect crack control, and simplified
flat-slab slenderness. Membrane actions, direct deflection, global cracked analysis, and a plate
finite-element solver are not part of that public capability.

The public punching application preserves the source solver-neutral connection, signed joint-action,
and segment-based control-perimeter contracts. It supports interior, edge, and corner columns,
first- and second-generation EN 1992 kernels, generated or explicit perimeters, force reductions,
concentration factors, and optional vertical studs or links. Openings, beams, capitals, drops, wall
ends, varying slab thickness, prestress, and membrane compression are rejected as outside its scope.

The public seismic-wall functions preserve explicit solver-neutral section capacities and demands.
They cover local biaxial resistance and NTC 2018 chapter-7 wall, confinement, detailing,
coupling-beam, and height-aggregation rules. Automatic extraction of concurrent section-cut states
from a global finite-element model remains outside this local capability.

The public 2D frame kernel preserves the source linear Euler-Bernoulli and Timoshenko behavior for
generic nodes, supports, nodal and uniform full-element loads, nodal springs, prescribed
displacements, equal-DOF constraints, reactions, and internal-force sampling. The beam-line
preprocessor generates a straight frame from explicit supports, load discontinuities, and
discretization controls. The public single-beam pipeline composes these generic primitives with
section providers, load cases, combinations, station selection, sampled actions, reactions,
envelopes, and section-action verification. The public foundation-beam pipeline adds assigned
bilateral or compression-only lumped Winkler springs, imposed settlements, active-set contact, and
optional supplied stiffness iteration. These remain solver-neutral analysis boundaries. Rigid
offsets and geotechnical capacity derivation are not implied by these exports. The RC
foundation-beam exports provide local section verification and cracked-stiffness iteration for the
declared horizontal prismatic beam boundary.

`rayPolygonCapacity` preserves the source rule that a demand lies inside or on the sampled radial
domain when `utilizationRatio <= 1`. It is a generic geometric operation; the beam and column
verifiers use it only after their own applicability and action-resolution steps.

## Compatibility

This TypeScript repository is the
[canonical implementation](decisions/0004-typescript-canonical-authority-and-evolving-normative-corpus.md).
The [historical inventory](parity-inventory.md) records migration coverage. Current changes use the
TypeScript suite and the [release procedure](../RELEASE.md).

- Preserve units, defaults, errors, numerical tolerances and serialized fields such as `status`,
  `outputs`, `checks`, `warnings`, `assumptions`, `metadata`, `demand`, `capacity` and
  `utilizationRatio` where applicable. Interpret these fields according to the method.
- Keep browser and Web Worker portability. Import only through declared package entry points.
- Record deliberate incompatibilities in a decision, update tests, documentation and affected schema
  versions, and explain the change in the [changelog](../CHANGELOG.md).
