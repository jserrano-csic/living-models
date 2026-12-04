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

# --- Batch 2 ------------------------------------------------------------------
c_nm_fs = 299.792458

# Bowtie bonding-mode wavelength against gap: omega0 = 2.8 rad/fs, kappa = 450, noise 5 nm.
d = np.array([5, 6, 7, 8, 10, 12, 15, 20, 25, 30, 40], float)
lam = 2 * np.pi * c_nm_fs / np.sqrt(2.8**2 - 450 / d**3)
out["bowtie"] = dict(x=d.tolist(), y=np.round(lam + rng.normal(0, 5, d.size), 1).tolist(), yerr=[5.0] * d.size,
                     truth=dict(omega0=2.8, kappa=450))

# Detector SNR against mean photon number, with 10 % technical noise on top of shot noise.
mu = np.array([2, 5, 10, 15, 20, 30, 40, 50, 60], float)
snr = mu / np.sqrt(mu + (0.1 * mu) ** 2)   # technical noise grows in step with power
snr_obs = snr * (1 + rng.normal(0, 0.03, mu.size))
out["shot_noise"] = dict(x=mu.tolist(), y=np.round(snr_obs, 3).tolist(), yerr=np.round(0.03 * snr, 3).tolist(),
                         truth=dict(excess_fraction=0.1))

# Measured squeezing against total efficiency: r = 1.0, noise 0.2 dB.
eta = np.array([0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 0.95])
dB = 10 * np.log10(eta * np.exp(-2.0) + 1 - eta)
out["squeezing"] = dict(x=eta.tolist(), y=np.round(dB + rng.normal(0, 0.2, eta.size), 2).tolist(), yerr=[0.2] * eta.size,
                        truth=dict(r=1.0))

# Phase uncertainty against photons per trial: r = 0.5, 5 % scatter.
Nph = np.array([10, 20, 50, 100, 200, 400, 700, 1000], float)
dphi = np.exp(-0.5) / np.sqrt(Nph)
out["phase"] = dict(x=Nph.tolist(), y=np.round(dphi * (1 + rng.normal(0, 0.05, Nph.size)), 4).tolist(),
                    yerr=np.round(0.05 * dphi, 4).tolist(), truth=dict(r=0.5))

# ROC points of a biomarker assay: d' = 1.3, 100 cases and 100 controls per threshold.
from scipy.stats import norm
thr = np.array([2.5, 2.0, 1.5, 1.0, 0.5, 0.0, -0.5, -1.0])
fpr_true, tpr_true = 1 - norm.cdf(thr), 1 - norm.cdf(thr - 1.3)
fpr = rng.binomial(100, fpr_true) / 100
tpr = rng.binomial(100, tpr_true) / 100
out["roc"] = dict(x=fpr.tolist(), y=tpr.tolist(), yerr=np.round(np.sqrt(np.maximum(tpr * (1 - tpr), 0.01) / 100), 3).tolist(),
                  truth=dict(dprime=1.3))

# --- Batch 3 ------------------------------------------------------------------

# SERS hot spots: CV of the |E|^4 signal against gap spread, by Monte Carlo (g0 = 8 nm, c = 200 nm).
sg_list = np.array([0.25, 0.5, 0.75, 1.0, 1.5, 2.0, 2.5])
cv = []
for sg in sg_list:
    g = np.maximum(0.5, 8 + sg * rng.normal(size=20000))
    G = (1 + 200 / g) ** 4
    cv.append(G.std(ddof=1) / G.mean())
cv = np.array(cv)
out["sers"] = dict(x=sg_list.tolist(), y=np.round(cv * (1 + rng.normal(0, 0.04, cv.size)), 3).tolist(),
                   yerr=np.round(0.04 * cv, 3).tolist(), truth=dict(g0=8, c=200))

# Raman linewidth against temperature (Klemens model): Gamma0 = 1.3 cm-1, nu0 = 521 cm-1, noise 0.1 cm-1.
T = np.array([10, 50, 100, 150, 200, 300, 400, 500, 600, 700, 800], float)
Gam = 1.3 * (1 + 2 / (np.exp(1.438777 * 521 / (2 * T)) - 1))
out["linewidth"] = dict(x=T.tolist(), y=np.round(Gam + rng.normal(0, 0.1, T.size), 2).tolist(), yerr=[0.1] * T.size,
                        truth=dict(Gamma0=1.3, nu0=521))

