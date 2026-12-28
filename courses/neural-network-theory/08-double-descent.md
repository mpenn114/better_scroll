---
title: Double descent and benign overfitting
summary: The exact high-dimensional risk of minimum-norm regression, and when interpolating noise is harmless.
minutes: 16
---
## The puzzle

Classical advice says test error is U-shaped in model complexity, and that fitting noise exactly is fatal. Large networks often interpolate their training data and still predict well. Belkin, Hsu, Ma and Mandal (2019) described a **double descent** curve: error rises to a peak where the model can just interpolate, then falls again. (Versions were known earlier in statistical physics.) Linear regression already shows it, with exact formulae.

## Setup

Observe $y_i=x_i^\top\beta+\varepsilon_i$ for $i\le n$, with $x_i\sim N(0,I_p)$, noise variance $\sigma^2$ and $\lVert\beta\rVert^2=r^2$. Use the minimum-norm least squares estimator $\hat\beta=X^+y$, which lesson 7 showed is what gradient descent from zero finds. The excess prediction risk, averaged over noise, is

$$
R_X=\mathbb E_\varepsilon\lVert\hat\beta-\beta\rVert^2 .
$$

Since $\hat\beta=X^+X\beta+X^+\varepsilon$, it splits into squared bias $\lVert(I-X^+X)\beta\rVert^2$ and variance $\sigma^2\,\mathrm{tr}[(X^+)^\top X^+]$.

## Exact finite-sample risk

**Case $p<n$.** The estimator is OLS, unbiased, with variance $\sigma^2\mathrm{tr}(X^\top X)^{-1}$. By the inverse Wishart mean, for $p\le n-2$,

$$
\mathbb E R_X=\frac{\sigma^2p}{n-p-1}.
$$

**Case $p>n$.** Now $I-X^+X$ projects onto the null space, of dimension $p-n$. By rotational invariance the row space is uniformly random, so the expected squared bias is $r^2(1-n/p)$. The variance is $\sigma^2\mathrm{tr}(XX^\top)^{-1}$, so for $p\ge n+2$,

$$
\mathbb E R_X=r^2\Big(1-\frac np\Big)+\frac{\sigma^2n}{p-n-1}.
$$

The variance blows up as $p$ approaches $n$ from either side: the design matrix is then square and nearly singular.

## The proportional limit

Let $p,n\to\infty$ with $p/n\to\gamma$. Then, from the formulae above, or more generally for i.i.d. entries with mean 0, variance 1 and a finite moment of order above 4 (Hastie, Montanari, Rosset and Tibshirani, 2022, almost surely, for $\beta$ of fixed norm):

$$
R\to\begin{cases}\dfrac{\sigma^2\gamma}{1-\gamma},&\gamma<1,\\[2ex] r^2\Big(1-\dfrac1\gamma\Big)+\dfrac{\sigma^2}{\gamma-1},&\gamma>1.\end{cases}
$$

The universality beyond Gaussian designs comes from random matrix theory: only the limiting spectrum of $\hat S=X^\top X/n$ matters for the variance, and that is Marchenko-Pastur.

```derivation
title: Variance from the Marchenko-Pastur equation
---
Let $m(z)$ be the limiting Stieltjes transform $\lim\frac1p\mathrm{tr}(\hat S-z)^{-1}$. It satisfies

$$
m=\frac{1}{1-\gamma-z-\gamma zm}.
$$

The variance is $\frac{\sigma^2}{n}\sum 1/\lambda_i$ over the non-zero eigenvalues $\lambda_i$ of $\hat S$.

**$\gamma<1$.** Set $z=0$: $m(0)=1/(1-\gamma)$. The variance tends to $\sigma^2\gamma\,m(0)$.

**$\gamma>1$.** There is an atom at zero of mass $a=1-1/\gamma$. Put $z=-s$ with $s\downarrow0$ and expand $m=a/s+c+O(s)$ in

$$
m\,(1-\gamma+s+\gamma sm)=1.
$$

At order $1/s$: $a(1-\gamma+\gamma a)=0$, confirming $a$. At order 1: $a(1+\gamma c)=1$, so

$$
c=\frac{1}{\gamma(\gamma-1)}.
$$

Here $c$ is the contribution of the non-zero eigenvalues per dimension, so the variance tends to $\sigma^2\gamma c=\sigma^2/(\gamma-1)$.

Interchanging limits at $s=0$ is justified because the smallest non-zero eigenvalue stays near $(1-\sqrt\gamma)^2>0$ (Bai and Yin).
```

## Reading the curve

Below the threshold the risk rises from 0 to infinity. Above it, it descends from infinity. If $r>\sigma$ there is a local minimum at $\gamma^*=r/(r-\sigma)$, with risk $2r\sigma-\sigma^2\le r^2$, after which the risk climbs towards the null risk $r^2$. The second descent happens because with more dimensions there are more ways to interpolate, and the minimum-norm one can spread the noise thinly.

Be careful about what varies. Here $r^2$ is held fixed as $p$ grows, so a larger $p$ is a different problem, not "more features for the same data". Whether the global minimum lies beyond the threshold depends on how signal is distributed across features; with misspecification or anisotropic covariance it can.

## Ridge removes the peak

The ridge estimator $(\hat S+\lambda I)^{-1}X^\top y/n$ has asymptotically optimal $\lambda^*=\sigma^2\gamma/r^2$ (Dobriban and Wager, 2018). This is no surprise: with prior $\beta\sim N(0,(r^2/p)I)$ the posterior mean is exactly ridge with that penalty. The optimally tuned risk is bounded by $r^2$, with no spike. The peak is a property of using an effectively flat prior where the design is ill-conditioned. Nakkiran and others (2021) showed that optimal ridge can remove double descent in isotropic linear regression more generally.

