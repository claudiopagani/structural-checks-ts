# structural-checks-ts

`structural-checks-ts` is an open-source, solver-neutral structural-engineering library for
TypeScript. It provides serializable calculation models, engineering checks, and numerical tools as
ES modules with TypeScript declarations.

- [Find a calculation criterion, its assumptions and tests](https://github.com/claudiopagani/structural-checks-ts/blob/master/docs/calculation-criteria.md)
- [Choose a public import](https://github.com/claudiopagani/structural-checks-ts/blob/master/docs/public-api-policy.md)
- [Contribute a fix or a calculation](https://github.com/claudiopagani/structural-checks-ts/blob/master/CONTRIBUTING.md)
- [Review release changes](https://github.com/claudiopagani/structural-checks-ts/blob/master/CHANGELOG.md)

## Install

Use Node.js `^22.13.0 || >=24.0.0` and an ES module. TypeScript declarations are included.

```sh
npm install structural-checks-ts
```

For example, convert a force and compute the area of a rectangular section. The internal units here
are N and mm.

```ts
import { createUnitResolver, RectangularSection } from "structural-checks-ts";

const units = createUnitResolver({ force: "kN", length: "m" });
const section = new RectangularSection({ width: 0.3, height: 0.5, units: { length: "m" } });

console.log(units.force(1)); // 1000 N
console.log(section.area); // 150000 mm²
```

For a specific workflow, import its public subpath. This example combines characteristic actions
using the default unfavorable A1 factors. The caller chooses the combination and supplies consistent
units. The helper keeps those units.

```ts
import { combineMasonryPierActions } from "structural-checks-ts/applications/masonry-piers";

const design = combineMasonryPierActions({
  g1: 100, // kN
  g2: 20, // kN
  qk: 40, // kN
  transverseCharacteristicPressure: 2, // kN/m²
});
console.log(design.axialForce, design.transversePressure); // 220 kN, 3 kN/m²
```

See the
[hinged-wall example](https://github.com/claudiopagani/structural-checks-ts/blob/master/docs/masonry-wall-stability-ntc2018.md)
for a complete verification with explicit units, eccentricities, self-weight and section checks.

## Scope

The public surface includes structural result and unit contracts, materials, section geometry,
catalogs, numerical tools, solver-neutral FEM contracts, and calculation modules for
reinforced-concrete, masonry, steel, timber and composite members, foundations, and geotechnical
problems. Norm-specific modules include implemented NTC 2018, EN 1992, and Italian historical-code
calculations with structured references where available.

Choose the workflow that matches the question. Each link below describes the inputs and limits.

| Workflow                      | Public symbol                              | Method                                                                                                                                        |
| ----------------------------- | ------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------- |
| Masonry walls                 | `MasonryPierVerticalVerification`          | [Simplified stability](https://github.com/claudiopagani/structural-checks-ts/blob/master/docs/masonry-wall-stability-ntc2018.md)              |
| Masonry walls                 | `MasonryPierRefinedOutOfPlaneVerification` | [Refined out-of-plane capacity](https://github.com/claudiopagani/structural-checks-ts/blob/master/docs/masonry-refined-out-of-plane.md)       |
| Masonry arches                | `analyzeMasonryArchVerification`           | [Design verdict and analysis routes](https://github.com/claudiopagani/structural-checks-ts/blob/master/docs/masonry-arch-analysis.md)         |
| Reinforced concrete plates    | `ReinforcedConcretePlateApplication`       | [Local strip checks](https://github.com/claudiopagani/structural-checks-ts/blob/master/src/applications/reinforced-concrete-plates/README.md) |
| Reinforced concrete buildings | `RcBuildingVerificationApplication`        | [Verification with supplied FEM results](https://github.com/claudiopagani/structural-checks-ts/blob/master/docs/rc-building-verification.md)  |

Use `structural-checks-ts/applications/masonry-arches` for the two-dimensional rigid-voussoir arch
model. Tendon results give mechanical actions only. Local anchor and deviator design,
bond-development mechanics and construction detailing are outside the model.

## Finding and checking a calculation

Start with the
[calculation guide](https://github.com/claudiopagani/structural-checks-ts/blob/master/docs/calculation-criteria.md).
It connects public symbols to the calculation code, numerical tests, references and known limits.
The [agent index](https://github.com/claudiopagani/structural-checks-ts/blob/master/llms.txt)
provides the same starting points for LLM tools. Links here follow `master`. To investigate a
released result, use the [tag](https://github.com/claudiopagani/structural-checks-ts/tags) matching
the installed version and cite that revision.

For local development, run `npm ci` and `npm test` from a clone. The
[contributor guide](https://github.com/claudiopagani/structural-checks-ts/blob/master/CONTRIBUTING.md)
explains how to run a single test, prepare the external normative corpus for the full check and
submit a pull request.

## Status and support

This is a pre-1.0 library. Public APIs may change in documented minor releases while the model
matures. The package is ESM-only and supports the Node versions declared in `package.json`; the
public calculation boundary is also checked for Web Worker bundling.

Structural engineering software does not replace qualified professional judgment. Users are
responsible for validating inputs, applicability, units, assumptions, results, and governing rules
for each project. Passing tests or resolving normative references is not a claim of regulatory,
legal, or professional conformity.

The project is licensed under
[GNU LGPL 2.1 or later](https://github.com/claudiopagani/structural-checks-ts/blob/master/LICENSE).
Source, issues, and release history are hosted on
[GitHub](https://github.com/claudiopagani/structural-checks-ts).
