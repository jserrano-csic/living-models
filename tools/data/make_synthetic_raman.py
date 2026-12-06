"""Generate the synthetic data sets for the Raman cards of release 0.5.

Every data set here is synthetic. Each card marks it with `synthetic: true`.
The formulas repeat the card models, so a card's fit passes through its data at the stated truth.
Run: python3 tools/data/make_synthetic_raman.py
"""
import json
import math
import numpy as np
from scipy.special import erf

rng = np.random.default_rng(20261206)
out = {}
C = 0.0299792458   # speed of light in cm/ps
F = 24.54          # sqrt(N/m per amu) in rad/ps

# Isotopes: optical phonon at q = 0 of a Si chain, K = 112.16 N/m, noise 0.3 cm^-1.
K = 112.16
mu = np.array([27.9769, 28.0855, 28.9765, 29.9738]) / 2
nu = F * np.sqrt(2 * K / mu) / (2 * math.pi * C)
out["isotope"] = dict(x=np.round(mu, 4).tolist(), y=np.round(nu + rng.normal(0, 0.3, mu.size), 2).tolist(),
                      yerr=[0.3] * mu.size, truth=dict(K=K))

# Stress: z-polarized Si phonon under biaxial stress in the (001) plane, noise 0.15 cm^-1.
S11, S12, p, q, w0 = 7.68e-3, -2.14e-3, -1.43, -1.89, 520.7
sig = np.array([-1.5, -1.0, -0.5, 0.0, 0.5, 1.0, 1.5])
exx = (S11 + S12) * sig
ezz = 2 * S12 * sig
lz = p * ezz + q * 2 * exx
nz = w0 * np.sqrt(1 + lz)
out["stress"] = dict(x=sig.tolist(), y=np.round(nz + rng.normal(0, 0.15, sig.size), 2).tolist(),
                     yerr=[0.15] * sig.size, truth=dict(kind=1))

# Thermometry: suspended Si nanowire, d = 100 nm, L = 5 um, beam radius 0.5 um, T0 = 293 K.
# Temperature from the anti-Stokes/Stokes ratio of 20000 photons per point.
def dT_wire(P_mW, d_nm, L_um=5.0, w_um=0.5, absorb=0.6, kb=148.0, lam=250.0):
    kn = kb * d_nm / (d_nm + lam)
    area = math.pi * (d_nm * 1e-9) ** 2 / 4
    frac = erf(d_nm * 1e-3 / (math.sqrt(2) * w_um))
    return absorb * frac * P_mW * 1e-3 * L_um * 1e-6 / (4 * kn * area)

nuL, nuR = 1e7 / 532, 520.7
pref = ((nuL + nuR) / (nuL - nuR)) ** 3
P = np.array([0.0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.8, 1.0])
Ttrue = 293 + np.array([dT_wire(x, 100) for x in P])
R = pref * np.exp(-1.438777 * nuR / Ttrue)
nph = 20000
nas = rng.binomial(nph, R / (1 + R))
Test = 1.438777 * nuR / np.log(pref * (nph - nas) / nas)
Terr = Test**2 / (1.438777 * nuR) * np.sqrt(1 / nas + 1 / (nph - nas))
out["thermo"] = dict(x=P.tolist(), y=np.round(Test, 1).tolist(), yerr=np.round(Terr, 1).tolist(),
                     truth=dict(d=100, geom=1))

# TERS approach curve: R = 25 nm, g0 = 8, spot radius 300 nm, far-field rate 5 per ms, tip at x = 200 nm, 40 ms per point.
def ters_rate(d, Rt=25.0, g0=8.0, w=300.0, phi=5.0, x0=200.0):
    f_ff = 0.5 * (1 + erf(math.sqrt(2) * x0 / w))
    f_nf = 0.5 * (1 + erf(math.sqrt(2) * x0 / (Rt + d)))
    return phi * f_ff + phi * g0**4 * (Rt / w) ** 2 * (Rt / (Rt + d)) ** 10 * f_nf

d = np.array([0.5, 1, 2, 3, 5, 7, 10, 15, 20, 30])
lam = ters_rate(d) * 40
cnt = rng.poisson(lam)
out["ters"] = dict(x=d.tolist(), y=np.round(cnt / 40, 2).tolist(), yerr=np.round(np.sqrt(cnt) / 40, 2).tolist(),
                   truth=dict(R=25, g0=8))

# Phonon confinement: Raman spectrum of 4 nm silicon nanocrystals, normalized so that bulk silicon peaks at 1, noise 0.008.
A, B, G, a = 1.714e5, 1.0e5, 3.0, 0.5431
def spectrum(x, L, g=G / 2):
    qq = np.linspace(0, 1, 4001)
    wq = np.sqrt(A + B * np.cos(np.pi * qq / 2))
    wgt = qq**2 * np.exp(-qq**2 * (L / a) ** 2 / 4)
    s = np.trapezoid(wgt[None, :] / ((x[:, None] - wq[None, :]) ** 2 + g * g), qq, axis=1)
    return g * g * s / np.trapezoid(wgt, qq)

xs = np.arange(470.0, 529.0, 2.0)
ys = spectrum(xs, 4.0)
out["confinement"] = dict(x=xs.tolist(), y=np.round(ys + rng.normal(0, 0.008, xs.size), 3).tolist(),
                          yerr=[0.008] * xs.size, truth=dict(L=4.0, Gamma0=G))

# LO phonon-plasmon coupling in n-GaAs: upper mode L+, noise 3 cm^-1.
def lplus(logn, wTO=268.6, wLO=292.0, einf=10.9, ms=0.067):
    wp = 2.9949595e-7 * math.sqrt(10**logn / (einf * ms))
    s = wLO**2 + wp**2
    return math.sqrt((s + math.sqrt(s**2 - 4 * wp**2 * wTO**2)) / 2)

ln = np.array([16.5, 17.0, 17.3, 17.6, 17.9, 18.2, 18.5, 18.8])
lp = np.array([lplus(x) for x in ln])
out["lopc"] = dict(x=ln.tolist(), y=np.round(lp + rng.normal(0, 3, ln.size), 1).tolist(),
                   yerr=[3.0] * ln.size, truth=dict(material="GaAs"))

# Polarization: parallel polarizers on Si(001), peak 400 counts, Poisson noise.
th = np.arange(0, 181, 15)
lamp = 400 * np.sin(2 * np.radians(th)) ** 2
cnt = rng.poisson(lamp + 2)
out["polar"] = dict(x=th.tolist(), y=cnt.tolist(), yerr=np.round(np.sqrt(np.maximum(cnt, 1)), 1).tolist(),
                    truth=dict(N0=400, background=2))

print(json.dumps(out, indent=1))
