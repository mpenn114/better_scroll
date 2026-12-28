"""Posterior: three exact Bayesian inference rounds a day.

Every family returns the round's text plus `params`, which validate.py uses to
re-check the answer by forward simulation, and (for intervals) `dist` with
`ppf`/`pdf`. All priors are proper and fully stated in the prompt.
"""
import datetime as dt
import math

import numpy as np
from scipy import stats
from scipy.integrate import quad
from scipy.special import betaln, comb

from .rng import rng_for

ASK_I = r" Give a central 80% credible interval for "


def num(x, dp=2):
    s = f"{x:.{dp}f}"
    return s.rstrip("0").rstrip(".") if "." in s else s


def listing(xs):
    return ", ".join(num(x) for x in xs)


def interval(prompt, data, label, dist, explain, natural, params):
    return {"type": "interval", "prompt": prompt, "data": data, "dataLabel": label, "dist": dist,
            "explain": explain, "natural": natural, "params": params}


def probability(prompt, data, label, answer, explain, params):
    return {"type": "probability", "prompt": prompt, "data": data, "dataLabel": label,
            "answer": float(answer), "explain": explain, "params": params}


class Grid:
    """Posterior known up to a constant, integrated on a fine grid."""

    def __init__(self, x, logp):
        p = np.exp(logp - logp.max())
        cdf = np.concatenate([[0], np.cumsum((p[1:] + p[:-1]) / 2 * np.diff(x))])
        self.x, self.p, self.c = x, p / cdf[-1], cdf / cdf[-1]

    def ppf(self, q):
        return np.interp(q, self.c, self.x)

    def pdf(self, t):
        return np.interp(t, self.x, self.p, left=0, right=0)


# ---------------------------------------------------------------- intervals

def beta_binomial(r):
    a, b = r.choice([(2, 2), (2, 5), (3, 3), (1, 1), (4, 6), (5, 2)])
    who, what, unit, p0 = r.choice([
        ("An Oakhaven CC opener", "the chance she passes fifty in an innings", "innings", 0.3),
        ("A Marlsby Town midfielder", "his penalty conversion probability", "penalties", 0.75),
        ("A club chess player", "her probability of winning with White", "games", 0.45),
        ("A seed merchant's new batch", "the germination probability", "seeds", 0.6)])
    n = r.randint(12, 45)
    k = sum(r.random() < p0 for _ in range(n))
    A, B = a + k, b + n - k
    m = A / (A + B)
    sd = math.sqrt(m * (1 - m) / (A + B + 1))
    prior = rf"$\theta\sim\mathrm{{Beta}}({a},{b})$"
    text = r.choice([
        rf"{who} is under scrutiny: let $\theta$ be {what}, with prior {prior}. From ${n}$ independent {unit} "
        rf"come ${k}$ successes.",
        rf"{who}: ${k}$ successes in ${n}$ independent {unit}. Write $\theta$ for {what} and take {prior} "
        rf"beforehand.",
        rf"Your prior for $\theta$, {what} ({who.lower() if who.startswith('A ') else who}), is {prior}. "
        rf"You then see ${n}$ independent {unit} with ${k}$ successes."])
    return interval(
        text + ASK_I + r"$\theta$.",
        [k, n], f"successes, {unit}", stats.beta(A, B),
        rf"Conjugacy gives $\theta\mid y\sim\mathrm{{Beta}}({A},{B})$ with mean ${m:.3f}$ and sd ${sd:.3f}$. "
        rf"A quick 80% interval is mean $\pm 1.28$ sd. The prior acts like ${a + b}$ pseudo-observations.",
        (0, 1), {"a": a, "b": b, "k": k, "n": n})


def gamma_poisson(r):
    a, b = r.choice([(2, 1), (3, 2), (6, 4), (4, 2)])
    what, unit = r.choice([("Goals per match scored by Thornquist Rovers", "matches"),
                           ("Wickets per spell taken by a young seamer", "spells"),
                           ("Counts per minute from a weak source in an unnamed lab", "minutes")])
    lam, n = r.uniform(0.9, 3.0), r.randint(5, 12)
    y = [int(v) for v in np.random.default_rng(r.getrandbits(32)).poisson(lam, n)]
    A, B = a + sum(y), b + n
    prior = rf"$\lambda\sim\mathrm{{Gamma}}({a},{b})$ (shape, rate)"
    text = r.choice([
        rf"{what} are i.i.d. $\mathrm{{Poisson}}(\lambda)$, with {prior}. The {n} observed counts are "
        rf"${listing(y)}$.",
        rf"{what} were ${listing(y)}$. Model them as i.i.d. $\mathrm{{Poisson}}(\lambda)$ with prior {prior}.",
        rf"Take {prior} as your prior for a Poisson rate. {what} are independent draws at that rate, and you "
        rf"record ${listing(y)}$."])
    return interval(
        text + ASK_I + r"$\lambda$.",
        y, f"counts over {n} {unit}", stats.gamma(A, scale=1 / B),
        rf"$\lambda\mid y\sim\mathrm{{Gamma}}({a}+\sum y_i,\,{b}+n)=\mathrm{{Gamma}}({A},{B})$: mean ${A / B:.2f}$, "
        rf"sd $\sqrt{{{A}}}/{B}={math.sqrt(A) / B:.2f}$. The slight right skew shifts both ends up a touch from "
        rf"mean $\pm1.28$ sd.",
        (0, None), {"a": a, "b": b, "y": y})


