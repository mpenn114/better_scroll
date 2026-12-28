---
title: "Variational inference as optimisation over measures"
summary: "The posterior solves a variational problem, and restricting that problem has precise, computable consequences for uncertainty."
minutes: 14
---
MCMC represents a posterior by simulating a process that has it as its invariant law. Variational inference instead characterises the posterior as the minimiser of a functional, then minimises that functional over a smaller, tractable set. The first step is exact. All the approximation, and all the pathology, lives in the second.

## The variational principle

Let $\Pi$ be the prior on $\Theta$ and $\ell(\theta)=\log p(y\mid\theta)$, with $Z=\int e^{\ell}\,d\Pi$ finite and positive. For a probability measure $Q\ll\Pi$ with $E_Q|\ell|<\infty$ define the **evidence lower bound** (ELBO)

$$
\mathcal F(Q)=E_Q\,\ell-\mathrm{KL}(Q\,\|\,\Pi).
$$

Here $\mathrm{KL}(Q\|P)=\int\log(dQ/dP)\,dQ$. If $\Pi_y$ denotes the posterior, $d\Pi_y=Z^{-1}e^{\ell}d\Pi$, a one-line calculation gives

$$
\log Z=\mathcal F(Q)+\mathrm{KL}(Q\,\|\,\Pi_y).
$$

Since KL is non-negative and vanishes only when its arguments coincide, $\log Z=\sup_Q\mathcal F(Q)$, attained uniquely at $Q=\Pi_y$. This is the Gibbs, or Donsker-Varadhan, variational principle.

Two readings are useful. First, $\mathcal F$ trades fit against distance from the prior, a penalised likelihood on the space of measures. Replace $\ell$ by minus any loss and the same maximiser defines a *generalised* or Gibbs posterior, the object of PAC-Bayes theory. Second, for an applied mathematician, $\mathrm{KL}(Q\|\Pi_y)$ is a free energy. Jordan, Kinderlehrer and Otto (1998) showed that the Fokker-Planck equation is its gradient flow in the 2-Wasserstein metric. Langevin MCMC and variational inference therefore minimise the same functional, one by flowing through all measures and the other by optimising within a parametric family $\mathcal Q$.

## Mean field

The classical choice of $\mathcal Q$ is the set of product measures $q(\theta)=\prod_j q_j(\theta_j)$. No parametric form is imposed on the factors. Maximising over one factor with the others held fixed gives

$$
\log q_j(\theta_j)=E_{-j}\log p(y,\theta)+c,
$$

where $E_{-j}$ averages over the other factors. Cycling through $j$ is coordinate ascent variational inference. It increases $\mathcal F$ monotonically but the problem is generally not convex, because the set of product measures is not a convex set.

## The Gaussian calculation

Suppose the exact posterior is $N(\mu,\Lambda^{-1})$ on $\mathbb R^d$. The optimal product measure has factors $N(\mu_j,1/\Lambda_{jj})$.

```derivation
title: The mean-field optimum for a Gaussian target
---
The coordinate update takes $E_{-j}$ of a quadratic form, leaving a quadratic in $\theta_j$ with leading term $-\Lambda_{jj}\theta_j^2/2$. So each optimal factor is Gaussian with variance $1/\Lambda_{jj}$. For $q=N(m,\mathrm{diag}(s^2))$,

$$
\begin{aligned}
2\,\mathrm{KL}={}&\textstyle\sum_j\Lambda_{jj}s_j^2-d\\
&+(m-\mu)^T\Lambda(m-\mu)\\
&-\log\det\Lambda-\textstyle\sum_j\log s_j^2 .
\end{aligned}
$$

Positive definiteness of $\Lambda$ forces $m=\mu$, and differentiating in $s_j^2$ gives $s_j^2=1/\Lambda_{jj}$.
```

Now compare with the truth. The Schur complement formula gives the true marginal variance as

$$
\Sigma_{jj}=\frac{1}{\Lambda_{jj}-\Lambda_{j,-j}\Lambda_{-j,-j}^{-1}\Lambda_{-j,j}} .
$$

The subtracted term is non-negative, so $1/\Lambda_{jj}\le\Sigma_{jj}$, with equality only if $\theta_j$ is uncorrelated with all the rest. The variational variance is the *conditional* variance of $\theta_j$ given the others, not its marginal variance.

