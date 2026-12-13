# Refined out-of-plane masonry wall analysis

`MasonryPierRefinedOutOfPlaneVerification` uses a no-tension, elastic-perfectly plastic compression
section and a meshed pinned beam-column. It increments only top axial compression while holding wind
pressure and factored wall self-weight fixed. The sign of top eccentricity, total-base eccentricity,
wind and initial imperfection is preserved. The analysis does not include in-plane bending or shear.

```ts
import {
  MasonryPierModel,
  MasonryPierRefinedOutOfPlaneVerification,
} from "structural-checks-ts/applications/masonry-piers";

const units = { force: "N", length: "mm" } as const;
const wall = new MasonryPierModel({
  id: "wall-a",
  units,
  geometry: { height: 3000, length: 1000, thickness: 300 },
  material: { units, fm: 14.4, E: 2000, w: 0.000018 },
  actions: {
    axialForce: 200000,
    outOfPlaneVerticalLoadEccentricity: 10,
    outOfPlaneUniformPressure: 0.001,
    inPlaneMoment: 0,
    selfWeightFactor: 1,
  },
  design: { scope: "existing", gammaM: 2, confidenceFactor: 1.2 },
});

const result = new MasonryPierRefinedOutOfPlaneVerification().verify({
  model: wall,
  initialImperfectionMm: 0,
  bottomResultantEccentricityMm: -12,
  elementCount: 16,
  forceTolerance: 100,
  maxEvaluations: 120,
});
```

`initialImperfectionMm` is an explicit signed stress-free sine amplitude in millimetres. It is not
automatically equated to the NTC construction eccentricity. A zero value is an explicit perfect
geometry assumption. Forces and material properties in the model use its declared input units and
are normalized internally to N and mm. The factor on the wall's own weight belongs to the design
combination. Zero weight is allowed only with `benchmarkZeroSelfWeight: true`. Rigid end zones,
rigidity overrides and transverse restraints are not supported in this pinned full-height model.

`bottomResultantEccentricityMm` is optional and defaults to zero. It is the signed eccentricity of
the **total** axial resultant at the base, including factored self-weight. At each top force in the
capacity search the applied base couple is
`M_base = (N_top + gamma_G G) * bottomResultantEccentricityMm`; the factored weight remains fixed.
The base couple can therefore change with the searched top force even though the eccentricity stays
constant. This is a prescribed end action, not an automatically determined support eccentricity. The
first-order moment reported at elevation `z` from the base adds `M_base * (1 - z / h)` to the top
eccentricity and transverse-pressure terms. Internal section moments additionally include the
computed second-order response. The assumption of a prescribed base couple must match the actual
load path and support conditions of the assessed wall.

The output includes the stable top-force interval, design and last stable boundary station states,
both load paths, `Phi_top`, `Phi_base`, `alpha_lim` when defined, and `N_top,Ed/N_top,Rd`. Each path
step has a unique id, its control method, load, status, and a section state only when a stable or
unstable equilibrium converged. The steps follow evaluation order and need not be monotone in load.
The last stable boundary state is an approximation, not the exact limit state. Station states expose
normal force, moment, displacement, curvature, compressed and plastic depths, maximum compression,
the signed first-order moment from eccentric top compression, the prescribed base couple and wind,
and normalized axial force. The compressed interval gives both signed bounds from the section
mid-thickness; positive x has positive strain under positive curvature. Its interval width equals
the compressed depth. Stations are the two interior Gauss points of each element, ordered from base
to top; they do not include the exact support sections. `Phi_base` and each normalized station force
describe the same global limit state; they are not independent sectional reduction factors. All
result quantities use the declared N-mm unit system: stress and pressure are in N/mm², unit weight
in N/mm³, moment in Nmm, and curvature in 1/mm.

The result also reports every mesh node, including the base and top. Nodal displacement comes from
the solved frame, while nodal moment is recovered from the applied end couples, the uniform lateral
load and `N(z)` times the displaced centerline. The section law is inverted at that moment to report
nodal curvature, compressed interval and stress. A node outside the section's moment capacity is
reported as unresolved. Nodal sections are a post-processing recovery; the nonlinear equilibrium and
capacity search still integrate the section response at the interior Gauss points.

`ok` requires a stable design state and certified upper and lower boundaries on its branch. Physical
instability or an axial section limit at the design point gives `not-verified`. Numerical
uncertainty gives `not-analyzed` with no published capacity. Nonzero in-plane bending gives
`not-supported`. The normative NTC 2018 mode remains separate and retains `Phi` and `Phi_L`. The
refined output has `normativeConformityClaimed: false`.

Result metadata schema `2.2.0` adds the total-base eccentricity action and its first-order moment
contribution. No UI contract or consumer-specific presentation type is part of this library.
