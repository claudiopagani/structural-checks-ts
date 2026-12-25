# Decision 0024. Internal reuse and verification

Status: accepted

## Scope

The review used TypeScript revision `85b6f8b` as the behavioral baseline. It covered the imports,
exports and repeated function bodies of all 549 library source files, the test selector and the
release checks. Numerical comparisons targeted the changed execution paths. The review does not
establish engineering or regulatory conformity.

## Ownership

Place a shared operation at the narrowest level that owns its semantics.

- `core/validation.ts` holds strict runtime guards and error text extraction. The record guard
  rejects arrays. Other guards that deliberately accept arrays keep their local behavior.
  `core/indexFirstBy.ts` indexes repeated lookups while preserving the first matching item.
- `domain/geotechnics/numericInput.ts` keeps the historical conversion through `Number` separate
  from strict inputs. `norms/ntc2018/actionInputs.ts` owns the strict checks, immutable definitions
  and JSON cloning used by NTC action and load catalogs.
- `domain/math/arrayLinearAlgebra.ts` owns the repeated array operations with zero extension.
  Element routines that require complete arrays retain their own dimension assumptions.
  `domain/beams/ElasticBeamSectionProvider.ts` assembles rotated properties for steel, timber and
  XLAM. Material-specific rigidity calculations stay with the providers.
- `domain/slabs/leadingLoadCases.ts` enumerates leaders and sums accompanying contributions.
  `norms/ntc2018/loads/NTC2018SlabLoadAnalysis.ts` owns all coefficients, combination choices and
  result labels. The class remains available from the root and `/norms/ntc2018`. Its two public
  option types remain available from the root. The private slab index no longer exports this class.
- `applications/masonry-wall-openings/analysis/capacityCurves.ts` owns the common displacement grid,
  interpolation, rounding and comparison of pier and alignment curves. Their sampling defaults,
  failure points and reading text retain their previous meanings.

The architecture check uses the TypeScript dependency scanner, including side-effect imports.
Internal modules cannot route imports through the package root. The shared core remains independent
of the other layers. No package subpath, public schema, coefficient or tolerance changes.

## Correctness and cost

A shell edge is keyed by a serialized, sorted pair of identifiers. Joining strings with a vertical
bar previously merged distinct pairs such as `["a","b|c"]` and `["a|b","c"]`. The classifier now
keeps those shells separate unless another edge actually connects them. This is a connectivity bug
fix in the existing proposal contract.

Storey inference computes diaphragm elevations once and keeps a running sum for each cluster.
Membership uses a binary search over sorted levels followed by a scan of all matching intervals. For
N nodes, S storeys and K matches, assignment costs O(S log S + N log S + K). Each entity is visited
in input order. Exact tolerance endpoints, overlapping levels and duplicate elevations are retained.
Extrema no longer expand large meshes into function arguments. RC verification indexes demands once
per verification family instead of scanning the array for every entity.

For ordered displacement queries, each curve segment can be skipped permanently once its end,
including the existing tolerance, falls below a query. After sorting, evaluation costs O(P + C Q)
for P total points, C curves and Q queries. Every call starts with new cursors. Input points remain
in their original order, including repeated displacements at failure.

Slab cases evaluate each accompanying term once and reuse leading partial sums. Remaining terms are
added left to right. The worst case still takes quadratic additions. This preserves the
floating-point order even when subtracting one large load from a grand total would erase a small
load. Ties still select the first maximum.

## Provenance and checks

The slab implementation derives from migration slices 0103 and 0126 at
`6f33baead8b88166c4b2cf94af41763412e3c751`. The new enumeration helper and relocation are TypeScript
work. The original slice records stay frozen. `scripts/check-provenance.ts` maps the former domain
target to both current files and checks that both exist. The historical comparison of private slab
index keys describes the old layout. Canonical tests exercise the supported root and norm exports.

The test runner selects historical comparisons by the `-live-parity.test.ts` suffix and an explicit
list of 29 older filenames. The previous text search excluded 17 additional files containing
migration comments or stable schema identifiers. Their 134 tests now run against local fixtures. Two
FEM suites use the checked-in fixture through the same contract validation as before.

`npm run release:verify` retains the initial build and the prepack exercise in `check:package`. The
packed consumer uses that output for both pack operations. The final arch benchmark also reuses it.
Standalone consumer and benchmark commands still build first.

## Local measurements

Node 22.18.0 on Windows, synthetic inputs, same process for both revisions, alternating order, three
warm-up pairs and eleven timed pairs. Times are medians in milliseconds. They describe individual
operations and are unsuitable as CI thresholds.

| Operation                                                                | Baseline | Updated |
| ------------------------------------------------------------------------ | -------: | ------: |
| Classify 30,000 nodes with 200 explicit levels                           |    125.0 |    16.0 |
| Classify 15,000 nodes with 5,000 coplanar diaphragms                     |    21.84 |    8.91 |
| Aggregate 12 curves with 500 points each on 6,000 distinct displacements |   123.46 |    3.57 |
| Compute ULS and SLE for 200 variable loads                               |     5.75 |    0.22 |

The explicit-level mesh places node i at `(floor(i/200), 0, 3*(i%200))`. The coplanar case groups
consecutive triples at elevation 3. Curve j uses displacement `i + j/12` and ordinate `sin(i+j)`.
The slab stress case varies signed load magnitudes over 19 decimal orders. Inputs are prepared
outside the timed interval. Exact comparisons against the baseline covered 100 additional storey
models, 1,000 curve sets with repeated, descending and close displacements, 72 serialized masonry
workflow results and 300 slab calculation results.

The 45 public import paths retained the same exported declarations. All 23 comparison records from
the fast masonry-arch benchmark were identical before and after the changes. One comparison was
within tolerance, 15 were outside and seven were qualitative. The benchmark attributes 11 of the 15
discrepancies to model form and four to unavailable inputs. See the
[versioned benchmark report](../../benchmarks/masonry-arches/results/validation-report.md) for
individual cases and applicability limits.

## Further work

- Profile dense tangent assembly and solution in `EmbeddedRetainingWallAnalysis` and
  `LateralPileBeamOnSpringsAnalysis`. Measure actual bandwidth after constraints and compare
  residuals, pivoting, convergence and singular cases before choosing a banded solver.
- The concrete section and cracked-deflection applications depend on each other at folder level.
  Separate the reusable service-section solver and fiber discretization from workflow policy before
  moving them. The static dependency scan found no cycle in the emitted JavaScript.
- The long arch path continuation loop mixes control updates, event tracking and reporting. Extract
  history collection separately from step acceptance and verify event sequences against the arch
  benchmarks. Repeated snippets alone do not establish equivalent mechanics.
