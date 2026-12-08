# Refined masonry out-of-plane kernel: numerical evidence

Status: partial implementation, validated only for the fixed-load equilibrium cases below. This is a
new mechanical implementation, separate from the NTC 2018 table check. It makes no normative
conformity claim.

## Independent section oracles

For `b = 1000 mm`, `t = 300 mm`, `E = 2000 N/mm²`, `fd = 6 N/mm²`, `N = 300000 N`:

| State                          | Independent calculation                                                        | Expected                                                         |
| ------------------------------ | ------------------------------------------------------------------------------ | ---------------------------------------------------------------- |
| Full contact, `M = 3e6 Nmm`    | `I = bt³/12 = 2.25e9 mm⁴`; `kappa = M/(EI)`; `sigma_max = N/(bt) + 6M/(bt²)`   | `kappa = 6.6666667e-7 mm⁻¹`; `sigma_max = 1.2 N/mm²`             |
| Partial contact, `M = 3e7 Nmm` | `e = M/N = 100 mm`; `c = 3(t/2-e)`; `sigma_max = 2N/(bc)`; `kappa = 2N/(Ebc²)` | `c = 150 mm`; `sigma_max = 4 N/mm²`; `kappa = 1.3333333e-5 mm⁻¹` |
| Compression limit              | `M = 3.6e7 Nmm` gives `c = 90 mm`, `sigma_max = 6.6666667 N/mm²`               | Limit exceeded                                                   |
| No compression zone            | `M = 4.5e7 Nmm` gives `e = t/2`                                                | Inadmissible                                                     |

## Independent beam-column oracle

For constant `N = 300000 N`, `h = 3000 mm`, zero top eccentricity, and uniform pressure
`p = 0.001 N/mm²`, the line load is `w = pb = 1 N/mm`. While the section remains fully compressed,
`EI = 4.5e12 Nmm²` and `k = sqrt(N/EI)`. The pinned-beam middle deflection is

`y(h/2) = w EI/N² [sec(kh/2)-1] - w h²/(8N)`.

The 64-segment numerical solution agrees within `0.001 mm`. The separate combined-action test checks
`M_first(h/2) = N e_top/2 + p b h²/8` and positive `N y(h/2)` amplification. Reversing both `e_top`
and `p` reverses displacement while preserving peak compression. The test file is
`tests/masonry-refined-out-of-plane-kernel.test.ts`.

The fixed-point iteration is not a limit-point or eigenvalue solver. Failure to converge is reported
as unavailable equilibrium, and extrapolated elastic stresses above `fd` are identified as a
compression-limit exceedance rather than an admissible material response.
