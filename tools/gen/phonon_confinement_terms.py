"""Print the expressions of the phonon-confinement card (cards/phonon-confinement.yaml).

Model: Campbell-Fauchet weights |C(q)|^2 = exp(-q^2 L^2 / 4) (q in units of 2*pi/a, L in units of a),
summed over a sphere in q (weight q^2), with Lorentzian lines of half width g = Gamma/2.
The dispersion omega(q)^2 = A + B cos(pi q / 2) gives 521 cm^-1 at Gamma and 414 cm^-1 at X.
The q range [0, 1] splits into N segments at q = (j/N)^2. On each segment omega is taken as linear in q
and the weight as constant, so the Lorentzian integrates exactly to a difference of arctangents.
Run: python3 tools/gen/phonon_confinement_terms.py
"""
import math

A, B, N = 1.714e5, 1.0e5, 40
q = [(j / N) ** 2 for j in range(N + 1)]
om = [math.sqrt(A + B * math.cos(math.pi * x / 2)) for x in q]
seg = []
for j in range(N):
    qm = (q[j] + q[j + 1]) / 2
    dq = q[j + 1] - q[j]
    dom = om[j] - om[j + 1]
    seg.append(dict(a=dq * qm**2 / dom, b=qm**2 / 4, hi=om[j], lo=om[j + 1], dom=dom, mid=(om[j] + om[j + 1]) / 2))

def fmt(v):
    return f"{v:.6g}"

where = {}
for j, s in enumerate(seg):
    where[f"_c{j}"] = f"{fmt(s['a'])}*exp(-{fmt(s['b'])}*La^2)"
where["_area"] = " + ".join(f"_c{j}*{fmt(s['dom'])}" for j, s in enumerate(seg))
where["nu_mean"] = "(" + " + ".join(f"_c{j}*{fmt(s['dom']*s['mid'])}" for j, s in enumerate(seg)) + ")/_area"

def spectrum(var, gam):
    terms = " + ".join(f"_c{j}*(atan(({var} - {fmt(s['lo'])})/{gam}) - atan(({var} - {fmt(s['hi'])})/{gam}))" for j, s in enumerate(seg))
    return f"{gam}*({terms})/_area"

def slope(var, gam):
    return " + ".join(f"_c{j}*(1/(1 + (({var} - {fmt(s['lo'])})/{gam})^2) - 1/(1 + (({var} - {fmt(s['hi'])})/{gam})^2))" for j, s in enumerate(seg))

if __name__ == "__main__":
    for k, v in where.items():
        print(f'    {k}: "{v}"')
    print("SPECTRUM:", spectrum("nu", "g"))
    print("SLOPE:", slope("z", "g"))

def inline_weight(j):
    s = seg[j]
    return f"{fmt(s['a'])}*exp(-{fmt(s['b'])}*(L/0.5431)^2)"

def slope_inline(var, gam):
    return " + ".join(f"{inline_weight(j)}*(1/(1 + (({var} - {fmt(s['lo'])})/{gam})^2) - 1/(1 + (({var} - {fmt(s['hi'])})/{gam})^2))" for j, s in enumerate(seg))

def mean_inline():
    num = " + ".join(f"{inline_weight(j)}*{fmt(s['dom']*s['mid'])}" for j, s in enumerate(seg))
    den = " + ".join(f"{inline_weight(j)}*{fmt(s['dom'])}" for j, s in enumerate(seg))
    return f"({num})/({den})"
