# Decision 0021: Refined out-of-plane masonry wall capacity

Status: accepted

This decision extends Decision 0020 and supersedes its no-post-limit material and fixed-axial-force
restrictions for this capacity mode. Decision 0020 remains the record of the earlier equilibrium
kernel.

## Decision

The refined method increments only top axial compression. Top eccentricity remains constant, so the
corresponding applied couple grows with compression. Signed uniform transverse pressure, factored
wall self-weight, and signed initial crookedness remain fixed. In-plane bending is unsupported and
never receives the normative longitudinal reduction factor.

The section law has no tension and elastic-perfectly plastic compression with unlimited ductility.
Its axial force, moment and fixed-axial-force bending tangent are integrated exactly across the
rectangular thickness. A single section reaching `fd` does not terminate the wall analysis.

The pinned wall is divided into Euler-Bernoulli elements. Self-weight gives each element the axial
compression at its midpoint, `N_i = N_top + gamma_d A (H-z_i)`. The section moment and consistent
tangent are integrated at two Gauss stations per element. The element virtual work includes `-N_i`
geometric stiffness, the signed transverse pressure, eccentric end couples, and the specified
stress-free sine imperfection. Refinement of the element mesh is required because the actual axial
force varies continuously.

The existing generic nonlinear continuation solver resolves equilibrium. Cholesky factorization of
the assembled tangent identifies local stability of a converged state. A generic stable-load search
brackets both boundaries of the connected stable branch containing the design point. When load
control loses convergence near a fold, displacement continuation crosses the fold and refines the
stable/unstable tangent boundary. Numerical non-convergence remains indeterminate.

For fixed wind and self-weight, `Phi_top = N_top,Rd/(A fd)` and
`Phi_base = (N_top,Rd + G_d)/(A fd)`. `1/alpha_lim` is utilization of the upper top-load capacity,
not `Phi`. A direct stable equilibrium at the design combination and membership in the stable
interval are required for an `ok` result. Zero design top load uses an absolute force search and has
no multiplier.

## Scope and implementation status

The material, section, meshed frame and stable-branch capacity search are implemented. The
software-level analytical and numerical checks in
`evidence/refined-masonry-wall-capacity-validation.md` validate a declared subset. Scientific
reproduction of De Falco and Lucchesi's specific boundary-value examples remains open; their
published values must not be presented as matching this pinned-wall model. The refined result does
not claim normative conformity or include in-plane interaction.

The model uses small rotations, dead transverse pressure, a specified sine imperfection, and
piecewise-constant axial force. Rigid end zones, rigidity overrides and transverse restraints are
outside this model. Its tangent test establishes local stability on the traced branch; it does not
rule out remote disconnected equilibrium branches. Mesh convergence is particularly important for a
small lower stability boundary under wind.
