# NTC 2018 hinged-wall stability: numerical validation

Scope: one factored, non-seismic axial compression and out-of-plane stability combination under NTC
2018 § 4.5.6.2, including the conventional longitudinal reduction in Circolare 2019 § C4.5.6.2. This
evidence is software validation within the stated scope; it is not a legal or professional
conformity claim.

## Independent numerical oracles

Unless stated otherwise, the hand calculation uses `h = 3000 mm`, `l = 1000 mm`, `t = 300 mm`,
`N_top = 200000 N`, transverse top-load eccentricity `10 mm`, unit weight `0.000018 N/mm³`,
`fm = 6 N/mm²`, `gammaM = 2`, `FC = 1.2`, and a wall self-weight factor of `1`. The section area is
`300000 mm²`, the wall self-weight is `16200 N`, `fd = 2.5 N/mm²`, `ea = 15 mm`, `e1 = 25 mm`, and
`lambda = 10` when `rho = 1`.

| Case                                                | Independent calculation                                                              | Expected result                                              |
| --------------------------------------------------- | ------------------------------------------------------------------------------------ | ------------------------------------------------------------ |
| Table node                                          | Table 4.5.III at `lambda = 10`, `m = 0.5`                                            | `Phi = 0.61`                                                 |
| Two-dimensional interpolation                       | At `lambda = 7.5`, `m = 0.25`: row values `0.84` and `0.735`                         | `Phi = 0.7875`                                               |
| Empty table cell                                    | At `lambda = 20`, `m = 1.5`                                                          | No Phi                                                       |
| End sections                                        | `m_top = 6(25)/300 = 0.5`; `m_bottom = 6(15)/300 = 0.3`; `N_bottom = 200000 + 16200` | `Phi_top = 0.61`; `Phi_bottom = 0.71`; `N_bottom = 216200 N` |
| Mid-height without lateral moment                   | `e2 = max(15, 25/2) = 15 mm`; `m2 = 0.3`                                             | `Phi_mid = 0.71`; `N_mid = 208100 N`                         |
| Top resistance without longitudinal eccentricity    | `0.61 × 1 × 2.5 × 300000`                                                            | `N_Rd,top = 457500 N`                                        |
| Bottom resistance without longitudinal eccentricity | `0.71 × 1 × 2.5 × 300000`                                                            | `N_Rd,bottom = 532500 N`                                     |
| Uniform transverse pressure                         | `p = 0.001 N/mm²`; `M_v = p l h²/8`                                                  | `M_v = 1125000 Nmm` at `1500 mm`                             |
| Direct moment location                              | `M_v = 1000000 Nmm` at `z = 2000 mm`; `N(z) = 200000 + 0.000018 × 300000 × 1000`     | `N(z) = 205400 N`                                            |
| Eligible transverse restraint                       | `h/a = 1`, so `rho = 1.5 - 1 = 0.5`; `lambda = 5`                                    | `Phi(e1) = 0.71`                                             |
| New-masonry strength basis                          | `fk = 6 N/mm²`, `gammaM = 2`, `FC = 1`                                               | `N_Rd,top = 549000 N`                                        |
| Table 4.5.II material factor                        | Execution class 2, category I unit, performance mortar                               | `gammaM = 2.5`                                               |

The software test uses an absolute tolerance of `1e-8` for exact table and force values and `1e-6`
for values serialized to six decimals. It additionally verifies signed longitudinal moments,
load-component eccentricities, N-mm/kN-m unit invariance, material failure versus unavailable
status, and model serialization round-trip.

The checked current corpus revision was `6bcac550ccd814f3c629f6ade13de3f2e78151fb`, with clean
`corpus` and `schemas` directories and schema `2.0.0-alpha.3` in the relevant NTC unit. The corpus
is an external audit resource and is absent from the library runtime.