def normal_known(r):
    what, unit, m0, s0, sig = r.choice([
        ("the true length (mm) of a machined rod", "mm", 50, 4, 6),
        ("a quick bowler's true mean speed (mph)", "mph", 82, 6, 4),
        ("a junior chess player's underlying performance rating", "rating points", 1800, 100, 200),
        ("the resistance (ohms) of a component on an unnamed lab's bench", "ohms", 100, 5, 4)])
    n = r.choice([3, 4, 5, 8, 9])
    truth = r.gauss(m0, s0)
    y = [round(r.gauss(truth, sig)) for _ in range(n)]
    prec = 1 / s0**2 + n / sig**2
    v = 1 / prec
    ybar = sum(y) / n
    w = (n / sig**2) / prec
    m = m0 + w * (ybar - m0)
    prior = rf"$\mu\sim N({m0},{s0}^2)$"
    text = r.choice([
        rf"Let $\mu$ be {what}, with prior {prior}. Measurements are independent $N(\mu,{sig}^2)$; you observe "
        rf"${listing(y)}$.",
        rf"You want $\mu$, {what}. Readings ${listing(y)}$ come in, each independently $N(\mu,{sig}^2)$, and "
        rf"beforehand you believed {prior}.",
        rf"Prior {prior} for $\mu$, {what}. Each observation adds independent $N(0,{sig}^2)$ noise, giving "
        rf"${listing(y)}$."])
    return interval(
        text + ASK_I + r"$\mu$.",
        y, f"measurements ({unit})", stats.norm(m, math.sqrt(v)),
        rf"Precisions add: $v^{{-1}}={s0}^{{-2}}+{n}/{sig}^2$. The data weight is $w={w:.2f}$, so "
        rf"$E[\mu\mid y]=m_0+w(\bar y-m_0)={m:.2f}$ with sd ${math.sqrt(v):.2f}$. Interval: mean $\pm1.28$ sd.",
        (None, None), {"m0": m0, "s0": s0, "sig": sig, "y": y})


def normal_unknown(r):
    what, m0, scale = r.choice([("the mean change in reaction time (ms) after a night shift", 0, 20),
                                ("the mean yield (g) of a synthesis", 40, 6),
                                ("Oakhaven CC's mean first-innings total (runs)", 240, 40)])
    k0, a0 = 1, 2
    b0 = scale**2  # prior mean of sigma^2 is b0/(a0-1)
    n = r.randint(4, 7)
    truth = r.gauss(m0, scale)
    y = [round(r.gauss(truth, scale)) for _ in range(n)]
    ybar = sum(y) / n
    ss = sum((v - ybar) ** 2 for v in y)
    kn, an = k0 + n, a0 + n / 2
    mn = (k0 * m0 + n * ybar) / kn
    bn = b0 + ss / 2 + k0 * n * (ybar - m0) ** 2 / (2 * kn)
    sc = math.sqrt(bn / (an * kn))
    model = (rf"$\sigma^2\sim\mathrm{{InvGamma}}({a0},{b0})$ (shape, scale) and "
             rf"$\mu\mid\sigma^2\sim N({m0},\sigma^2/{k0})$")
    text = r.choice([
        rf"Let $\mu$ be {what}. Data are i.i.d. $N(\mu,\sigma^2)$ with both unknown: {model}. You observe "
        rf"${listing(y)}$.",
        rf"You observe ${listing(y)}$, i.i.d. $N(\mu,\sigma^2)$, where $\mu$ is {what}. Neither parameter is "
        rf"known; a priori {model}.",
        rf"A small study of $\mu$, {what}, returns ${listing(y)}$. Assume $N(\mu,\sigma^2)$ sampling with "
        rf"prior {model}."])
    return interval(
        text + ASK_I + r"$\mu$.",
        y, "observations", stats.t(2 * an, loc=mn, scale=sc),
        rf"Normal-inverse-gamma update: $\kappa_n={kn}$, $\alpha_n={num(an)}$, $m_n={mn:.2f}$, "
        rf"$\beta_n=\beta_0+\tfrac12\sum(y_i-\bar y)^2+\frac{{\kappa_0 n(\bar y-m_0)^2}}{{2\kappa_n}}={bn:.1f}$. "
        rf"Then $\mu\mid y\sim t_{{{num(2 * an)}}}(m_n,\,\beta_n/(\alpha_n\kappa_n))$ with scale ${sc:.2f}$.",
        (None, None), {"m0": m0, "k0": k0, "a0": a0, "b0": b0, "y": y})


def uniform_pareto(r):
    what, unit, xm, theta, label = r.choice([
        ("the longest possible wait (minutes) for a shuttle to the ground", "minutes", 10, 28, "waits"),
        ("the unknown length (cm) of a sealed detector tube", "cm", 100, 240, "hit positions"),
        ("the maximum delay (ms) added by a lab's ageing relay", "ms", 5, 17, "delays")])
    alpha = r.choice([1, 2, 3])
    n = r.randint(4, 8)
    y = [round(r.uniform(0, theta), 1) for _ in range(n)]
    m, A = max(xm, *y), alpha + n
    prior = rf"$p(\theta)\propto\theta^{{-{alpha + 1}}}$ on $\theta\ge {xm}$"
    text = r.choice([
        rf"Observations are i.i.d. $U(0,\theta)$, where $\theta$ is {what}. The prior is Pareto with {prior}. "
        rf"You observe ${listing(y)}$.",
        rf"Let $\theta$ be {what}, with Pareto prior {prior}. Independent $U(0,\theta)$ readings give "
        rf"${listing(y)}$.",
        rf"You record ${listing(y)}$, each uniform on $(0,\theta)$ and independent. Here $\theta$ is {what}, "
        rf"and a priori {prior} (Pareto)."])
    return interval(
        text + ASK_I + r"$\theta$.",
        y, label, stats.pareto(A, scale=m),
        rf"The posterior is Pareto with minimum $M=\max({xm},\max y_i)={num(m)}$ and index $\alpha+n={A}$, so the "
        rf"quantile is $q_p=M(1-p)^{{-1/{A}}}$: $q_{{0.1}}\approx M(1+{0.105 / A:.4f})$, "
        rf"$q_{{0.9}}\approx {10 ** (1 / A):.3f}\,M$. The density peaks at $M$ and the uncertainty is "
        rf"$O(1/n)$, not $O(1/\sqrt n)$.",
        (0, None), {"alpha": alpha, "xm": xm, "y": y})


