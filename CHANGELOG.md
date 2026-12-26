# Changelog

All notable public changes are recorded here.

## 0.3.5

- Correct outdated package imports, API coverage and contributor instructions. Add runnable README
  examples with explicit units and links to the calculation methods.
- Add a calculation guide and `llms.txt` with links to implementations, references, tests and
  validation evidence. Worked examples cover masonry wall checks and arch verification verdicts.
- Check local documentation links and the public export table during release verification. Public
  APIs, formulas and numerical results are unchanged.

## 0.3.4

- Fix FEM shell grouping when node identifiers contain `|`. Distinct edges now remain separate.
- Speed up FEM storey classification and reinforced concrete demand lookups. Large node sets no
  longer exceed the JavaScript argument limit during classification.
- Reduce repeated work in masonry capacity curve sampling and NTC 2018 slab load combinations.
  Public exports, result schemas and numerical tolerances remain unchanged.

## 0.3.3

- Recover masonry wall node moments from the applied end couples, transverse load, and second-order
  deflection, then evaluate the no-tension section at that moment. This removes spurious changes of
  sign in nodal compression states near a stable-load boundary while retaining the Gauss-point
  equilibrium solve and capacity search.
- Mark a node as a section limit when its equilibrium moment exceeds the section's moment capacity.

## 0.3.2

- Added signed eccentricity of the total axial resultant at the refined wall base. Its applied
  couple includes fixed factored self-weight and is updated as the top force changes during the
  capacity search; first-order moment outputs include the same end action.
- Renamed the previously unused frame input `bottomEccentricity` to `bottomResultantEccentricity` to
  make its load definition explicit. The refined result schema is `2.2.0`. The default zero
  eccentricity preserves previous calculations.

## 0.3.1

- Added the NTC 2018 hinged masonry-wall compression and out-of-plane stability verification with
  section-specific axial forces, tabulated reduction factors, and structured normative references.
- Added a refined out-of-plane masonry-wall equilibrium and capacity analysis, including compression
  states recovered at every mesh node from base to top. Unresolved nodes retain explicit null
  values.
- Exposed public masonry-pier APIs for characteristic-action combination, construction-tolerance
  eccentricity, qualified transverse-wall declarations, and the values used in the three-station
  resistance report.
- Corrected an obsolete NTC shear reference. The new wall methods document their applicability and
  do not claim general normative conformity.

## 0.3.0

- Restored deformable bonded-layer forces as real compatibility-based contributions to nonlinear
  equilibrium. Elastic strain is regularized with a geometry-derived, side-specific tributary arc
  length; users no longer provide `transferLength` or `developmentLength`.
- `startStation` and `endStation` define the fully effective interval with inclusive interface
  boundaries and no development ramp. One bonded side is permitted per interface, while multiple
  same-side layers remain supported independently.
- Bonded-layer capacity attainment is an engineering reinforcement limit. Static rigid-plastic
  analyses retain minimum-required static-admissibility recovery, distinct from deformable path
  compatibility forces.
- Existing tendon topology, external-anchor tangency, unilateral contact, fixed-active-set contact
  tangent, and numerical recovery mechanics are unchanged.
- Known limitations remain: this is not a full bond-slip/FRCM model, and rigid-block results depend
  on the physical voussoir discretization.

## 0.2.1

- Dramatically accelerated nonlinear analysis of masonry arches with discrete extrados tendons and
  unilateral contact, fixing severe convergence and performance degradation for active prestressed
  extrados tendons.
- Cached immutable reference stationing and constructed the reinforcement finite-difference tangent
  on the fixed current contact active set. Ordinary nonlinear residual evaluations still recompute
  the full exact unilateral-contact solution.
- This backward-compatible numerical and performance correction does not change the mechanical
  model, public API, schemas, DTOs, engineering-status semantics, or contact capabilities. Migrating
  contact, smooth tangency, joint/corner contact, full detachment, and complete-path compatibility
  remain operative.

## 0.2.0

- Corrected external extrados cables so external anchors are fixed global endpoints and the cable
  enters or leaves masonry naturally through the unilateral-contact solution.
- Removed externally anchored extrados terminal stations as kinematic constraints and removed the
  artificial extrados terminal saddle/device force semantics.
- Added reference/current contact-boundary results; smooth tangency is continuously refined, contact
  may migrate to another masonry material station, moved joints may carry corner contact, and full
  detachment is supported.
- Added public geometry helpers for extrados station-to-tangent, reference tangency plus branch
  length to fixed anchor point, and side-specific tangent-angle inversion for circular and
  elliptical profiles.

## 0.1.0

Initial public npm release of the solver-neutral TypeScript library.

- Structural result contracts, units, materials, section geometry, catalogs, and numerical tools.
- Reinforced-concrete section, member, plate, punching, wall, foundation, and detailing checks.
- Masonry, steel, timber, composite, geotechnical, and solver-neutral FEM calculation modules.
- NTC 2018, EN 1992, and Italian historical-code modules with structured normative references where
  implemented.
- Advanced two-dimensional rigid-voussoir masonry-arch analysis with rigid-plastic and deformable
  interfaces, load paths, discrete tendons, bonded layers, unilateral extrados contact, and typed
  engineering assessments. This module has documented modeling assumptions and limitations; the
  release does not claim normative certification.
- ESM output, TypeScript declarations, embedded-source maps, Web Worker bundle verification, and
  public package subpaths.
