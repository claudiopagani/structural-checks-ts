# Refined masonry wall capacity: bounded numerical validation

Scope: pinned Euler-Bernoulli wall, no-tension elastic-perfectly plastic compression with infinite
ductility, fixed signed wind, fixed factored self-weight, and scaled eccentric top compression. This
evidence validates the listed software-level cases, not regulatory conformity or all research-paper
examples.

## Independent benchmarks

| Benchmark                                                                                      | Independent value                                                                                 | Computed criterion                                                |
| ---------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------- |
| Centered elastic wall, `E=2000 N/mm²`, `b=1000 mm`, `t=300 mm`, `H=3000 mm`, no wind or weight | Euler `N_cr = pi² Ebt³/(12H²) = 4.934802 MN`                                                      | 16-element upper capacity differs by less than `0.01%`            |
| Stocky centered wall, `H=500 mm`, `fd=6 N/mm²`                                                 | `A fd = 1.800000 MN`                                                                              | Upper capacity differs by less than `100 N`                       |
| Full-contact wall with `N=300 kN`, `p=0.001 N/mm²`, no weight                                  | Closed-form mid-height deflection in `evidence/refined-masonry-out-of-plane-kernel-validation.md` | Eight-element result differs by less than `0.00001 mm`            |
| Centered wall with total self-weight `G=300 kN`                                                | Sine Rayleigh upper bound `N_cr <= pi² EI/H² - G/2`                                               | 16-element critical top load is below the bound and within `0.1%` |
| Section with `N=300 kN`, `b=1000 mm`, `t=300 mm`, `fd=6 N/mm²`                                 | Perfect-plastic moment bound `M_R = Nt(1-N/(A fd))/2 = 37.5 MNmm`                                 | Exact section integration and independent fine-fiber quadrature   |

## Mesh sensitivity under combined actions

For `H=3000 mm`, `b=1000 mm`, `t=300 mm`, `E=2000 N/mm²`, `fd=6 N/mm²`, `N_top,Ed=200 kN`,
`e_top=10 mm`, `p=0.001 N/mm²`, and `gamma_d=0.000018 N/mm³`:

| Elements | Upper stable top force | Lower stable top force |
| -------: | ---------------------: | ---------------------: |
|        4 |            1,579,221 N |                3,244 N |
|        8 |            1,579,158 N |                2,638 N |
|       16 |            1,579,158 N |                2,324 N |
|       24 |            1,579,159 N |                2,226 N |

The upper bound is nearly mesh independent in this case; the small lower bound converges more
slowly. The reported search force tolerance is `100 N`. A lower-bound result near the design load
therefore warrants mesh refinement and review of the remaining discretization error.

## Research-paper comparison still open

The relevant research sources are
[De Falco and Lucchesi (2002), Part I](https://www.academia.edu/5188293/Stability_of_columns_with_no_tension_strength_and_bounded_compressive_strength_and_deformability_Part_I_large_eccentricity),
[De Falco and Lucchesi (2003)](https://doi.org/10.1142/S0219455403000823), and
[De Falco and Lucchesi (2007)](https://flore.unifi.it/handle/2158/212170).

De Falco and Lucchesi (2002) report example collapse loads for an eccentrically loaded member with
`H=5 m`, square `0.4 m` section, `E=6000 MPa`, and compression limit `6 MPa`. Their load is applied
at both end sections according to the paper's specific boundary construction. A direct numerical
substitution into this pinned-wall model does not reproduce the published loads. The paper's full
boundary conditions, slenderness convention and limit definition must be reconstructed before it can
be accepted as an independent benchmark. No scientific parity is claimed here.

The 2003 and 2007 article examples have likewise not yet been reproduced. The applied loading and
end restraints must be matched before numerical comparison. This gap limits the research-model
validation scope even though the independent Euler, section, wind and weight checks pass.