The same Gaussian model lets you check the optimum. With $\beta$ drawn from that prior, ridge with $\lambda^*$ is the Bayes estimator for every finite $n,p$, so no other estimator, the minimum-norm one included, has smaller average risk. Its limiting risk is $\sigma^2\gamma\,m(-\lambda^*)$, with $m$ the Stieltjes transform above: the posterior covariance is $(\sigma^2/n)(\hat S+\lambda^*)^{-1}$, and the Bayes risk is its expected trace. A frequentist quantity, a random-matrix quantity and a posterior quantity coincide.

Mis-tuning matters most near $\gamma=1$, where the smallest eigenvalues of $\hat S$ crowd towards zero and a penalty that is too small leaves them nearly uninverted. Far from the threshold the spectrum is bounded away from zero, apart from the exact null space, and the choice is more forgiving.

## Benign overfitting

When is interpolation asymptotically **harmless**? Let $x$ be Gaussian (or suitably sub-Gaussian) with covariance eigenvalues $\lambda_1\ge\lambda_2\ge\dots$. Define two effective ranks of the tail beyond index $k$:

$$
\begin{aligned}
r_k&=\frac{\sum_{i>k}\lambda_i}{\lambda_{k+1}},\\
R_k&=\frac{\big(\sum_{i>k}\lambda_i\big)^2}{\sum_{i>k}\lambda_i^2}.
\end{aligned}
$$

Let $k^*$ be the smallest $k$ with $r_k\ge bn$ for a suitable constant $b$.

**Theorem** (Bartlett, Long, Lugosi and Tsigler, 2020). When $k^*$ is small compared with $n$, the variance part of the excess risk of the minimum-norm interpolator is, up to constants and with high probability, of order

$$
\sigma^2\Big(\frac{k^*}{n}+\frac{n}{R_{k^*}}\Big).
$$

With $\lambda_1$ normalised to order one, the overfitting is **benign** (excess risk tends to zero over a sequence of problems) when $r_0/n$, $k^*/n$ and $n/R_{k^*}$ all tend to zero.

The picture: a few strong directions carry the signal and are estimated as usual. A long, flat tail of many weak directions, far more than $n$, absorbs the noise. Spread over so many coordinates, it barely affects predictions at a new point. The tail acts as an implicit ridge penalty.

Check the isotropic case: $k^*=0$ and $R_0=p$, giving variance about $\sigma^2n/p$, matching $\sigma^2/(\gamma-1)$ for large $\gamma$. But $r_0/n=p/n$ does not vanish, and indeed the bias $r^2(1-1/\gamma)$ stays. Isotropic features do not give benign overfitting with consistency: you need a decaying spectrum.

## Why a long tail acts like ridge

Split the design into the first $k$ columns $X_h$ and the remaining tail $X_t$. If the tail is long and flat enough relative to $n$, its Gram matrix concentrates:

$$
X_tX_t^\top\approx\tau I_n,\qquad\tau=\sum_{i>k}\lambda_i .
$$

The head coefficients of the minimum-norm solution $X^\top(XX^\top)^{-1}y$ are then

$$
\begin{aligned}
\hat\beta_h&\approx X_h^\top(X_hX_h^\top+\tau I)^{-1}y\\
&=(X_h^\top X_h+\tau I)^{-1}X_h^\top y .
\end{aligned}
$$

The second line is the push-through identity. So on the strong directions, interpolation **is** ridge regression with penalty equal to the total tail variance. You never chose that penalty; the covariance spectrum did. If $\tau$ is large relative to $n\lambda_i$ for a signal direction, that direction is over-shrunk, which is the bias cost. The variance term $n/R_{k^*}$ is the price of the noise absorbed by the tail.

## Limits of the lesson

These are theorems about linear estimators. Similar curves have been derived for random-feature models (Mei and Montanari, 2022) and observed empirically in deep networks, but no comparable theorem covers a fully trained deep network. Note also that benign overfitting concerns squared-error prediction; it promises nothing about calibrated uncertainty or robustness to adversarial perturbations.

```quiz
question: |-
  With $n=100$, $p=50$ and $\sigma^2=1$, what is the exact expected excess risk of OLS under the Gaussian design?
options:
  - $50/100=0.5$
  - $50/49\approx1.02$
  - $1$
  - $50/51\approx0.98$
answer: 1
explain: |-
  $\sigma^2p/(n-p-1)=50/49$. The naive $\sigma^2p/n$ is the fixed-design figure and misses the cost of predicting at new random $x$.
```

```quiz
question: |-
  Take $r=2$, $\sigma=1$. In the proportional limit, where is the local minimum for $\gamma>1$ and what is the risk there?
options:
  - $\gamma=4/3$, risk 3
  - $\gamma=3$, risk 2
  - $\gamma=2$, risk 3
  - $\gamma=2$, risk 4
answer: 2
explain: |-
  $\gamma^*=r/(r-\sigma)=2$, and $4\times\tfrac12+1=3=2r\sigma-\sigma^2$, below the null risk 4.
```

```quiz
question: |-
  Why does the risk explode near $p=n$?
options:
  - The bias of the minimum-norm estimator diverges
  - The signal norm grows with $p$
  - Gradient descent fails to converge for any step size
  - Small singular values of $X$ amplify the noise
answer: 3
explain: |-
  The square design has smallest singular value near zero. The estimator must invert it to interpolate. The bias stays bounded by $r^2$.
```

```card
title: More parameters than data, and better for it
body: |-
  In minimum-norm regression the test risk is infinite (asymptotically) when $p=n$ and falls again as $p$ grows. Optimally tuned ridge, the Bayesian answer, has no peak at all.
```
