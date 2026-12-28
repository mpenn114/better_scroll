---
title: Fast rates and lower bounds
summary: When low excess loss implies low variance, ERM beats the square-root rate; Le Cam and Fano show what no method can beat.
minutes: 13
---
For linear regression in $d$ dimensions, the excess risk of least squares is about $\sigma^2 d/n$. The bounds of the last lesson would give $\sqrt{d/n}$. They are loose because they control the fluctuation of the worst function in the class, while ERM ends up close to the best one, where fluctuations are small.

## The Bernstein condition

Let $f^*$ minimise risk in $\mathcal F$ and define the **excess loss** $g_f(z) = \ell(f(x),y) - \ell(f^*(x),y)$. We say the problem satisfies a **Bernstein condition** with $\beta \in (0,1]$ and $B$ if for all $f\in\mathcal F$

$$
\mathbb E g_f^2 \le B\, (\mathbb E g_f)^\beta .
$$

Small excess risk forces small variance of the excess loss. Take $\mathcal F$ finite, losses in $[0,1]$ and $L = \log(|\mathcal F|/\delta)$. Then with probability at least $1-\delta$, the excess risk $\mathcal E$ of ERM satisfies

$$
\mathcal E \le \max\Big\{
\Big(\frac{8BL}{n}\Big)^{\frac1{2-\beta}},\
\frac{8L}{3n}\Big\}.
$$

With $\beta = 1$ this is the fast rate $L/n$. As $\beta\to 0$ we return to $\sqrt{L/n}$.

```derivation
title: Proof of the fast rate
---
Write $Pg = \mathbb Eg$ and $P_ng$ for the sample mean. Since $g_f\in[-1,1]$, the variables $Pg_f - g_f(Z_i)$ are bounded by $2$. Bernstein and a union bound give, for all $f$,

$$
Pg_f - P_ng_f \le \sqrt{\frac{2\,\mathrm{Var}(g_f)L}{n}}
+ \frac{4L}{3n}.
$$

ERM has $P_n g_{\hat f}\le 0$, and $\mathrm{Var}(g) \le Pg^2 \le B(Pg)^\beta$. So

$$
\mathcal E \le \sqrt{\frac{2B\mathcal E^\beta L}{n}} + \frac{4L}{3n}.
$$

One of the two terms is at least $\mathcal E/2$. If the first, then $\mathcal E^{2-\beta} \le 8BL/n$. If the second, $\mathcal E\le 8L/(3n)$.
```

## When does it hold?

- **Squared loss, bounded variables, convex class.** The curvature of the loss and convexity of $\mathcal F$ give $\beta = 1$.
- **Massart's noise condition.** In binary classification let $\eta(x) = P(Y=1\mid X=x)$, suppose $|2\eta(x)-1|\ge h > 0$, and suppose the optimal (Bayes) classifier is in $\mathcal F$. Then the excess risk of $f$ is $\mathbb E[\,|2\eta-1|\,\mathbf 1\{f\ne f^*\}] \ge h\, P(f\ne f^*)$, while $\mathbb Eg_f^2 = P(f\ne f^*)$. So $\beta = 1$, $B = 1/h$.
- **Tsybakov's margin condition.** If $P(|2\eta - 1|\le t)\le Ct^\alpha$, and again the Bayes classifier is in $\mathcal F$, one gets $\beta = \alpha/(1+\alpha)$. For finite classes the rate is $n^{-(1+\alpha)/(2+\alpha)}$, interpolating between $n^{-1/2}$ and $n^{-1}$.

The condition is about how much probability sits near the decision boundary, where labels are nearly coin flips.

Without any such condition the slow rate is unavoidable. If two good but different classifiers have almost the same risk, their losses still disagree on many points, and the empirical ranking between them is decided by noise of order $n^{-1/2}$.

## Localisation

For infinite classes, apply the same idea to Rademacher complexity: measure the complexity only of the part of the class near $f^*$,

$$
\psi(r) \approx
\mathfrak R_n\{g_f : \mathbb Eg_f^2 \le r\}.
$$

Bartlett, Bousquet and Mendelson (2005) show, under boundedness, a Bernstein condition with $\beta=1$ and suitable regularity of $\psi$ (it is taken to be **sub-root**, non-decreasing with $\psi(r)/\sqrt r$ non-increasing), that the excess risk is controlled by the **fixed point** $r^* = \psi(r^*)$, up to constants and a $\log(1/\delta)/n$ term.

Linear functions show the mechanism. For $f_\theta(x) = \theta^\top x$ with $\theta\in\mathbb R^d$ and $\mathbb E f_\theta(X)^2\le r$, a Cauchy-Schwarz argument in the norm of $\mathbb E XX^\top$ gives complexity at most $\sqrt{rd/n}$. The fixed point of $r = c\sqrt{rd/n}$ is $r^* = c^2 d/n$. The parametric rate reappears. (This sketch localises the function class itself; transferring to the loss class needs boundedness or tail assumptions.)

Why a fixed point? Suppose we know the minimiser has excess risk at most $r$. The Bernstein condition puts it in a set of variance at most $Br$, over which fluctuations are about $\psi(Br)$. So its excess risk is in fact at most about $\psi(Br)$, an improved value of $r$. Iterating this map converges to its fixed point, and the sub-root property guarantees there is exactly one positive one. The proof replaces the iteration by a single application of Talagrand's inequality to a rescaled class.

There is a familiar parallel in Bayesian asymptotics. Posterior contraction rates $\varepsilon_n$ solve a balance such as $\log N(\varepsilon_n)\approx n\varepsilon_n^2$, where $N(\varepsilon)$ is the number of $\varepsilon$-balls needed to cover the model (Ghosal, Ghosh and van der Vaart, 2000). Both are critical radii: the scale at which the complexity of a neighbourhood matches the information available to resolve it.

