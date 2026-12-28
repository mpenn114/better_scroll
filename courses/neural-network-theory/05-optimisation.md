---
title: What gradient descent does
summary: Stationary points, SGD as a diffusion, why it is not posterior sampling, and the edge of stability.
minutes: 15
---
## The problem

Let $R(\theta)=\frac1n\sum_{i=1}^n\ell_i(\theta)$ be the average loss over the training data. **Gradient descent** (GD) iterates

$$
\theta_{k+1}=\theta_k-\eta\nabla R(\theta_k),
$$

where the step size $\eta$ is called the **learning rate**. For networks $R$ is not convex. What can be said?

## Guarantees without convexity

If $\nabla R$ is $\Lambda$-Lipschitz, Taylor's theorem gives the **descent lemma**

$$
\begin{aligned}
R(\theta_{k+1})\le{}&R(\theta_k)\\
&-\eta\big(1-\tfrac{\eta\Lambda}{2}\big)\lVert\nabla R(\theta_k)\rVert^2 .
\end{aligned}
$$

Telescoping, for $\eta<2/\Lambda$ and $R$ bounded below, the gradients tend to zero. That gives stationarity only: perhaps a saddle.

Saddles are less dangerous than they look. Lee, Simchowitz, Jordan and Recht (2016) showed that for $R\in C^2$ and $\eta<1/\Lambda$, the set of initial points from which GD converges to a **strict** saddle (one with a negative Hessian eigenvalue) has measure zero. It is a stable-manifold theorem argument. It does not bound how long escape takes, which can be very long.

For global convergence, a useful condition is the Polyak-Łojasiewicz inequality

$$
\tfrac12\lVert\nabla R\rVert^2\ge\mu\,(R-R^*),
$$

with $R^*=\inf R$ and $\mu>0$. Combined with the descent lemma and $\eta\le1/\Lambda$,

$$
R(\theta_{k+1})-R^*\le(1-\eta\mu)\,\big(R(\theta_k)-R^*\big).
$$

No convexity is needed. For squared loss with far more parameters than data points, the inequality holds wherever the Jacobian of the fitted values has smallest singular value bounded away from zero. This underlies several convergence proofs for very wide networks, though global Lipschitz constants typically do not exist and the argument is made locally.

## Stochastic gradients

In practice each step uses a random **mini-batch** of $B$ observations: **stochastic gradient descent** (SGD). Sampling with replacement,

$$
\theta_{k+1}=\theta_k-\eta\big[\nabla R(\theta_k)+\xi_k\big],
$$

with $\mathbb E\xi_k=0$ and $\mathrm{Cov}\,\xi_k=\Sigma(\theta_k)/B$, where $\Sigma$ is the covariance of per-observation gradients. For small $\eta$, with time $t=k\eta$, this is approximated by

$$
d\theta=-\nabla R\,dt+\sqrt{\eta/B}\;\Sigma(\theta)^{1/2}\,dW_t .
$$

Li, Tai and E (2017) made this precise as a **weak** approximation: expectations of smooth test functions agree up to $O(\eta)$ over a fixed finite time horizon, under smoothness and growth conditions. Note that the noise scale depends on $\eta/B$, which motivates scaling the two together.

## Is this Langevin sampling?

It is tempting to argue as follows. Langevin dynamics $d\theta=-\nabla R\,dt+\sqrt{2T}\,dW$ has invariant density proportional to $e^{-R/T}$. With $R$ a penalised negative log-likelihood per observation, the posterior is $e^{-nR}$, so $T=1/n$. If $\Sigma=s^2I$, SGD is Langevin with $T=\eta s^2/(2B)$, and choosing $\eta=2B/(ns^2)$ samples the posterior.

Every step of that hides a failure.

**The noise is not isotropic.** For a well-specified model near the maximum likelihood estimate, $\Sigma$ is approximately the Fisher information, which also approximates the Hessian $H$ of $R$. Take $\Sigma=H$.

```derivation
title: Stationary covariance when noise matches curvature
---
Near the minimum, with $\theta$ measured from it,

$$
d\theta=-H\theta\,dt+\sqrt{\eta/B}\;H^{1/2}dW .
$$

This is an Ornstein-Uhlenbeck process. Its stationary covariance $V$ solves the Lyapunov equation

$$
HV+VH=\frac{\eta}{B}H .
$$

For positive definite $H$ the unique solution is $V=\frac{\eta}{2B}I$.
```

So SGD then has stationary covariance **isotropic**, while the Laplace approximation to the posterior has covariance $H^{-1}/n$. No scalar choice of $\eta$ fixes that unless $H$ is a multiple of $I$. Mandt, Hoffman and Blei (2017) showed that a suitable matrix preconditioner is needed.

**The noise is state dependent and degenerate.** $\Sigma$ has rank at most $n-1$, far below the parameter count. At a point that interpolates the data, so that every $\nabla\ell_i=0$, the noise vanishes entirely. Such points can trap SGD, which is nothing like a posterior. With state-dependent diffusion the invariant density is not $e^{-R/T}$ in any case.

**Discretisation.** For one dimension with curvature $\lambda$ and gradient noise variance $s^2/B$, the exact stationary variance of the recursion is

$$
V=\frac{\eta s^2}{B\lambda(2-\eta\lambda)},
$$

which matches the SDE only when $\eta\lambda\ll1$. And the weak approximation is for finite times, not automatically for invariant measures.