def exp_censored(r):
    a, b = r.choice([(2, 200), (3, 300), (2, 100)])
    thing = r.choice(["LED drivers", "floodlight bulbs", "pump seals"])
    n, stop = r.randint(8, 14), r.choice([80, 100, 150])
    mean = r.uniform(70, 220)
    raw = [max(1, round(r.expovariate(1 / mean))) for _ in range(n)]
    fails = sorted(t for t in raw if t < stop)
    cens = n - len(fails)
    exposure = sum(fails) + cens * stop
    A, B = a + len(fails), b + exposure
    model = (rf"$\mathrm{{Exp}}(\lambda)$ lifetimes (hours), with $\lambda\sim\mathrm{{Gamma}}({a},{b})$ "
             rf"(shape, rate)")
    seen = rf"Failures occur at ${listing(fails)}$" if fails else "None fail"
    text = r.choice([
        rf"A batch of {thing} have i.i.d. {model}. {n} are tested for {stop} hours. {seen}; the other ${cens}$ are "
        rf"still working at {stop} hours.",
        rf"A workshop runs {n} {thing} for {stop} hours. {seen}, and ${cens}$ survive the test. Assume i.i.d. "
        rf"{model}.",
        rf"Reliability check on {thing}: assume i.i.d. {model}. Of {n} units on test for {stop} hours, ${cens}$ are "
        rf"still going at the end. {seen}."])
    return interval(
        text + ASK_I + r"the rate per 1000 hours, $1000\lambda$.",
        fails, f"failure times in hours ({cens} censored at {stop})", stats.gamma(A, scale=1000 / B),
        rf"Censored units contribute $e^{{-\lambda t}}$ only, so the likelihood is $\lambda^{{d}}e^{{-\lambda T}}$ "
        rf"with $d={len(fails)}$ failures and total time on test $T={exposure}$. Hence "
        rf"$\lambda\mid y\sim\mathrm{{Gamma}}({A},{B})$ and $1000\lambda$ has mean ${1000 * A / B:.2f}$, relative "
        rf"sd $1/\sqrt{{{A}}}$.",
        (0, None), {"a": a, "b": b, "fails": fails, "cens": cens, "stop": stop})


def hierarchical(r):
    J = 4
    m0, s0, tau, sig, what = r.choice([
        (35, 8, 6, 12, "season batting averages of four Oakhaven CC batters"),
        (100, 10, 5, 10, "yields reported by four unnamed labs"),
        (50, 6, 5, 8, "possession percentages of four lower-league sides")])
    mu = r.gauss(m0, s0 / 2)
    y = [round(r.gauss(r.gauss(mu, tau), sig)) for _ in range(J)]
    target = max(range(J), key=lambda i: abs(y[i] - sum(y) / J))
    # marginalise theta: y_j | mu ~ N(mu, tau^2 + sig^2)
    s2 = tau**2 + sig**2
    vmu = 1 / (1 / s0**2 + J / s2)
    mmu = vmu * (m0 / s0**2 + sum(y) / s2)
    B = sig**2 / s2
    m = (1 - B) * y[target] + B * mmu
    v = (1 - B) * sig**2 + B**2 * vmu
    model = (rf"$y_j\sim N(\theta_j,{sig}^2)$, with $\theta_j\sim N(\mu,{tau}^2)$ independently and "
             rf"$\mu\sim N({m0},{s0}^2)$")
    text = r.choice([
        rf"The {what} are $y=({listing(y)})$, modelled as {model}.",
        rf"Four groups, one hierarchy: the {what} follow {model}. You observe $y=({listing(y)})$.",
        rf"Model the {what} as {model}. The values come in as $y=({listing(y)})$."])
    return interval(
        text + ASK_I + rf"$\theta_{{{target + 1}}}$.",
        y, "observed group values", stats.norm(m, math.sqrt(v)),
        rf"Shrinkage factor $B=\sigma^2/(\sigma^2+\tau^2)={B:.2f}$. Using $y_j\mid\mu\sim N(\mu,\sigma^2+\tau^2)$, "
        rf"$\mu\mid y$ has mean ${mmu:.2f}$ and variance ${vmu:.2f}$. Then "
        rf"$E[\theta_j\mid y]=(1-B)y_j+B\,E[\mu\mid y]={m:.2f}$ and "
        rf"$\mathrm{{Var}}=(1-B)\sigma^2+B^2\mathrm{{Var}}(\mu\mid y)={v:.2f}$.",
        (None, None), {"m0": m0, "s0": s0, "tau": tau, "sig": sig, "y": y, "j": target})