In two dimensions with unit variances and correlation $\rho$, mean field reports $1-\rho^2$ instead of $1$. With $d$ equicorrelated coordinates the reported variance tends to $1-\rho$ as $d\to\infty$. The average $\bar\theta$ fares much worse: its true variance tends to $\rho$, while under $q$ it is $s^2/d\to0$. A functional that aggregates many weakly dependent coordinates can have its uncertainty lost almost entirely.

The statement "mean field underestimates variance" needs care. It holds for every coordinate marginal of a Gaussian target. It does not hold for every linear functional: in two dimensions with $\rho>0$, the contrast $\theta_1-\theta_2$ has true variance $2(1-\rho)$ and variational variance $2(1-\rho^2)$, which is larger. Nor is it a theorem for arbitrary targets.

## Full-covariance Gaussians are not Laplace

Restricting instead to all Gaussians $N(m,S)$ on $\mathbb R^d$, with $f(\theta)=\log p(y,\theta)$ smooth and suitably integrable, stationarity of $\mathcal F$ reads

$$
E_q\,\nabla f=0,
\quad
S^{-1}=-E_q\,\nabla^2 f .
$$

These follow from the Gaussian identities $\partial_m E_qf=E_q\nabla f$ and $\partial_SE_qf=\tfrac12E_q\nabla^2f$, together with the entropy $\tfrac12\log\det S$ (see Opper and Archambeau, 2009). Compare Laplace's method, which asks for $\nabla f=0$ and $S^{-1}=-\nabla^2f$ at a single point. Gaussian VI imposes the same two conditions *on average* over its own spread. It is therefore less easily fooled by a sharp, unrepresentative mode, and for a Gaussian target both are exact. When $\log p(y,\theta)$ is concave the two are typically close for large $n$; for skewed or multimodal posteriors they can differ substantially, and neither comes with a general finite-sample guarantee.

## The bound as a model score

It is common to maximise $\mathcal F$ over model hyperparameters $\eta$ as a surrogate for empirical Bayes. But

$$
\mathcal F(q,\eta)=\log p(y\mid\eta)-\mathrm{KL}(q\,\|\,\Pi_{y,\eta}),
$$

so maximisation favours $\eta$ with large evidence **or** with a posterior that the family fits well. In the Gaussian case the optimised gap is $\tfrac12\big(\sum_j\log\Lambda_{jj}-\log\det\Lambda\big)$, non-negative by Hadamard's inequality and zero only for diagonal $\Lambda$. Hyperparameters that induce posterior dependence are penalised for that reason alone. Differences of ELBOs are not Bayes factors unless the gaps are known to cancel.

## A Bernstein-von Mises theorem for VB

Take iid data, fixed dimension, and the usual conditions for Bernstein-von Mises: local asymptotic normality at $\theta_0$ with information $V$, a prior with positive continuous density there, and tests that exclude distant parameters. Let $q^*$ minimise the KL divergence to the posterior over product measures. Wang and Blei (2019) show, under such conditions, that $q^*$ approaches in total variation the KL projection of the limiting normal onto the product family:

$$
q^*\approx N\!\Big(\hat\theta_n,\ \tfrac1n\,\mathrm{diag}(V)^{-1}\Big),
$$

where $\hat\theta_n$ is an asymptotically efficient estimator. (Sketch: in the local coordinate $h=\sqrt n(\theta-\theta_0)$, KL is unchanged, the objectives converge in the sense of Gamma-convergence, and minimisers follow. Total variation convergence of the posterior alone would not suffice, since KL is sensitive to tails.)

So the point estimate is first-order efficient and the covariance is wrong by exactly the Gaussian mechanism above. Credible intervals undercover whenever $V$ is not diagonal. The theorem does not cover models whose number of latent variables or parameters grows with $n$, where even the centre can be inconsistent.

## Changing the divergence

The direction of KL explains the shape of the error: $\mathrm{KL}(q\|p)$ penalises mass where $p$ is small, so $q$ hides inside the target. The Rényi divergence of order $\alpha$ interpolates:

$$
D_\alpha(q\|p)=\frac{1}{\alpha-1}\log\int q^\alpha p^{1-\alpha}.
$$

