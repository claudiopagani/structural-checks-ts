# Reinforced concrete plates

Use this public subpath for local checks on conventional 1000 mm strips.

```ts
import {
  RC_PLATE_ANALYSIS_TYPES,
  ReinforcedConcretePlateApplication,
  ReinforcedConcretePlateModel,
} from "structural-checks-ts/applications/reinforced-concrete-plates";
```

The [model](ReinforcedConcretePlateModel.ts) normalizes units and checks the strip width. Start with
the [input types](types.ts) and follow the [verification](ReinforcedConcretePlateVerification.ts)
for the selected workflow. The application uses supplied plate resultants. It rotates actions to the
reinforcement axes and derives [Wood-Armer moments](actions/woodArmer.ts).

- `ULS_BENDING_SHEAR` checks [bending](checks/verifyPlateBending.ts) and
  [shear](checks/verifyPlateShear.ts) on rectangular strips. Shear reinforcement can be omitted or
  specified as a regular grid of vertical links with `diameter`, `spacingX` and `spacingY`.
- `SLS_STRESS_CRACKING` evaluates
  [service stresses and indirect crack control](checks/verifyPlateServiceability.ts).
- `SLS_SIMPLIFIED_DEFLECTION` checks [flat-slab slenderness](checks/verifyPlateSlenderness.ts). Each
  direction uses the lower of the two face limits. The
  [shared check](../rc-cracked-deflection/analysis/DeflectionChecks.ts) uses Circolare 2019 Table
  C4.1.I. This workflow does not compute displacements.

Punching is a [separate application](../reinforced-concrete-punching/index.ts). This module excludes
membrane actions, global cracked analysis and plate finite-element analysis.

The [original README](../../../migration/snapshots/0213-reinforced-concrete-plates.README.txt) is
retained verbatim for
[migration slice 0213](../../../migration/slices/0213-applications-reinforced-concrete-plates-documentation.json).
Its import and documentation links belong to the historical source repository.