def order_stat(r):
    a, b = r.choice([(2, 2), (3, 3), (2, 4)])
    n = r.randint(6, 12)
    k = r.randint(2, 4)
    lam = r.uniform(0.4, 1.6)
    times = sorted(r.expovariate(lam) for _ in range(n))
    t = max(0.05, round(times[k - 1], 2))
    x = np.linspace(1e-6, (a + k + 14) / ((n - k + 1) * t + b), 60001)
    logp = (a - 1) * np.log(x) - b * x + (k - 1) * np.log(-np.expm1(-x * t)) - x * t * (n - k + 1) + np.log(x)
    model = (rf"$\mathrm{{Exp}}(\lambda)$ time (hours), with $\lambda\sim\mathrm{{Gamma}}({a},{b})$ "
             rf"(shape, rate)")
    thing, event = r.choice([("unstable nuclei in a trap each decay", "decay"),
                             ("identical fuses on a test rig each blow", "blow-out"),
                             ("tagged molecules each bleach", "bleaching")])
    text = r.choice([
        rf"${n}$ {thing} after an independent {model}. All that was noted is that {event} number ${k}$ (in time "
        rf"order) happened at $t={num(t)}$.",
        rf"A logbook says only: {event} no. ${k}$ at $t={num(t)}$. There were ${n}$ {thing.replace(' each', ',')} "
        rf"each after an independent {model}.",
        rf"You watch ${n}$ items: {thing} after an independent {model}. The one time you wrote down is "
        rf"$t={num(t)}$, for {event} number ${k}$."])
    return interval(
        text + ASK_I + r"$\lambda$.",
        [t], f"time of decay {k} of {n}", Grid(x, logp),
        rf"The order statistic gives $L(\lambda)\propto\lambda(1-e^{{-\lambda t}})^{{{k - 1}}}"
        rf"e^{{-{n - k + 1}\lambda t}}$. For small $\lambda t$, $(1-e^{{-\lambda t}})\approx\lambda t$, so the posterior "
        rf"is roughly $\mathrm{{Gamma}}({a + k},\,{b}+t({n - k + 1}+{num((k - 1) / 2)}))$.",
        (0, None), {"a": a, "b": b, "n": n, "k": k, "t": t})


def beta_past(r):
    who, unit, p = r.choice([("A goalkeeper's penalty-save probability", "penalties", 0.25),
                             ("A batter's probability of reaching double figures", "innings", 0.65),
                             ("A player's probability of holding a draw with Black", "games", 0.5)])
    n0, n = 2 * r.randint(10, 25), r.randint(6, 18)
    k0 = 2 * round(n0 * p / 2)
    k = sum(r.random() < p for _ in range(n))
    a, b = 1 + k0 // 2, 1 + (n0 - k0) // 2
    A, B = a + k, b + n - k
    past = rf"${k0}$ successes in ${n0}$ {unit} last season"
    now = rf"${k}$ in ${n}$ {unit} this season"
    text = r.choice([
        rf"{who} is $\theta$. Your prior is a $U(0,1)$ updated by {past}, with that old likelihood raised to the "
        rf"power $\tfrac12$. Then come {now} (independent trials).",
        rf"{who}, $\theta$: last season gave {past}, which you count at half weight (power prior on a $U(0,1)$ "
        rf"base). This season: {now}, independent trials.",
        rf"Call $\theta$ this quantity: {who[0].lower() + who[1:]}. Trials are independent. Start from $U(0,1)$, "
        rf"add {past} discounted to half weight, then observe {now}."])
    return interval(
        text + ASK_I + r"$\theta$.",
        [k0, n0, k, n], "last season successes, trials; this season", stats.beta(A, B),
        rf"Half-weighting turns last season into $\mathrm{{Beta}}({a},{b})$, so "
        rf"$\theta\mid y\sim\mathrm{{Beta}}({A},{B})$ with mean ${A / (A + B):.3f}$. The discount widens the "
        rf"interval relative to pooling all the data.",
        (0, 1), {"a": a, "b": b, "k": k, "n": n})


# ---------------------------------------------------------------- probabilities

def two_sample(r):
    what, unit = r.choice([("the conversion probabilities of two strikers", "shots"),
                           ("the win probabilities of two chess openings in a club database", "games"),
                           ("the cure probabilities of two treatments in a small trial", "patients")])
    n1, n2 = r.randint(10, 40), r.randint(10, 40)
    base = r.uniform(0.25, 0.65)
    k1 = sum(r.random() < base + 0.08 for _ in range(n1))
    k2 = sum(r.random() < base for _ in range(n2))
    A, B, C, D = 1 + k1, 1 + n1 - k1, 1 + k2, 1 + n2 - k2
    ans = quad(lambda p: stats.beta.pdf(p, A, B) * stats.beta.cdf(p, C, D), 0, 1, epsabs=1e-12, limit=200)[0]
    m1, m2 = A / (A + B), C / (C + D)
    v = m1 * (1 - m1) / (A + B + 1) + m2 * (1 - m2) / (C + D + 1)
    text = r.choice([
        rf"Compare {what}, $p_1$ and $p_2$, with independent $U(0,1)$ priors. The first has ${k1}$ successes from "
        rf"${n1}$ {unit}; the second ${k2}$ from ${n2}$.",
        rf"Let $p_1,p_2$ be {what}, a priori independent and uniform on $(0,1)$. Results: ${k1}/{n1}$ and "
        rf"${k2}/{n2}$ successful {unit}.",
        rf"${k1}$ of ${n1}$ versus ${k2}$ of ${n2}$: successful {unit} for {what} $p_1,p_2$. Priors are "
        rf"independent $U(0,1)$."])
    return probability(
        text + r" What is $P(p_1>p_2\mid\text{data})$?",
        [k1, n1, k2, n2], "successes and trials for 1, then 2", ans,
        rf"Posteriors are $\mathrm{{Beta}}({A},{B})$ and $\mathrm{{Beta}}({C},{D})$. Normal approximation: "
        rf"$\Phi\!\left((\mu_1-\mu_2)/\sqrt{{v_1+v_2}}\right)=\Phi({(m1 - m2) / math.sqrt(v):.2f})$. "
        rf"The exact value is ${ans:.3f}$.",
        {"k1": k1, "n1": n1, "k2": k2, "n2": n2})


