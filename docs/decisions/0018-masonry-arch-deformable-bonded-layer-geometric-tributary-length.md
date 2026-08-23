# Decision 0018 — Deformable bonded layers use geometric tributary length

- Status: implemented
- Scope: `applications/masonry-arches` deformable bonded-layer mechanics and path results
- Classification: corrective solver-neutral work; no normative conformity is claimed
- Partially supersedes: Decision 0015, only for deformable bonded-layer behavior
- Historical behavioral oracle: pre-Decision-0015 revision
  `5c49e04bb11e5daf31a099166ae4a34d012b1b53`

## Context

Decision 0015 intentionally removed the historical deformable membrane-spring coupling from the path
solver and retained bonded layers as a minimum-required static-admissibility recovery. That recovery
is still the correct meaning for static equilibrium and limit analyses, but it is not the desired
behavior for a passive bonded layer in a deformable nonlinear path. A passive layer must be able to
carry a local compatibility force and change the equilibrium path.

The historical user-defined `transferLength`, `developmentLength`, `developmentFactor`, and
anchored/unanchored termination semantics are not restored. The user supplies the already fully
effective structural interval through `startStation` and `endStation`.

## Decision

1. A deformable bonded layer is a passive, tension-only, locally compatible membrane spring. At
   every effective interface `j`,

   ```text
   Delta_j       = (p_right - p_left) dot t_j
   Delta_plus_j  = max(0, Delta_j)
   epsilon_j     = Delta_plus_j / L_eff,j
   T_trial,j     = E A epsilon_j
   T_j           = min(T_Rd,j, T_trial,j)
   ```

   `T_j` is a local force. It is not a single sliding/global tendon force, and different interfaces
   may carry different forces.

2. The historical finite-rotation kinematics are retained. The selected reference point is the
   intrados or extrados interface point; each adjacent block transforms that point with its current
   rigid motion. The layer tangent uses the average of the adjacent block rotations and rotates the
   reference chain tangent by that frame rotation.
3. `L_eff,j` is the reference side-arc tributary length. At an internal interface it is

   ```text
   L_eff,j = 0.5 * L_side,left + 0.5 * L_side,right
   ```

   and at a modeled support it is one half of the adjacent block side arc. Intrados layers use
   intrados arc length; extrados layers use extrados arc length. Circular and elliptical side
   lengths are obtained from the existing side-specific arc-length Jacobians and are cached from
   immutable reference geometry.

4. `startStation <= interfaceSideStation <= endStation` is inclusive. The interval identifies the
   fully effective reinforcement range. A layer is absent outside it. The tributary cell is never
   clipped at an interval boundary, and no stiffness or strength development ramp is calculated.
   Anchorage and development requirements remain outside this library.
5. The bonded force is assembled into the nonlinear residual. For an internal interface the left
   block receives `+T_j t_j` and the right block receives `-T_j t_j`, with moments applied at the
   actual transformed layer points. A support interface applies the force only to the adjacent
   modeled block under the one-sided half-cell convention. The bonded tangent is assembled by the
   accepted central finite-difference policy (`1e-7` for rotations and `1e-7 * max(1, span)` for
   translations).
6. One effective bonded side is permitted at an interface: intrados **or** extrados. Effective
   opposite-side contributions are rejected deterministically. Multiple effective layers on the same
   side remain independent parallel contributions with their own material capacities, forces, and
   utilizations.
7. `T_Rd` is a material/layer force capacity and is independent of `L_eff`. Existing capacity
   normalization from tensile strength, debonding strain, and ultimate strain remains in force.
   Reaching capacity produces `bonded-layer-capacity-reached`, publishes state `at-capacity`, and is
   an engineering blocking event for standard design verification. The constitutive force remains
   capped; no post-rupture branch is introduced.
8. Deformable/path results publish `analysisMeaning: "deformable-interface-compatibility"` and the
   actual force used in equilibrium. Static routes retain
   `analysisMeaning: "minimum-required-static-admissibility"` and their independent bounded
   section-domain recovery.
9. The historical average-tangent follower-force convention is retained. Translational force
   equilibrium is exact and rigid-body objectivity is acceptable, but a transformed normal gap may
   produce the known `g*T` follower-force couple. This is a documented limitation and is not
   attributed to geometric `L_eff`; a future decision may revisit it separately.

## Consequences

- The bonded-layer input remains the current simple contract: id, family, side, area, elastic
  modulus, material/capacity fields, `startStation`, and `endStation`. No transfer length,
  development length, development factor, or termination mode is added.
- Path result schema advances from `17.0.0` to `18.0.0`; verification result schema advances from
  `8.0.0` to `9.0.0` because deformable result forces and their meaning changed materially. Static
  result schemas remain unchanged. The package release line is prepared for 0.3.0 but is not
  published by this decision.
- The geometry-derived spring is regularized around physical voussoir cells. Refining a model by
  adding actual masonry joints has physical consequences; subdividing a physical unit introduces
  additional idealized joints and therefore remains mesh/model dependent. A prescribed-strain oracle
  confirms that the local force law itself is consistent under regular and nonuniform partitions.
- The support half-cell convention assumes the layer is effective against the modeled support. It is
  not an external anchorage or support-capacity model.
- The model makes no full bond-slip, peeling, cohesive, FRCM, or anchorage-development claim.
- Current extrados contact, migrating contact, tendon topology and path compatibility, external
  anchor tangency, fixed-active-set contact tangent, static recovery, verification facade, and
  numerical recovery remain unchanged.
