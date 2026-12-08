# Decision 0022: Refined masonry result-state contract

Status: accepted

## Decision

The no-tension rectangular section returns the signed bounds of its compressed interval in addition
to its depth. The section mid-thickness is the origin; positive x has positive strain under positive
curvature. The interval follows from the same affine strain field used to integrate stress and
moment. A converged section always has a nonempty interval because its axial compression is strictly
positive.

The refined wall application reports the complete converged section states for each load-search and
displacement-continuation evaluation on both branches. A non-converged iterate has no published
equilibrium state. Steps retain the numerical evaluation order, method, force, relative multiplier
when defined, status, and stable identifiers. The design state, last stable upper-boundary state,
and last stable lower-boundary state are separate. A boundary state is an approximation and is never
described as the exact limit state.

The application result schema is `2.0.0`. The previous `limitState` name is removed. A zero design
top force has an absolute capacity search but no relative multiplier. The result also records the
mesh, force search tolerance, and maximum evaluation count.

## Boundary

All published types and result fields remain solver-neutral and serializable in N and mm. This
library does not adopt a consumer's UI request, transport interface, demo data, or display geometry.
Consumers map these mechanical results into their own contracts. The NTC 2018 check remains separate
and keeps its section checks, reduction factors, applicability limits, and structured normative
references.

## Validation

Exact section interval tests cover full compression and both signs of partial compression. The
application tests require both search paths to contain identified converged states and prohibit a
non-converged step from carrying a section state. Existing Euler, section, wind, self-weight, and
capacity benchmarks remain the mechanical baseline. This decision adds result semantics and makes no
additional scientific or normative conformity claim.