# CARS signal against concentration at resonance: A = 1, background B = 2, 5 % noise.
n = np.array([0, 1, 2, 3, 4, 5, 6, 8, 10], float)
S = 2.0**2 + (1.0 * n) ** 2
out["cars"] = dict(x=n.tolist(), y=np.round(S * (1 + rng.normal(0, 0.05, n.size)), 2).tolist(), yerr=np.round(0.05 * S, 2).tolist(),
                   truth=dict(A=1, B=2))

# Cell survival against photon dose: N_d = 3 (units of 1e6 photons), 100 cells per dose.
dose = np.array([0, 0.5, 1, 2, 3, 4, 6, 8, 10], float)
surv = rng.binomial(100, np.exp(-dose / 3)) / 100
out["survival"] = dict(x=dose.tolist(), y=surv.tolist(), yerr=np.round(np.sqrt(np.maximum(surv * (1 - surv), 0.01) / 100), 3).tolist(),
                       truth=dict(Nd=3))

# Fano spectrum of the bright mode: wb = 2.5, gb = 0.3, wd = 2.45, gd = 0.02, g = 0.25, F = 1, 3 % noise.
w = np.round(np.arange(2.0, 3.01, 0.05), 2)
Db = 2.5**2 - w**2 - 1j * 0.3 * w
Dd = 2.45**2 - w**2 - 1j * 0.02 * w
Xb = 1 / (Db - 0.25**2 / Dd)
amp = np.abs(Xb)
out["fano"] = dict(x=w.tolist(), y=np.round(amp * (1 + rng.normal(0, 0.03, w.size)), 3).tolist(), yerr=np.round(0.03 * amp + 0.01, 3).tolist(),
                   truth=dict(wd=2.45, g=0.25))

# Optical phonon branch of a diatomic chain (IXS-like): K = 150 N/m, m1 = 28.09, m2 = 12.0 amu, noise 5 cm-1.
c_cm_ps = 0.0299792458
qa = np.linspace(0, np.pi, 9)
m1, m2, K = 28.09, 12.0, 150.0
sm = 1 / m1 + 1 / m2
w2 = K * (sm + np.sqrt(sm**2 - 4 * np.sin(qa / 2) ** 2 / (m1 * m2)))
nu = 24.54 * np.sqrt(w2) / (2 * np.pi * c_cm_ps)
out["phonon"] = dict(x=np.round(qa / np.pi, 3).tolist(), y=np.round(nu + rng.normal(0, 5, qa.size), 1).tolist(), yerr=[5.0] * qa.size,
                     truth=dict(K=K, m1=m1, m2=m2))

# Rabi oscillation: Omega = 2 pi x 0.5 per us, T1 = T2 = 8 us, 200 shots per point.
t = np.round(np.arange(0, 6.01, 0.25), 2)
P = 0.5 * (1 - np.exp(-t / 8) * np.cos(np.pi * t))
pe = rng.binomial(200, P) / 200
out["rabi"] = dict(x=t.tolist(), y=pe.tolist(), yerr=np.round(np.sqrt(np.maximum(pe * (1 - pe), 0.01) / 200), 3).tolist(),
                   truth=dict(Omega=np.pi, T=8))

# Particle tracking: rms distance in 2D against steps, step length 1.2, from 200 walkers each.
N = np.array([1, 5, 10, 20, 50, 100, 200, 400], float)
rms = []
for k in N.astype(int):
    xy = 1.2 * (2 * rng.binomial(k, 0.5, size=(200, 2)) - k)
    rms.append(np.sqrt((xy**2).sum(axis=1).mean()))
rms = np.array(rms)
out["walk"] = dict(x=N.tolist(), y=np.round(rms, 2).tolist(), yerr=np.round(rms / np.sqrt(2 * 200) , 2).tolist(),
                   truth=dict(l=1.2))

# Reference values for checks.
sens = 1 - norm.cdf(1.5 - 3); spec = norm.cdf(1.5)
out["ppv_check"] = sens * 0.01 / (sens * 0.01 + (1 - spec) * 0.99)
out["auc_d3"] = norm.cdf(3 / np.sqrt(2))

# Reference value for the SIR final-size check, from the Lambert W closed form.
from scipy.special import lambertw
R0 = 2.0
z = 1 + lambertw(-R0 * np.exp(-R0)).real / R0
out["final_size_R0_2"] = z

print(json.dumps(out, indent=1))