It is non-decreasing in $\alpha$ and tends to $\mathrm{KL}(q\|p)$ as $\alpha\to1$. Li and Turner (2016) define

$$
\mathcal L_\alpha=\frac{\log E_q\big[(p(y,\theta)/q(\theta))^{1-\alpha}\big]}{1-\alpha},
$$

which equals $\log p(y)-D_\alpha(q\,\|\,\Pi_y)$. For $0<\alpha<1$ it lies between the ELBO and the log evidence. As $\alpha\to0$, $D_\alpha(q\|p)/\alpha\to\mathrm{KL}(p\|q)$ under mild integrability, the moment-matching direction.

For the bivariate example with $q=N(0,s^2I)$ the optimum is available exactly. With $t=1/s^2$ it solves

$$
\alpha(1-\rho^2)t^2+(1-2\alpha)t-(1-\alpha)=0 .
$$

At $\alpha=1$ this gives $s^2=1-\rho^2$; at $\alpha=\tfrac12$, $s^2=\sqrt{1-\rho^2}$; as $\alpha\to0$, $s^2\to1$, the true marginal.

The price is computational. For $\alpha\ne1$ the Monte Carlo estimate sits inside a logarithm, so it is biased for finite samples, and the weights $(p/q)^{1-\alpha}$ can have very high variance in high dimension. No choice of $\alpha$ lets a product measure represent correlation.

## What the analyst controls

The mean-field family is not invariant under reparameterisation, and that is an opportunity. If coordinates can be chosen so that the posterior is nearly independent, for instance orthogonal parameters in the sense of a diagonal Fisher information, or a non-centred parameterisation in a weakly informed hierarchical model, the same algorithm becomes far more accurate. Alternatively one keeps dependence only where it matters: structured families with full blocks, or low-rank plus diagonal covariance. In each case the diagnostic question is the one a sampler would face too, namely where the strong posterior dependence lies. Importance-weighting draws from $q$ against the joint density, and checking the tail of the weights (Yao et al., 2018), gives a practical warning when the approximation is poor, though a finite sample cannot certify that it is good.

```card
title: Mean field reports the wrong variance
body: For a Gaussian posterior with precision $\Lambda$, mean-field variational Bayes returns variance $1/\Lambda_{jj}$, the conditional variance, not the marginal $(\Lambda^{-1})_{jj}$.
```

```quiz
question: |-
  A Gaussian posterior has $d$ equicorrelated unit-variance coordinates with correlation $\rho\in(0,1)$. As $d\to\infty$, what happens to the mean-field variance of $\bar\theta$, compared with the truth?
options:
  - |-
    Both tend to $\rho$
  - |-
    Mean field tends to $0$, the truth to $\rho$
  - |-
    Mean field tends to $1-\rho$, the truth to $1$
  - |-
    Mean field tends to $\rho$, the truth to $0$
answer: 1
explain: |-
  Under the product measure the coordinates are independent, so the variance of the average is $s^2/d\to0$. The true variance is $(1+(d-1)\rho)/d\to\rho$.
```

```quiz
question: |-
  In a regular iid model satisfying the conditions above, the Fisher information $V$ is not diagonal. What does mean-field VB get right asymptotically?
options:
  - The centre, but not the covariance
  - The covariance, but not the centre
  - Neither, since the family excludes the limit posterior
  - Both, because the prior washes out
answer: 0
explain: |-
  The limit of $q^*$ is centred at an efficient estimator with covariance $\mathrm{diag}(V)^{-1}/n$. The family excluding the limit law affects shape, not location.
```

```quiz
question: |-
  Why does $\mathcal L_\alpha$ with $\alpha=0$ tell you nothing about which $q$ to pick, when $q$ has full support?
options:
  - It equals the ELBO, which is unbounded
  - The importance weights are then all equal to one
  - It equals $\log p(y)$ for every such $q$
  - The Rényi divergence is infinite at order zero
answer: 2
explain: |-
  At $\alpha=0$, $\mathcal L_0=\log E_q[p(y,\theta)/q]=\log\int p(y,\theta)\,d\theta$. The informative object is the limit of the optimiser as $\alpha\to0$, not the objective at zero.
```
