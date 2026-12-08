# Decision 0020: Refined masonry out-of-plane kernel

Status: accepted

## Context

The simplified NTC 2018 wall check uses tabulated reduction factors. A separate research-based
out-of-plane model is needed for an eccentrically applied top compression and distributed wind. The
first implementation slice must establish material, section, and member equilibrium without
publishing an unvalidated resistance factor.

## Decision

1. Add a reusable monotonic elastic no-tension masonry law with an explicit design compression
   limit. Reaching the limit marks crushing onset; the capped stress is not used as a plastic
   continuation law.
2. Add an exact rectangular section relation for full compression and triangular partial
   compression. It returns curvature, compressed depth, extreme compression, and admissibility for
   supplied compression and moment.
3. Add a pinned, constant-axial-force beam-column with eccentric top load and signed uniform
   transverse pressure. Its first-order moment is `N e_top z/h + p b z(h-z)/2`; the second-order
   term is `N y(z)`. A finite-difference equilibrium iteration uses the reusable dense linear
   solver. All inputs are explicitly in N and mm.
4. Report convergence, sectional admissibility, and compression-limit exceedance separately. This is
   a fixed-load equilibrium analysis. A collapse load, safety factor, and refined `Phi` remain
   unavailable until a validated continuation and limit search are added.

## Applicability and next steps

The kernel assumes small rotations, constant axial force along the member, vertical pinned ends,
uniform transverse pressure, monotonic material response, and no in-plane action. Wall self-weight,
support stiffness, openings, post-crushing response, and nonlinear load paths are outside this
slice. In particular, a centered member has a straight equilibrium branch even above Euler load;
this solver does not certify its stability.

The next slice will map the wall action combination and material assessment into this kernel, define
a load-limit search with stability diagnostics, and determine whether `Phi_refined` is defined at
fixed wind pressure or through proportional scaling of all actions. The normative verification
remains a separate method.

## Validation

Versioned numerical evidence is in `evidence/refined-masonry-out-of-plane-kernel-validation.md`.
Tests cover the material cap, full and partial section compression, signed wind response, combined
first- and second-order moment, and an independent closed-form full-contact beam-column solution.