def bayes_factor(r):
    p0, what = r.choice([(0.5, "an old match-day coin lands heads"),
                         (0.5, "White wins a decisive blitz game between two evenly rated players"),
                         (0.25, "a seedling from a certain cross shows the recessive trait")])
    pi0 = r.choice([0.5, 0.5, 0.8])
    n = r.choice([20, 40, 50, 100, 200])
    k = round(n * p0 + r.choice([-1, 1]) * r.uniform(0.3, 2.6) * math.sqrt(n * p0 * (1 - p0)))
    k = min(n, max(0, k))
    bf = math.exp(k * math.log(p0) + (n - k) * math.log(1 - p0) - betaln(k + 1, n - k + 1))
    ans = pi0 * bf / (pi0 * bf + 1 - pi0)
    z = (k - n * p0) / math.sqrt(n * p0 * (1 - p0))
    hyps = rf"$H_0: p={p0}$ has prior probability ${pi0}$; otherwise $H_1: p\sim U(0,1)$"
    text = r.choice([
        rf"Let $p$ be the probability that {what}. {hyps}. In ${n}$ independent trials there are ${k}$ successes.",
        rf"Is $p$, the probability that {what}, exactly ${p0}$? {hyps}. You see ${k}$ successes in ${n}$ "
        rf"independent trials.",
        rf"${k}$ successes in ${n}$ independent trials, where success means {what.replace('an old', 'the old')}. "
        rf"With $p$ its probability, {hyps}."])
    return probability(
        text + r" What is $P(H_0\mid y)$?",
        [k, n], "successes, trials", ans,
        rf"Under $H_1$ the marginal of $k$ is uniform, $1/(n+1)$, so $BF_{{01}}=(n+1)\binom{{n}}{{k}}p_0^k"
        rf"(1-p_0)^{{n-k}}={bf:.3g}$. Posterior odds are prior odds ${num(pi0 / (1 - pi0))}\times BF$. "
        rf"Here $z={z:.2f}$; at large $n$ a moderately significant $z$ can still favour $H_0$ (Lindley).",
        {"p0": p0, "pi0": pi0, "n": n, "k": k})


def change_point(r):
    l1, l2 = r.choice([(0.8, 2.2), (2.2, 0.8), (1, 2.5), (2.5, 1), (0.7, 2)])
    T = r.randint(7, 9)
    tau = r.randint(2, T - 2)
    g = np.random.default_rng(r.getrandbits(32))
    y = [int(g.poisson(l1 if t < tau else l2)) for t in range(T)]
    taus = np.arange(1, T)
    lw = np.array([stats.poisson.logpmf(y[:t], l1).sum() + stats.poisson.logpmf(y[t:], l2).sum() for t in taus])
    w = np.exp(lw - lw.max())
    w /= w.sum()
    s = min(T - 2, max(1, tau + r.choice([-1, 0])))
    ans = w[taus <= s].sum()
    club = r.choice(["Marlsby Town", "Thornquist Rovers", "Eddlecombe Athletic"])
    seq = rf"matches 1 to {T} were ${listing(y)}$"
    model = (rf"Poisson with rate $\lambda_1={l1}$ up to and including match $\tau$, and $\lambda_2={l2}$ afterwards, "
             rf"with $\tau$ uniform on $\{{1,\dots,{T - 1}\}}$ a priori")
    text = r.choice([
        rf"{club} changed manager at some point. Their goals per match are {model}. Goals in {seq}.",
        rf"Something shifted at {club}. Goals in {seq}. Assume they are {model}.",
        rf"Model {club}'s goals per match as {model}. The goals in {seq}."])
    return probability(
        text + rf" What is $P(\tau\le {s}\mid y)$?",
        y, "goals by match", ans,
        rf"$p(\tau\mid y)\propto\prod_{{t\le\tau}}\lambda_1^{{y_t}}e^{{-\lambda_1}}\prod_{{t>\tau}}"
        rf"\lambda_2^{{y_t}}e^{{-\lambda_2}}$. Moving $\tau$ one step past a match with $y$ goals multiplies the "
        rf"weight by $({l1}/{l2})^{{y}}e^{{{num(l2 - l1)}}}$. The posterior mode is "
        rf"$\tau={int(taus[w.argmax()])}$.",
        {"l1": l1, "l2": l2, "y": y, "s": s})