If you want posterior samples, stochastic gradient Langevin dynamics (Welling and Teh, 2011) **injects** noise of the right variance and decays the step size. SGD by itself is not that algorithm.

## Conditioning, momentum and weight decay

On a quadratic with Hessian eigenvalues in $[\mu,\Lambda]$ and condition number $\kappa=\Lambda/\mu$, the best fixed step size for GD contracts the error by $(\kappa-1)/(\kappa+1)$ per step. Polyak's **heavy-ball momentum**, which adds a multiple of the previous step $\theta_k-\theta_{k-1}$, improves this asymptotically to $(\sqrt\kappa-1)/(\sqrt\kappa+1)$ with tuned constants. It is a discretised damped oscillator. The guarantee is for quadratics; with the same tuning it can fail on general strongly convex functions.

**Adaptive** methods such as Adam (Kingma and Ba, 2015) divide each coordinate of a momentum-averaged gradient by a running root mean square of past gradients. This is a diagonal preconditioner, though not an estimate of the Hessian.

Weight decay interacts with preconditioning. A prior $\theta\sim N(0,\tau^2I)$ adds $\lVert\theta\rVert^2/(2n\tau^2)$ to $R$, and the MAP estimate does not depend on how you optimise. But shrinking each parameter by a constant factor per step ("decoupled" decay, as in AdamW; Loshchilov and Hutter, 2019) is equivalent to that penalty only for plain SGD. Under Adam the two differ, so the method popular in practice is not quite optimising the log-posterior you might write down.

## What the noise might still do

Failure as a sampler does not make SGD noise irrelevant. Because its covariance varies across parameter space, it can push the iterates away from regions where per-observation gradients disagree strongly, and towards regions where they are small. Arguments of this kind are used to explain why small batches sometimes generalise better than large ones. They are suggestive, but the empirical effect depends heavily on how step size and training time are matched between the runs being compared, and no general theorem turns "more noise" into "lower test error". Treat it as a hypothesis.

A useful habit is to ask of any claim about SGD which limit it takes: step size to zero at fixed time, time to infinity at fixed step size, or both together. These need not commute. The diffusion approximation above is justified for the first only.

## The edge of stability

On a quadratic with Hessian $H$, GD multiplies the error along an eigenvector with eigenvalue $\lambda$ by $1-\eta\lambda$. It diverges if $\lambda>2/\eta$. The largest eigenvalue is the **sharpness**.

Classical advice is therefore to keep $\eta<2/\Lambda$. Cohen and others (2021) found **empirically** that full-batch GD on networks does something else. The sharpness rises during training ("progressive sharpening") until it reaches about $2/\eta$, then hovers at or just above it. The loss oscillates over short times yet decreases over long ones. The descent lemma's hypothesis is simply not satisfied along the trajectory.

A toy model suggests why this need not be fatal (the idea is developed by Damian, Nichani and Lee, 2023). Let $x$ be the sharp direction and $y$ another, with

$$
R=\tfrac12 S(y)\,x^2+F(y),\qquad S'>0 .
$$

Then $x_{k+1}=(1-\eta S(y_k))x_k$, while

$$
y_{k+1}=y_k-\eta F'(y_k)-\tfrac\eta2S'(y_k)\,x_k^2 .
$$

Suppose $F'<0$, so the loss pushes $y$ up and sharpens. Once $S>2/\eta$, $x$ oscillates with growing amplitude. The last term then pushes $y$ down, reducing $S$ below $2/\eta$, after which $x$ decays. Third-order structure that a quadratic model discards provides negative feedback. This is a heuristic for general networks; rigorous results need extra assumptions.

```quiz
question: |-
  GD runs on $R(\theta)=\tfrac12\lambda\theta^2$ with $\lambda=10$. For which step size do the iterates oscillate in sign yet still converge?
options:
  - $\eta=0.05$
  - $\eta=0.25$
  - $\eta=0.2$
  - $\eta=0.15$
answer: 3
explain: |-
  The multiplier is $1-10\eta$. At $0.15$ it is $-0.5$: alternating and contracting. At $0.05$ it is positive, at $0.2$ it is $-1$, at $0.25$ it diverges.
```

```quiz
question: |-
  A network fits every training point exactly, with each per-observation gradient zero. What does plain SGD (no weight penalty, no added noise) do there?
options:
  - Stays put exactly
  - Diffuses around the point at temperature $\eta/(2B)$
  - Drifts towards the posterior mean
  - Escapes because mini-batch noise never vanishes
answer: 0
explain: |-
  Every mini-batch gradient is zero, so there is neither drift nor noise. A Langevin sampler would keep moving.
```

```quiz
question: |-
  In the model with $\Sigma=H$ and $H=\mathrm{diag}(100,1)$, what is the ratio of SGD's stationary standard deviations in the two directions (SDE approximation)?
options:
  - 1 to 10
  - 1 to 1
  - 10 to 1
  - 1 to 100
answer: 1
explain: |-
  $V=(\eta/2B)I$. The posterior would have standard deviations in ratio 1 to 10. Stronger pull in the stiff direction is exactly offset by stronger noise.
```

```card
title: Training on a knife edge
body: |-
  Empirically, full-batch gradient descent on neural networks drives the largest Hessian eigenvalue up to about $2/\eta$, the classical divergence threshold, and then stays there while the loss keeps falling.
```
