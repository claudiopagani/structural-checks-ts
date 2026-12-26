# Phase A1 parity inventory

This is a frozen historical inventory of the JavaScript origin, recorded at migration time. It is no
longer generated and is not a claim that matching filenames or exports establish behavioral parity.
The link to the previous implementation is severed and it is never consulted at runtime.

- JavaScript baseline (historical record): `strutture-js 0.8.0` at
  `6f33baead8b88166c4b2cf94af41763412e3c751`.
- Normative corpus (historical record): `41da3faa489600173106935bbcf726119300e48d`.
- Drift check: `npm run check:parity-inventory` validates the frozen record and the current
  TypeScript surface counts.
- Machine-readable inventory: [migration/parity-inventory.json](../migration/parity-inventory.json).
- Record updates: 2026-08-15 — TypeScript-side counts synchronized to the current HEAD (root exports
  854, source files 532, tests 423) after the masonry-arch engineering-assessment refinement; the
  JavaScript side remains the original snapshot.
- Record updates: 2026-08-15 — Decision 0011 (domain-published deformable-interface checks) extended
  the public surface by two root exports (`evaluateRigidBlockDeformableInterface2D`,
  `createRigidBlockDeformableInterfaceState2D`) and added two test files: TypeScript-side root
  exports moved 854 -> 856 and tests 423 -> 425. The JavaScript side remains the original snapshot.
- Record updates: 2026-08-15 — the passive intrados tendon validation campaign added
  `tests/masonry-arch-passive-intrados-benchmark.test.ts`: TypeScript-side tests moved 425 -> 426.
  The JavaScript side remains the original snapshot.
- Record updates: 2026-08-20 — the masonry-arch stabilization added the independent elliptical
  geometry regression file: TypeScript-side tests moved 437 -> 438. The JavaScript side and every
  historical artifact remain frozen.
- Record updates: 2026-08-20 — Decision 0016 added the new masonry-arch stable block-anchorage core
  file and two focused test files: TypeScript-side source files moved 537 -> 538 and tests moved 438
  -> 440. The JavaScript side and every historical artifact remain frozen.
- Record updates: 2026-08-21 — Decision 0017 added the independent external-extrados natural
  tangency regression file: TypeScript-side tests moved 440 -> 441. The JavaScript side and every
  historical artifact remain frozen.
- Record updates: 2026-08-22 — the extrados unilateral-contact performance correction added the
  full-path U/P/A numerical and convergence regression file: TypeScript-side tests moved 441 -> 442.
  The JavaScript side and every historical artifact remain frozen.
- Record updates: 2026-12-07 — Decisions 0020 and 0021 added the refined masonry material, section,
  beam-column, capacity search, and application verification. TypeScript-side root exports moved 856
  -> 864, source files 539 -> 548, and tests 443 -> 450. The JavaScript side and every historical
  artifact remain frozen.
- Record updates: 2026-12-10 — the masonry-pier public action-combination API added
  `src/applications/masonry-piers/masonryPierActionCombination.ts`. TypeScript-side source files
  moved 548 -> 549. The historical JavaScript snapshot and other surface counts remain frozen.
- Decision 0024 adds five internal TypeScript modules for input validation, first-match indexing,
  geotechnical numeric conversion, NTC action inputs and masonry capacity curves. TypeScript source
  files moved 549 -> 554. The slab analysis relocation replaces one domain file in place. Public
  exports, test file counts and the historical snapshot are unchanged.

## Surface counts

| Surface                           | Pinned JavaScript | Current TypeScript |
| --------------------------------- | ----------------: | -----------------: |
| Root exports                      |               841 |                864 |
| Applications exports              |               309 |                309 |
| Package entry points              |                14 |                 14 |
| ApplicationRegistry entries       |                30 |                 30 |
| Application catalog entries       |                30 |                 30 |
| Serialized schema/version symbols |                49 |                 49 |
| Source files                      |               480 |                554 |
| Tests                             |               131 |                450 |
| Validation campaigns              |                17 |                  0 |
| Validation files                  |                27 |                  0 |
| Examples                          |                32 |                  0 |
| Benchmarks                        |                 4 |                  0 |
| Browser gates                     |                 1 |                  1 |
| Web Worker gates                  |                 1 |                  1 |

## Historical migration gaps

These counts describe the original migration categories. The 94 items below refer to historical
package validation assets. For current checks and benchmarks see
[the contribution workflow](../CONTRIBUTING.md) and [arch benchmarks](../benchmarks/masonry-arches).
The tests count includes historical files, and the entry point count measures export keys before
expanding the wildcard.

- **domain** — no remaining items.
- **norms** — no remaining items.
- **applications** — no remaining items.
- **packageValidation** — missing: 94.

## Status semantics

- `exact-parity`: the target item exists and an existing migration slice/oracle or target test
  provides recorded evidence.
- `partial`: a target exists but the inventory has not established complete source behavior.
- `missing`: no target item was found at the planned TypeScript path.
- `deferred`: the item is explicitly outside the revised Phase A4 scope and remains untranslated for
  a later phase.
- `intentionally-excluded`: the source item is outside the target library boundary and has a
  recorded reason.
- `decision-required`: a maintainer decision is needed before mapping can be finalized.

## Auditable ambiguities

- The source package exposes ./applications/\* as a wildcard; the inventory resolves it to
  src/applications/index.js and does not expand private application files into package entrypoints.
- The source browser gate is implemented by the Web Worker bundle script; no separate browser-only
  smoke script is present in the pinned source.
- An existing TypeScript target file is classified as partial unless a recorded migration slice also
  supplies source-oracle or target-test evidence; matching filenames are never treated as proof of
  parity.