def mark_recapture(r):
    what, verb = r.choice([("fish in a village pond", "netted"), ("beetles in a walled garden", "trapped"),
                         ("hedgehogs on a small island", "caught")])
    M, n = r.choice([20, 30, 40]), r.choice([15, 20, 25])
    hi = 400
    N_true = r.randint(60, 220)
    g = np.random.default_rng(r.getrandbits(32))
    m = int(g.hypergeometric(M, N_true - M, n))
    lo = M + n - m
    Ns = np.arange(lo, hi + 1)
    w = stats.hypergeom.pmf(m, Ns, M, n)
    w /= w.sum()
    t = int(round(np.searchsorted(w.cumsum(), r.uniform(0.2, 0.8)) + lo, -1))
    ans = w[Ns > t].sum()
    prior = rf"uniform on the integers ${M},\dots,{hi}$"
    text = r.choice([
        rf"Let $N$ be the number of {what}, with prior {prior}. First ${M}$ are {verb}, marked and released. Later "
        rf"a simple random sample of ${n}$ (without replacement) contains ${m}$ marked.",
        rf"A warden marks ${M}$ of the {what} and releases them. On a second visit ${n}$ are {verb} (a simple "
        rf"random sample), of which ${m}$ carry marks. The prior on the total $N$ is {prior}.",
        rf"How many {what}? Call it $N$, {prior} a priori. ${M}$ were marked and released; a later simple random "
        rf"sample of ${n}$ held ${m}$ of them."])
    return probability(
        text + rf" What is $P(N>{t}\mid\text{{data}})$?",
        [M, n, m], "marked, second sample, recaptures", ans,
        rf"$p(N\mid m)\propto\binom{{{M}}}{{m}}\binom{{N-{M}}}{{{n}-m}}\Big/\binom{{N}}{{{n}}}$ with $m={m}$, "
        rf"peaking near the Lincoln-Petersen value "
        + (rf"$Mn/m={M * n / m:.0f}$" if m else r"$Mn/m$ (infinite here, so the prior cap matters)") +
        rf". The long right tail, roughly $N^{{-{m}}}$, puts the median above the mode.",
        {"M": M, "n": n, "m": m, "hi": hi, "t": t})


def regression_mean(r):
    mu, tau, sig, who, what, unit = r.choice([
        (35, 7, 10, "an Oakhaven CC batter", "season average", "runs"),
        (2200, 80, 100, "a chess professional", "season performance rating", "points"),
        (12, 3, 4, "a striker", "season goal tally (treated as continuous)", "goals")])
    y = round(mu + r.choice([-1, 1]) * r.uniform(0.8, 2.1) * math.hypot(tau, sig))
    w = tau**2 / (tau**2 + sig**2)
    m = mu + w * (y - mu)
    sd = math.sqrt(w * sig**2 + sig**2)
    thr = round(m + r.choice([-1, 1]) * r.uniform(0.15, 1.2) * sd)
    if thr == y:
        thr += 1
    ans = stats.norm.sf(thr, m, sd)
    model = (rf"true ability is $\theta\sim N({mu},{tau}^2)$ and each {what} is independently $N(\theta,{sig}^2)$ "
             rf"given $\theta$")
    text = r.choice([
        rf"For {who}, {model}. This season's figure was ${y}$ {unit}.",
        rf"{who[0].upper() + who[1:]} has just recorded a {what} of ${y}$ {unit}. Suppose {model}.",
        rf"Suppose that for {who} {model}. The latest figure: ${y}$ {unit}."])
    return probability(
        text + rf" What is the probability that next season's figure exceeds ${thr}$?",
        [y], "this season", ans,
        rf"Reliability $w=\tau^2/(\tau^2+\sigma^2)={w:.2f}$, so $\theta\mid y$ has mean ${m:.1f}$ and variance "
        rf"$w\sigma^2$. The predictive is $N({m:.1f},\,w\sigma^2+\sigma^2)$, sd ${sd:.1f}$, giving "
        rf"$\Phi\!\left(({m:.1f}-{thr})/{sd:.1f}\right)$.",
        {"mu": mu, "tau": tau, "sig": sig, "y": y, "thr": thr})


def predictive_binomial(r):
    a, b = r.choice([(1, 1), (2, 2), (2, 3), (3, 2)])
    n, m = r.randint(6, 25), r.randint(3, 8)
    p = r.uniform(0.25, 0.75)
    k = sum(r.random() < p for _ in range(n))
    A, B = a + k, b + n - k
    s = min(m, max(1, round(m * A / (A + B)) + r.choice([-1, 0, 1])))
    ans = sum(comb(m, j) * math.exp(betaln(A + j, B + m - j) - betaln(A, B)) for j in range(s, m + 1))
    club = r.choice(["Marlsby Town", "Oakhaven CC", "Thornquist Rovers"])
    prior = rf"$\theta\sim\mathrm{{Beta}}({a},{b})$"
    text = r.choice([
        rf"{club} win each match independently with probability $\theta$, where {prior}. They have won ${k}$ of "
        rf"their first ${n}$.",
        rf"{club} have ${k}$ wins from ${n}$. Treat matches as independent with win probability $\theta$, prior "
        rf"{prior}.",
        rf"With prior {prior} on {club}'s per-match win probability (matches independent), you see ${k}$ wins in "
        rf"${n}$."])
    return probability(
        text + rf" What is the posterior predictive probability of at least ${s}$ wins in the next ${m}$?",
        [k, n], "wins, matches", ans,
        rf"$\theta\mid y\sim\mathrm{{Beta}}({A},{B})$; the future count is beta-binomial, "
        rf"$P(j)=\binom{{{m}}}{{j}}B({A}+j,{B + m}-j)/B({A},{B})$. It is more dispersed than plugging in "
        rf"$\hat\theta={A / (A + B):.2f}$.",
        {"a": a, "b": b, "k": k, "n": n, "m": m, "s": s})


