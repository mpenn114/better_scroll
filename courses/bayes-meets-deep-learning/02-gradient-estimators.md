---
title: "Gradients of expectations"
summary: "Score-function and pathwise estimators compute the same derivative with very different variance, and neither dominates."
minutes: 13
---
Almost every variational method needs $\nabla_\phi E_{q_\phi}f(z)$, where the expectation has no closed form and $\phi$ parameterises the sampling distribution. Optimisation then proceeds by **stochastic gradient descent**: iterate $\phi_{k+1}=\phi_k-h_k\hat g_k$ with a random gradient estimate $\hat g_k$. Under Robbins-Monro step sizes ($\sum h_k=\infty$, $\sum h_k^2<\infty$) and regularity conditions, unbiased estimates suffice for convergence to stationary points. The noise level of $\hat g$ then governs how fast. So the choice of estimator matters as much as the objective.

## The score-function estimator

Differentiate under the integral and use $\nabla q=q\nabla\log q$:

$$
\nabla_\phi E_{q_\phi}f
=E_{q_\phi}\big[f(z)\,\nabla_\phi\log q_\phi(z)\big].
$$

This needs $\nabla_\phi q_\phi$ to be dominated locally so that the interchange is legal, which fails for instance when the support depends on $\phi$. It needs nothing of $f$ beyond integrability: $f$ may be discontinuous, discrete or a black box. In reinforcement learning the same identity is called REINFORCE (Williams, 1992).

Because $E[\nabla_\phi\log q_\phi]=0$, one may replace $f$ by $f-c$ for any constant $c$ without bias. In the scalar case, with $S$ the score, the variance-minimising constant is $c^*=E[fS^2]/E[S^2]$. Such a constant is a **baseline**, an ordinary control variate.

## The pathwise, or reparameterisation, estimator

Suppose $z=g_\phi(\varepsilon)$ with $\varepsilon$ drawn from a fixed distribution. Then

$$
\nabla_\phi E_{q_\phi}f
=E_\varepsilon\big[\nabla_\phi g_\phi(\varepsilon)^{T}\,\nabla f(g_\phi(\varepsilon))\big].
$$

For a Gaussian, $z=\mu+L\varepsilon$. Now $f$ must be differentiable almost everywhere and regular enough to differentiate under the integral, local Lipschitz continuity with integrable constants being sufficient. Continuity cannot be dropped. Take $z=\theta+\varepsilon$, $\varepsilon\sim N(0,1)$ and $f(z)=1\{z>0\}$. The true derivative of $E f$ is the normal density $\varphi(\theta)>0$, yet the pathwise derivative is zero almost surely. All of the sensitivity sits on a jump of probability zero.

## A variance calculation

Let $z\sim N(\mu,\sigma^2)$, $f(z)=z^2$, and estimate the derivative in $\mu$, whose true value is $2\mu$. The one-sample estimators are

$$
\hat g_{\rm path}=2(\mu+\sigma\varepsilon),
\quad
\hat g_{\rm score}=\frac{(\mu+\sigma\varepsilon)^2\varepsilon}{\sigma}.
$$

Their variances are $4\sigma^2$ and

$$
\mathrm{Var}(\hat g_{\rm score})
=\frac{\mu^4}{\sigma^2}+14\mu^2+15\sigma^2 .
$$

```derivation
title: The score estimator's variance, with and without a baseline
---
The second moment is $E[(\mu+\sigma\varepsilon)^4\varepsilon^2]/\sigma^2$. Using $E\varepsilon^2=1$, $E\varepsilon^4=3$, $E\varepsilon^6=15$, the numerator is $\mu^4+18\mu^2\sigma^2+15\sigma^4$. Subtract $(2\mu)^2$.

The optimal constant baseline is $c^*=E[f\varepsilon^2]=\mu^2+3\sigma^2$. It reduces the variance by $(c^*)^2/\sigma^2$, leaving $8\mu^2+6\sigma^2$. This is still larger than $4\sigma^2$.
```

