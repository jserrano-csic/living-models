"""Generate the synthetic demonstration data sets shipped with the example cards.

Every data set here is synthetic. Each card marks it with `synthetic: true`.
Run: python3 tools/data/make_synthetic.py
"""
import json
import numpy as np
from scipy.integrate import solve_ivp

rng = np.random.default_rng(20261203)
out = {}

# Damped oscillator: m=1 kg, k=14 N/m, b=0.6 kg/s, x0=0.7 m, noise 0.02 m.
m, k, b, x0 = 1.0, 14.0, 0.6, 0.7
g = b / (2 * m); wd = np.sqrt(k / m - g**2)
t = np.round(np.arange(0, 8.01, 0.25), 3)
x = x0 * np.exp(-g * t) * (np.cos(wd * t) + g / wd * np.sin(wd * t))
out["oscillator"] = dict(x=t.tolist(), y=np.round(x + rng.normal(0, 0.02, t.size), 4).tolist(),
                         yerr=[0.02] * t.size, truth=dict(m=m, k=k, b=b, x0=x0))

# Michaelis-Menten initial rates: kcat=1.5 1/s, E0=20, Km=200 molecules, 5 % noise.
kcat, E0, Km = 1.5, 20, 200.0
S = np.array([10, 25, 50, 75, 100, 150, 200, 300, 400, 500], float)
v = kcat * E0 * S / (Km + S)
err = 0.05 * v + 0.3
out["michaelis_menten"] = dict(x=S.tolist(), y=np.round(v + rng.normal(0, err), 3).tolist(),
                               yerr=np.round(err, 3).tolist(), truth=dict(kcat=kcat, E0=E0, Km=Km))

# SIR active cases: beta=0.35 1/day, gamma=0.12 1/day, N=300, I0=3, Poisson counts.
beta, gamma, N, I0 = 0.35, 0.12, 300, 3
def f(_t, y):
    s, i, r = y
    return [-beta * s * i / N, beta * s * i / N - gamma * i, gamma * i]
days = np.arange(0, 101, 5)
sol = solve_ivp(f, (0, 100), [N - I0, I0, 0], t_eval=days, rtol=1e-9, atol=1e-9)
counts = rng.poisson(sol.y[1])
out["sir"] = dict(x=days.tolist(), y=counts.tolist(), yerr=np.sqrt(np.maximum(counts, 1)).round(2).tolist(),
                  truth=dict(beta=beta, gamma=gamma, N=N, I0=I0))

# Radioactive decay (template card): lambda=0.25 1/s, N0=200, binomial survival counts.
t = np.arange(0, 17, 2)
n = rng.binomial(200, np.exp(-0.25 * t))
out["decay"] = dict(x=t.tolist(), y=n.tolist(), yerr=np.sqrt(np.maximum(n, 1)).round(1).tolist(),
                    truth=dict(lam=0.25, N0=200))

# --- Batch 1: cards for plasmon-enhanced quantum Raman sensing ---------------

# Biomarker binding isotherm: K_D = 80 molecules, fraction bound, noise 0.03.
A = np.array([0, 10, 25, 50, 80, 120, 200, 300, 400, 500], float)
theta = A / (80 + A)
out["binding"] = dict(x=A.tolist(), y=np.round(theta + rng.normal(0, 0.03, A.size), 3).tolist(),
                      yerr=[0.03] * A.size, truth=dict(KD=80))

# Plasmon amplitude spectrum: omega0 = 2.45 rad/fs, gamma = 0.14 1/fs, F = 1, 3 % noise.
w = np.round(np.arange(1.6, 3.41, 0.1), 2)
amp = 1 / np.sqrt((2.45**2 - w**2) ** 2 + (0.14 * w) ** 2)
err = 0.03 * amp + 0.02
out["plasmon"] = dict(x=w.tolist(), y=np.round(amp + rng.normal(0, err), 3).tolist(),
                      yerr=np.round(err, 3).tolist(), truth=dict(omega0=2.45, gamma=0.14))

# Time-resolved emission: tau = 0.2 ns, 1000 counts at t = 0, Poisson noise, normalized.
t = np.round(np.arange(0, 1.01, 0.05), 2)
n = rng.poisson(1000 * np.exp(-t / 0.2))
out["purcell"] = dict(x=t.tolist(), y=(n / 1000).round(4).tolist(),
                      yerr=(np.sqrt(np.maximum(n, 1)) / 1000).round(4).tolist(), truth=dict(tau_ns=0.2))

# Raman event rate against Stokes photons in focus: k = 0.012, P = 2, N = 50, gv = 20, 10 s counts.
nS = np.array([0, 2, 4, 6, 8, 10, 12, 16, 20], float)
k, P, N, gv = 0.012, 2.0, 50, 20.0
rate = k * P * (1 + nS) * N * gv / (gv + k * P * (1 + nS))
c = rng.poisson(rate * 10)
out["raman"] = dict(x=nS.tolist(), y=(c / 10).round(2).tolist(),
                    yerr=(np.sqrt(np.maximum(c, 1)) / 10).round(2).tolist(), truth=dict(k=k))

# Reference value for the SIR final-size check, from the Lambert W closed form.
from scipy.special import lambertw
R0 = 2.0
z = 1 + lambertw(-R0 * np.exp(-R0)).real / R0
out["final_size_R0_2"] = z

print(json.dumps(out, indent=1))