def predictive_poisson(r):
    a, b = r.choice([(2, 1), (3, 2), (4, 2)])
    n = r.randint(3, 8)
    y = [int(v) for v in np.random.default_rng(r.getrandbits(32)).poisson(r.uniform(0.8, 3), n)]
    A, B = a + sum(y), b + n
    s = max(1, round(A / B) + r.choice([0, 1, 2]))
    ans = stats.nbinom.sf(s - 1, A, B / (B + 1))
    club = r.choice(["Marlsby Town", "Thornquist Rovers", "Eddlecombe Athletic"])
    prior = rf"$\lambda\sim\mathrm{{Gamma}}({a},{b})$ (shape, rate)"
    text = r.choice([
        rf"{club}'s goals per match are i.i.d. $\mathrm{{Poisson}}(\lambda)$, with {prior}. The last {n} matches "
        rf"brought ${listing(y)}$ goals.",
        rf"{club} scored ${listing(y)}$ in their last {n} matches. Assume i.i.d. $\mathrm{{Poisson}}(\lambda)$ "
        rf"goals and {prior}.",
        rf"Take {prior} and i.i.d. $\mathrm{{Poisson}}(\lambda)$ goals for {club}, whose recent scores read "
        rf"${listing(y)}$."])
    return probability(
        text + rf" What is the probability of at least ${s}$ goals in their next match?",
        y, "goals by match", ans,
        rf"$\lambda\mid y\sim\mathrm{{Gamma}}({A},{B})$, so the predictive is negative binomial with "
        rf"$r={A}$, $p={B}/{B + 1}$: mean ${A / B:.2f}$, variance ${A / B * (1 + 1 / B):.2f}$. "
        rf"$P(0)=p^r={(B / (B + 1)) ** A:.3f}$, then recurse $P(k+1)=P(k)\frac{{r+k}}{{(k+1)({B}+1)}}$.",
        {"a": a, "b": b, "y": y, "s": s})


def normal_two_sample(r):
    what, unit, m0, s0, sig = r.choice([
        ("mean speeds (mph) of two seam bowlers", "mph", 82, 5, 4),
        ("mean yields (g) of two catalysts", "g", 40, 5, 4),
        ("mean 5k times (minutes) of two training groups", "minutes", 24, 3, 2)])
    n1, n2 = r.randint(3, 6), r.randint(3, 6)
    base = r.gauss(m0, s0 / 2)
    y1 = [round(r.gauss(base + sig / 3, sig)) for _ in range(n1)]
    y2 = [round(r.gauss(base - sig / 3, sig)) for _ in range(n2)]
    post = []
    for y in (y1, y2):
        v = 1 / (1 / s0**2 + len(y) / sig**2)
        post.append((v * (m0 / s0**2 + sum(y) / sig**2), v))
    (a, va), (b, vb) = post
    z = (a - b) / math.sqrt(va + vb)
    model = rf"independent priors $N({m0},{s0}^2)$ and observations $N(\mu_i,{sig}^2)$"
    d1, d2 = rf"${listing(y1)}$", rf"${listing(y2)}$"
    text = r.choice([
        rf"Let $\mu_1,\mu_2$ be the {what}, with {model}. Group 1 gives {d1}; group 2 gives {d2}.",
        rf"Two samples, {d1} and {d2}, inform $\mu_1$ and $\mu_2$, the {what}. Use {model}.",
        rf"You are comparing the {what}, $\mu_1$ and $\mu_2$, using {model}. Readings: {d1} for the first, {d2} "
        rf"for the second."])
    return probability(
        text + r" What is $P(\mu_1>\mu_2\mid\text{data})$?",
        y1 + y2, f"first {n1} values group 1, then group 2 ({unit})", stats.norm.cdf(z),
        rf"Each posterior is normal: $\mu_1\sim N({a:.2f},{va:.2f})$, $\mu_2\sim N({b:.2f},{vb:.2f})$. So the "
        rf"answer is $\Phi\!\left((m_1-m_2)/\sqrt{{v_1+v_2}}\right)=\Phi({z:.2f})$.",
        {"m0": m0, "s0": s0, "sig": sig, "y1": y1, "y2": y2})


def dirichlet(r):
    who = r.choice(["Marlsby Town", "a club chess player", "Eddlecombe Athletic"])
    n = r.randint(10, 30)
    u = [r.choices(range(3), weights=[4, 3, 3])[0] for _ in range(n)]
    w, d, l = (u.count(i) for i in range(3))
    ans = stats.beta.sf(0.5, 1 + w, 1 + l)
    model = (r"$(p_W,p_D,p_L)\sim\mathrm{Dirichlet}(1,1,1)$ and independent games")
    rec = rf"${w}$ wins, ${d}$ draws and ${l}$ losses"
    text = r.choice([
        rf"The record of {who} reads {rec}. Assume {model}.",
        rf"Take {model} for {who}. So far: {rec}.",
        rf"Over ${n}$ games, {who} managed {rec}. The outcome probabilities have {model}."])
    return probability(
        text + r" What is $P(p_W>p_L\mid\text{data})$?",
        [w, d, l], "wins, draws, losses", ans,
        rf"The posterior is $\mathrm{{Dirichlet}}({1 + w},{1 + d},{1 + l})$, and "
        rf"$p_W/(p_W+p_L)\sim\mathrm{{Beta}}({1 + w},{1 + l})$ regardless of draws. So the answer is that Beta's "
        rf"mass above $\tfrac12$.",
        {"w": w, "d": d, "l": l})


