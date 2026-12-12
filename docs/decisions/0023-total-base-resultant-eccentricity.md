# Decision 0023: Total-base resultant eccentricity

Status: accepted

## Decision

The optional signed base eccentricity in the refined out-of-plane wall model applies to the total
axial resultant at the base. With elevation measured upward from the base, the applied end couple is
`M_base = (N_top + gamma_G G) e_base`, where `G` is the unfactored full-wall weight. During capacity
search `N_top` varies while `gamma_G G`, transverse pressure, and `e_base` remain fixed. The
first-order bending field includes `M_base (1 - z/h)` with the established top-end and pressure
terms. The nonlinear equilibrium model adds the corresponding signed bottom rotational action.

This input prescribes an end couple. The model does not infer a base eccentricity from a support
stiffness or determine the load path that creates it. A negative value reverses the end couple. The
default is zero. All force and length quantities use N and mm internally.

The public frame input is named `bottomResultantEccentricity`; the ambiguous, previously unused
`bottomEccentricity` name is removed. The masonry-pier application option is
`bottomResultantEccentricityMm`, and the reported action uses the same explicit meaning. This is a
versioned public contract change in package `0.3.2` and result schema `2.2.0`.

## Validation

An independent end-action balance checks the bottom rotational residual at several top-force
multipliers against `(N_top + gamma_G G) e_base` and checks its multiplier derivative against
`N_top,scale e_base`. Application tests check both design and upper-boundary first-order end
moments, the exact base axial force, and the recovered base resultant eccentricity. Existing Euler,
wind, self-weight, and section benchmarks remain regression checks. These are software checks of the
stated model, not a normative-conformity or general scientific-validation claim.