Without a baseline the score estimator blows up as $\sigma\to0$, exactly the regime of a concentrating posterior. It also changes if you add a constant to $f$, which leaves the true gradient untouched.

It is tempting to conclude that pathwise always wins. It does not. Take $f(z)=\sin(\omega z)$ with $z\sim N(0,1)$. The pathwise estimator $\omega\cos(\omega\varepsilon)$ has variance approaching $\omega^2/2$ for large $\omega$. The score estimator $\sin(\omega\varepsilon)\,\varepsilon$ has bounded variance, approaching $1/2$. Pathwise estimators pay for rough integrands; score estimators pay for large ones. A useful bound on the pathwise side follows from the Gaussian Poincaré inequality: for smooth $f$,

$$
\textstyle\sum_i\mathrm{Var}(\partial_i f)
\le\sigma^2\,E\,\|\nabla^2 f\|_F^2 .
$$

## The two are related by integration by parts

For $z\sim N(\mu,\sigma^2)$ the score in $\mu$ is $(z-\mu)/\sigma^2$, and Stein's lemma says

$$
E\Big[f(z)\,\frac{z-\mu}{\sigma^2}\Big]=E\big[f'(z)\big]
$$

for absolutely continuous $f$ with integrable derivative. The left side is the score estimator and the right side the pathwise one. They are two integrands with equal mean, so any affine combination

$$
\hat g_c=c\,\hat g_{\rm path}+(1-c)\,\hat g_{\rm score}
$$

is also unbiased, with variance quadratic in $c$ and minimised at

$$
c^*=\frac{\mathrm{Cov}(\hat g_{\rm score},\,\hat g_{\rm score}-\hat g_{\rm path})}{\mathrm{Var}(\hat g_{\rm score}-\hat g_{\rm path})}.
$$

This is the familiar control variate construction: the difference of the two estimators has known mean zero. In practice $c^*$ is estimated, and using the same draws to estimate and apply it introduces a small bias.

The same device gives derivatives in the variance. Applying Stein twice yields Price's theorem,

$$
\partial_{\sigma^2}E f(z)=\tfrac12 E\,f''(z),
$$

which trades a second derivative for an estimator that does not contain the noise $\varepsilon$ explicitly. For a quadratic $f$ it has zero variance, whereas the first-order pathwise estimator of the same quantity, $f'(z)\,\varepsilon/(2\sigma)$, does not. Derivative information of higher order buys variance reduction, at the cost of computing a Hessian.

## What the noise does to optimisation

Near an optimum $\phi^*$ with positive definite Hessian $A$, the recursion behaves like a discretised Ornstein-Uhlenbeck process. With a constant step $h$ the iterates do not converge: they fluctuate with covariance of order $h\,C$, where $C$ is the covariance of $\hat g$ at $\phi^*$. Halving the estimator's variance therefore permits, roughly, doubling the step for the same terminal accuracy. A variational fit that appears noisy may be perfectly well specified and simply have a poor estimator. Averaging the later iterates (Polyak-Ruppert averaging) reduces the fluctuation without any new gradient evaluations.

## Dimension

Let the coordinates of $z$ be independent and $f(z)=\sum_{i=1}^d h(z_i)$. The pathwise derivative in $\mu_i$ involves only $h'(z_i)$. The score estimator multiplies the whole of $f$ by the score of coordinate $i$, so the other $d-1$ terms enter as pure noise and the variance grows linearly in $d$, even with a constant baseline. Exploiting conditional independence (Rao-Blackwellisation) or using input-dependent baselines repairs this, but needs knowledge of structure that the pathwise method obtains from $\nabla f$ for free.

For the ELBO there is a further subtlety. The integrand $\log p(y,z)-\log q_\phi(z)$ depends on $\phi$ directly, and that direct dependence contributes the score of $q$, which has mean zero. Dropping it (Roeder, Wu and Duvenaud, 2017) keeps unbiasedness, and the remaining estimator has *zero* variance when $q$ equals the exact posterior, because $\log p(y,z)-\log q(z)$ is then constant in $z$.

## Implicit reparameterisation

Gamma, beta and von Mises variables have no convenient $g_\phi$. In one dimension, $u=F_\phi(z)$ is uniform, so hold $u$ fixed and differentiate implicitly:

$$
\nabla_\phi z=-\frac{\nabla_\phi F_\phi(z)}{q_\phi(z)} .
$$

One samples $z$ by any method and needs only the derivative of the CDF (Figurnov, Mohamed and Mnih, 2018). Check on the exponential with rate $\lambda$: $F=1-e^{-\lambda z}$ gives $dz/d\lambda=-z/\lambda$, as scaling predicts.

The formula is a transport statement. A velocity field $v=\partial_\phi z$ moving samples correctly as $\phi$ varies must satisfy the continuity equation

$$
\partial_\phi q_\phi+\nabla_z\!\cdot(q_\phi v)=0 .
$$

In one dimension the zero-flux condition determines $v$. In higher dimensions one may add any field $w$ with $\nabla\cdot(qw)=0$, so there is a whole family of unbiased pathwise estimators with different variances (Jankowiak and Obermeyer, 2018). Choosing among them is an optimal-control problem in disguise.

## Discrete variables

No pathwise derivative exists for a discrete $z$. Continuous relaxations (Jang, Gu and Poole, 2017; Maddison, Mnih and Teh, 2017) replace a categorical draw by a softened point on the simplex with a temperature parameter. These give the gradient of a *different* objective: the bias vanishes as the temperature goes to zero while the variance grows. Otherwise one returns to the score function with good control variates.

## Two sources of noise

With iid data the ELBO gradient is usually estimated with both a random draw from $q$ and a random **minibatch**, a subset of $n$ of the $N$ observations whose sum is scaled by $N/n$ (Hoffman et al., 2013, for the conjugate case). Unbiasedness survives, since the two sources of randomness are independent and the objective is linear in the data terms. The variance has a component from each, and increasing only the number of draws from $q$ cannot remove the subsampling part. For local latent variables one can go further and reparameterise the *linear predictor* rather than the parameters: if $a=x^Tw$ and $w$ is Gaussian, sample the scalar $a$ directly, independently per observation. This **local reparameterisation** (Kingma, Salimans and Welling, 2015) keeps the expectation and removes covariance between data points induced by sharing one draw of $w$, so the variance falls like $1/n$ again.

```card
title: Reparameterisation is not always better
body: For $f(z)=\sin(\omega z)$ with Gaussian $z$, the pathwise gradient variance grows like $\omega^2/2$ while the score-function variance stays near $1/2$.
```

```quiz
question: |-
  You add the constant $1000$ to $f$ in a problem using Gaussian $q$. What happens to the two estimators of $\nabla_\mu E f$?
options:
  - Both are unchanged
  - Both gain variance but stay unbiased
  - Pathwise is unchanged; score (no baseline) gains much variance
  - Score is unchanged; pathwise becomes biased
answer: 2
explain: |-
  The pathwise estimator sees only $\nabla f$. The score estimator gains a term $1000\,S$, which has mean zero but variance of order $10^6/\sigma^2$.
```

```quiz
question: |-
  $z=\theta+\varepsilon$ with standard normal $\varepsilon$, and $f(z)=1\{z>0\}$. The average of many pathwise gradient samples converges to what?
options:
  - $0$
  - $\varphi(\theta)$, the normal density
  - $\Phi(\theta)$, the normal CDF
  - It does not converge, having infinite variance
answer: 0
explain: |-
  Each sample is zero almost surely, so the average is zero although the true derivative is $\varphi(\theta)$. The interchange of derivative and integral fails.
```

```quiz
question: |-
  In dimension two, why is the velocity field in pathwise differentiation not unique?
options:
  - The CDF of a bivariate law does not exist
  - Only the flux divergence is fixed by the continuity equation
  - The score has non-zero mean in two dimensions
  - Gaussian reparameterisation is valid only in one dimension
answer: 1
explain: |-
  The continuity equation determines $\nabla\cdot(qv)$ only. Any divergence-free flux can be added without changing the evolution of the density.
```