def rate_ratio(r):
    a, b = r.choice([(2, 1), (1, 1), (3, 2)])
    what, unit = r.choice([("goal rates per match of two strikers", "matches"),
                           ("error rates per hour of two servers", "hours"),
                           ("count rates per minute of two weak sources", "minutes")])
    t1, t2 = r.randint(4, 12), r.randint(4, 12)
    lam = r.uniform(0.5, 1.5)
    g = np.random.default_rng(r.getrandbits(32))
    c1, c2 = int(g.poisson(lam * 1.25 * t1)), int(g.poisson(lam * t2))
    A1, A2, B1, B2 = a + c1, a + c2, b + t1, b + t2
    ans = stats.beta.sf(B1 / (B1 + B2), A1, A2)
    model = rf"independent $\mathrm{{Gamma}}({a},{b})$ priors (shape, rate) and Poisson counts"
    text = r.choice([
        rf"Let $\lambda_1,\lambda_2$ be the {what}, with {model}. The first shows ${c1}$ events in ${t1}$ {unit}, "
        rf"the second ${c2}$ in ${t2}$.",
        rf"${c1}$ events in ${t1}$ {unit} against ${c2}$ in ${t2}$: what does this say about the {what}, "
        rf"$\lambda_1,\lambda_2$? Use {model}.",
        rf"Compare the {what}, $\lambda_1$ and $\lambda_2$, under {model}. Observed: ${c1}$ (over ${t1}$ {unit}) "
        rf"and ${c2}$ (over ${t2}$)."])
    return probability(
        text + r" What is $P(\lambda_1>\lambda_2\mid\text{data})$?",
        [c1, t1, c2, t2], "count and exposure for 1, then 2", ans,
        rf"$\lambda_i\mid y\sim\mathrm{{Gamma}}({a}+c_i,\,{b}+t_i)$, and $G_1/(G_1+G_2)\sim\mathrm{{Beta}}({A1},{A2})$ "
        rf"for unit-rate gammas. So the answer is $P\!\left(\mathrm{{Beta}}({A1},{A2})>{B1}/({B1}+{B2})\right)$.",
        {"a": a, "b": b, "c1": c1, "t1": t1, "c2": c2, "t2": t2})


INTERVAL = [beta_binomial, gamma_poisson, normal_known, normal_unknown, uniform_pareto, exp_censored,
            hierarchical, order_stat, beta_past]
PROBABILITY = [two_sample, bayes_factor, change_point, mark_recapture, regression_mean, predictive_binomial,
               predictive_poisson, normal_two_sample, dirichlet, rate_ratio]


def rotation(date: str):
    """The day's families. Each type cycles through a fixed seeded order, indexed by the
    calendar day alone: days alternate 2+1 and 1+2 (interval+probability), so with 9 and
    10 families none returns in fewer than 6 days."""
    day = dt.date.fromisoformat(date).toordinal()
    pairs, odd = divmod(day, 2)
    out = []
    for fams, kind, first, second in ((INTERVAL, "interval", 2, 1), (PROBABILITY, "probability", 1, 2)):
        order = list(fams)
        rng_for("posterior-rotation", kind).shuffle(order)
        start = pairs * 3 + odd * first
        out += [order[(start + j) % len(order)] for j in range(second if odd else first)]
    return out


def specs(date: str):
    """[(family name, raw round)] for a date."""
    r = rng_for("posterior", date)
    fams = rotation(date)
    r.shuffle(fams)
    out = []
    for fam in fams:
        while True:
            s = fam(r)
            if s["type"] == "interval" or 0.04 <= s["answer"] <= 0.96:
                break
        out.append((fam.__name__, s))
    return out, r


def sig(x, digits=6):
    return float(f"{float(x):.{digits}g}")


def _step(width):
    raw = width / 200
    mag = 10 ** math.floor(math.log10(raw))
    return next(f * mag for f in (5, 2, 1) if f * mag <= raw)


def _finish_interval(s, r):
    dist, (floor, ceil) = s["dist"], s["natural"]
    lo, hi = float(dist.ppf(0.1)), float(dist.ppf(0.9))
    span = hi - lo
    while True:
        width = span * r.uniform(2.5, 4)
        left = lo - r.uniform(0.15, 0.85) * (width - span)
        right = left + width
        if floor is not None:
            left = max(left, floor)
        if ceil is not None:
            right = min(right, ceil)
        step = _step(right - left)
        mn = round(math.floor(left / step) * step, 10)
        mx = round(math.ceil(right / step) * step, 10)
        offset = ((lo + hi) / 2 - mn) / (mx - mn)
        # reject windows centred on the answer, unless a natural bound leaves no choice
        if mn < lo - step and mx > hi + step and (abs(offset - 0.5) > 0.07 or (mn == floor and mx == ceil)):
            break
    xs = np.linspace(mn, mx, 121)
    ys = np.nan_to_num(dist.pdf(xs), posinf=0)
    return {"type": "interval", "prompt": s["prompt"], "data": s["data"], "dataLabel": s["dataLabel"],
            "min": mn, "max": mx, "step": sig(step, 2), "lo": sig(lo), "hi": sig(hi),
            "density": [{"x": sig(x), "y": sig(y, 5)} for x, y in zip(xs, ys)], "explain": s["explain"]}


def generate(date: str) -> dict:
    raw, r = specs(date)
    rounds = []
    for _, s in raw:
        if s["type"] == "interval":
            rounds.append(_finish_interval(s, r))
        else:
            rounds.append({"type": "probability", "prompt": s["prompt"], "data": s["data"],
                           "dataLabel": s["dataLabel"], "answer": sig(s["answer"]), "explain": s["explain"]})
    return {"rounds": rounds}
