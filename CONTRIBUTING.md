# Contributing

Read [AGENTS.md](AGENTS.md) and the [project boundaries](docs/project-boundaries.md). Use English
for new code, tests and documentation. Preserve canonical identifiers and attributable compatibility
strings. Use only material suitable for this public repository.

## First run

Fork [the repository](https://github.com/claudiopagani/structural-checks-ts), clone your fork and
start a branch from an up-to-date `master`. Use Git, Node.js `^22.13.0 || >=24.0.0` and npm. Run
these commands from the repository root.

```sh
git switch -c fix/describe-the-change
npm ci
npm test
```

`npm test` builds the package and runs the canonical TypeScript suite. No sibling repositories are
needed for this step. To work on one behavior, rebuild after source edits and run its test against
the public package. For example, for masonry wall stability use

```sh
npm run build
node --experimental-strip-types --test tests/masonry-wall-ntc2018-stability.test.ts
npm run typecheck
npm run lint
npm run format:check
```

## Where changes belong

- Look up a similar check in the [calculation guide](docs/calculation-criteria.md). Put reusable
  mechanics in `src/domain`, code-specific rules in `src/norms` and workflow coordination in
  `src/applications`. Keep the dependency direction `applications -> norms -> domain`.
  [Decision 0024](docs/decisions/0024-internal-reuse-and-verification.md) covers shared helpers.
- Add a top-level `tests/*.test.ts` using [public imports](docs/public-api-policy.md). For a bug,
  reproduce the failing case first. Include a boundary case and a missing or unsupported input where
  relevant. Keep mechanical cleanup separate from changes to engineering behavior.
- For a calculation, document units, signs, assumptions, applicability and
  [normative references](docs/normative-traceability.md). Supply expected numerical values from an
  independent calculation or benchmark, explain tolerances and record validation evidence. Include
  the decision and schema/version changes for a breaking contract.
- When export, entry point, source or test file counts change, document the decision, update the
  affected `counts.*.typescript` values in [the inventory](migration/parity-inventory.json) and its
  [summary](docs/parity-inventory.md). Run `npm run check:parity-inventory` after building. Preserve
  the JavaScript snapshot, migration manifests and historical revisions.

## Before opening a pull request

The full check uses a clean, schema-compatible
[normative corpus](https://github.com/claudiopagani/strutture-normative). Clone it once as a sibling
if missing. If it already exists elsewhere, set `STRUTTURE_NORMATIVE_PATH` to its absolute path and
skip the clone.

```sh
git clone https://github.com/claudiopagani/strutture-normative.git ../strutture-normative
npm run check
git diff --check
git status --short
```

`npm run check` runs the same `release:verify` gate as [CI](.github/workflows/ci.yml). If reference
resolution fails, check the selected checkout with `npm run check:normative-references`. Keep
historical corpus revisions as evidence. The optional `test:legacy-parity` and `test:all` scripts
include historical comparisons with external checkouts and are outside the contribution workflow.

Review the full diff, commit in English and push your branch to your fork. Open a pull request
against `master` with the problem, reproduction, changes, affected public behavior, commands run and
any remaining limits. Include the relevant evidence and corpus revision for engineering changes. For
a documentation fix, run `npm run check:docs` to check local links and the export table, then run
the examples you changed. Maintainers handle [releases](RELEASE.md).

## License

Unless explicitly stated otherwise, contributions are provided under the same `LGPL-2.1-or-later`
terms under which this project distributes them. Contributors must have the right to submit their
work. Third-party material requires compatible licensing and explicit provenance.