## Lower bounds: Le Cam

Could a cleverer method beat these rates? The **minimax risk** is the best worst-case risk over all estimators. To bound it below, reduce estimation to testing. Take two parameters $\theta_0,\theta_1$ at distance $\Delta$ in a metric $\rho$. Then

$$
\inf_{\hat\theta}\max_{j}\mathbb E_j\,\rho(\hat\theta,\theta_j)
\ge \frac\Delta4\,(1 - \mathrm{TV}),
$$

where $\mathrm{TV}$ is the total variation distance between $P_0^n$ and $P_1^n$. An estimator within $\Delta/2$ of the truth identifies $j$, and no test has average error below $(1-\mathrm{TV})/2$.

For a Gaussian mean with known $\sigma$, take $\Delta = \sigma/\sqrt n$. The KL divergence between the product laws is $n\Delta^2/(2\sigma^2) = 1/2$, so Pinsker gives $\mathrm{TV}\le 1/2$, and the minimax absolute error is at least $\sigma/(8\sqrt n)$.

## Fano: many hypotheses

Two points cannot reveal dimension dependence. With $M$ well-separated parameters and $V$ uniform on them, **Fano's inequality** says any test of $V$ from data $Z$ errs with probability at least

$$
1 - \frac{I(V;Z) + \log 2}{\log M},
$$

where $I$ is mutual information, bounded above by the largest pairwise KL.

```derivation
title: Gaussian mean in d dimensions
---
Observe $n$ draws of $N(\theta,\sigma^2 I_d)$. A maximal $\delta$-separated subset of a ball of radius $2\delta$ has $M\ge 2^d$ points, by a volume argument. Pairwise distances are at most $4\delta$, so each KL is at most $8n\delta^2/\sigma^2$.

Take $\delta^2 = \sigma^2 d\log 2/(32 n)$. Then KL $\le (d\log 2)/4$ and the error probability of any test is at least $3/4 - 1/d \ge 1/4$ for $d\ge2$. If $\|\hat\theta - \theta_V\| < \delta/2$, the nearest packing point to $\hat\theta$ identifies $V$. So the estimator misses by at least $\delta/2$ with probability at least $1/4$, and

$$
\sup_\theta \mathbb E\|\hat\theta-\theta\|^2
\ge \frac{\delta^2}{16} = \frac{\log2}{512}\,\frac{\sigma^2 d}{n}.
$$
```

The sample mean achieves $\sigma^2d/n$, so the rate is sharp; the constant is not. For VC classes, minimax excess risk is of order $d/n$ in the realisable case (up to logarithms) and $\sqrt{d/n}$ in the agnostic (no assumption) case. Massart and Nédélec (2006) give essentially $d/(nh)$ under the noise condition, when $h\ge\sqrt{d/n}$, up to logarithms.

The same template handles nonparametrics. For Lipschitz regression functions on $[0,1]^d$, build $M$ functions from bumps of width $w$ and height proportional to $w$, switched on or off in $w^{-d}$ cells. Then $\log M$ is of order $w^{-d}$, the squared $L^2$ separation is of order $w^2$, and the KL is of order $nw^2$. Fano bites when $nw^2$ is a small multiple of $w^{-d}$, that is $w\asymp n^{-1/(d+2)}$, giving the lower bound $n^{-2/(d+2)}$. This is the curse of dimensionality, and no algorithm escapes it without stronger assumptions.

## Limitations

Fast rates buy nothing if their constants ($1/h$, say) are huge at your $n$. And minimax is a pessimist: it describes the hardest distribution in a class, not necessarily yours. A Bayesian will recognise that the lower-bound argument is a Bayes risk under a prior supported on the chosen points.

```card
title: Every minimax lower bound is a Bayes argument
body: 'Le Cam and Fano put a uniform prior on a few well-chosen parameters and show that even the Bayes-optimal test fails often. The worst case is at least that average.'
```

```quiz
question: 'In binary classification, $\eta(x) = 1/2$ on a region of probability $0.3$, and the optimal classifier is in the class. What breaks in the Massart argument?'
options:
  - 'Classifiers can differ from $f^*$ there at no excess risk, yet the excess loss has positive variance'
  - 'The Bayes risk is no longer attained by any measurable classifier, so there is no $f^*$ to compare with'
  - 'The losses are no longer bounded'
  - 'ERM is no longer consistent in excess risk for a finite class'
answer: 0
explain: 'On that region $\mathbb Eg_f = 0$ but $\mathbb Eg_f^2 > 0$, so $\mathbb Eg^2\le B\,\mathbb Eg$ fails. The slow-rate bound and consistency in excess risk still hold.'
```

```quiz
question: 'Tsybakov exponent $\alpha = 1$ and a finite class. What rate does the theorem give?'
options:
  - '$n^{-1/2}$'
  - '$n^{-1}$'
  - '$n^{-2/3}$'
  - '$n^{-3/4}$'
answer: 2
explain: '$\beta = \alpha/(1+\alpha) = 1/2$, so $1/(2-\beta) = 2/3$.'
```

```quiz
question: 'In Le Cam''s method, what goes wrong if $\Delta$ is chosen as a constant independent of $n$?'
options:
  - 'The inequality becomes false'
  - 'The two product laws become nearly disjoint, so $1-\mathrm{TV}\to0$ and the bound is uninformative'
  - 'Pinsker''s inequality no longer applies'
  - 'The bound becomes too strong to be attainable'
answer: 1
explain: 'The inequality stays true but says almost nothing. $\Delta$ must be small enough that the hypotheses remain hard to distinguish.'
```
