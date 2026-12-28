---
title: "Stochastic-gradient MCMC"
summary: "Minibatch Langevin samplers are cheap per step, but their invariant law is wrong by an amount that can be calculated."
minutes: 14
---
Write the target as $\pi\propto e^{-U}$ with

$$
U(\theta)=-\log p_0(\theta)+\sum_{i=1}^N\ell_i(\theta),
$$

where $\ell_i$ is the negative log-likelihood of observation $i$. A **minibatch** is a random subset of $n\ll N$ data points, and it yields the unbiased gradient estimate

$$
\hat g(\theta)=-\nabla\log p_0(\theta)+\frac Nn\sum_{i\in S}\nabla\ell_i(\theta).
$$

## SGLD

The Langevin diffusion $d\theta=-\nabla U\,dt+\sqrt2\,dB_t$ has invariant density $\pi$ under standard conditions. **Stochastic gradient Langevin dynamics** (Welling and Teh, 2011) applies Euler-Maruyama with the noisy gradient and no accept-reject step:

$$
\theta_{k+1}=\theta_k-h\,\hat g_k(\theta_k)+\sqrt{2h}\,\xi_k .
$$

The injected noise has variance of order $h$, while the gradient noise enters with variance of order $h^2$. So as $h\to0$ the latter is negligible. With step sizes $\sum h_k=\infty$, $\sum h_k^2<\infty$ and stability conditions, step-weighted averages are consistent (Teh, Thiery and Vollmer, 2016). In practice $h$ is held fixed, and then there is bias.

## Bias with a constant step

Take $U=a\theta^2/2$, so the true variance is $1/a$, and suppose $\hat g=a\theta+\eta$ with $\eta$ independent, mean zero, variance $V$. The recursion is a stationary AR(1) when $0<ha<2$:

$$
\theta_{k+1}=(1-ha)\theta_k-h\eta_k+\sqrt{2h}\,\xi_k .
$$

Solving $v=(1-ha)^2v+h^2V+2h$ gives

$$
v=\frac1a\cdot\frac{1+hV/2}{1-ha/2}.
$$

The denominator is discretisation error, present even with exact gradients. The numerator is minibatch noise. Both inflate the variance, while the mean is unbiased here.

Now insert the scaling. Typically $a=O(N)$, stability forces $h=c/N$, and with plain subsampling (no control variates) $V=O(N^2/n)$. Hence $hV=O(N/n)$: unless the batch is a sizeable fraction of the data, the gradient noise dominates the injected noise and the stationary spread reflects the optimiser, not the posterior (Brosse, Durmus and Moulines, 2018). Mandt, Hoffman and Blei (2017) exploit this deliberately, tuning plain SGD to act as a crude approximate sampler.

One can subtract the excess by injecting noise with covariance $2hI-h^2\hat V$, when that is positive semidefinite. This needs a good estimate of $V$, and $\eta$ is only approximately Gaussian.

## Control variates

Choose a point $\hat\theta$ near the mode, compute $\nabla U(\hat\theta)$ once over all data, and use

$$
\begin{aligned}
\hat g_{\rm cv}={}&\nabla U(\hat\theta)-\nabla\log p_0(\theta)+\nabla\log p_0(\hat\theta)\\
&+\frac Nn\sum_{i\in S}\big[\nabla\ell_i(\theta)-\nabla\ell_i(\hat\theta)\big].
\end{aligned}
$$

It remains unbiased. If each $\nabla\ell_i$ is $L$-Lipschitz and the batch is drawn with replacement,

$$
E\|\hat g_{\rm cv}-\nabla U\|^2\le\frac{N^2L^2}{n}\|\theta-\hat\theta\|^2 .
$$

Near a concentrated posterior in dimension $d$, $\|\theta-\hat\theta\|^2=O(d/N)$, so the noise is $O(Nd/n)$ and $h$ times it is $O(d/n)$, independent of $N$ (Baker et al., 2019). In the Gaussian toy model with identical curvature for all observations, the noise vanishes altogether. The method helps little for multimodal or diffuse targets, where no single $\hat\theta$ is nearby.

## Adding momentum

Underdamped Langevin dynamics augments the state with momentum $r$:

$$
\begin{aligned}
d\theta&=r\,dt,\\
dr&=-\nabla U\,dt-\gamma r\,dt+\sqrt{2\gamma}\,dB_t,
\end{aligned}
$$

with invariant density proportional to $\exp(-U-\|r\|^2/2)$. Its smoother paths allow smaller discretisation error for strongly log-concave targets, with better dimension dependence than the overdamped scheme (Cheng et al., 2018).

Chen, Fox and Guestrin (2014) showed that naive Hamiltonian dynamics with a minibatch gradient does not preserve $\pi$: the noise steadily adds entropy. Their **SGHMC** keeps friction. One Euler step has gradient noise variance $h^2V=2h\,(hV/2)$, so one treats $B=hV/2$ as friction-matched noise already supplied and injects only $2h(\gamma-\hat B)$, which requires $\gamma\ge\hat B$. Ma, Chen and Fox (2015) give the general recipe: all diffusions with the right invariant law arise from choosing a positive semidefinite diffusion matrix and a skew-symmetric circulation.

## Preconditioning and step-size schedules

Posterior curvature in networks varies over orders of magnitude, and the stable step is set by the stiffest direction while mixing is set by the flattest. A preconditioner $G(\theta)$ helps, but if it depends on position the drift needs a correction:

$$
d\theta=\big(-G\nabla U+\nabla\!\cdot G\big)dt+\sqrt{2G}\,dB_t,
$$

where $(\nabla\cdot G)_i=\sum_j\partial_jG_{ij}$. Omitting that term, as some adaptive schemes do for cheapness, changes the invariant density. It is the same term that distinguishes the Itô Fokker-Planck operator for multiplicative noise from the naive guess.

With decreasing steps there is a trade-off between bias, which favours small $h_k$, and Monte Carlo variance, which favours large total integration time $\sum h_k$. For SGLD the optimal polynomial schedule is $h_k\propto k^{-1/3}$, giving mean squared error of order $K^{-2/3}$ after $K$ steps (Teh, Thiery and Vollmer, 2016). That is slower than the $K^{-1}$ of Metropolis-corrected MCMC, but each step costs $n$ rather than $N$ likelihood terms, so at modest accuracy the comparison can favour SGLD.

Diagnostics need the same care. Effective sample size describes autocorrelation around whatever law the chain has, and is blind to bias: a large step can raise the ESS while moving the invariant law further from $\pi$. The kernel Stein discrepancy compares samples with the target using only $\nabla\log\pi$ (Gorham and Mackey, 2017), so it can detect such bias, though evaluating the score in full costs a pass over the data.

## Why minibatch Metropolis fails

Could one simply correct with an accept-reject step using a minibatch estimate $\hat\Delta$ of $\Delta=U(\theta')-U(\theta)$? Even if $\hat\Delta$ is unbiased, $e^{-\hat\Delta}$ is not. If $\hat\Delta\sim N(\Delta,s^2)$ then

$$
E\,e^{-\hat\Delta}=e^{-\Delta+s^2/2},
$$

and $E\min(1,e^{-\hat\Delta})$ does not satisfy detailed balance with respect to $\pi$. With $s^2$ potentially of order $N^2/n$ times a squared step, the error need not be small. Pseudo-marginal MCMC (Andrieu and Roberts, 2009) is exact when one has a non-negative unbiased estimate of the *density*, not of its logarithm; a product over all data does not arise from a subsample for free.

```derivation
title: The penalty method, when the noise is known and Gaussian
---
Suppose $D=\hat\Delta+s^2/2$ with $\hat\Delta\sim N(\Delta,s^2)$, $s^2$ known and the same for the forward and reverse moves. Accept with probability $\min(1,e^{-D})$. Then $D\sim N(\Delta+s^2/2,s^2)$, and completing the square shows that the average acceptance $A(\Delta)$ satisfies

$$
A(\Delta)=e^{-\Delta}A(-\Delta),
$$

which is detailed balance (Ceperley and Dewing, 1999). The penalty $s^2/2$ lowers acceptance sharply when the noise is large, and estimating $s^2$ from the batch destroys exactness.
```

Exact subsampling schemes exist but need extra structure such as global bounds on the $\ell_i$ (Bardenet, Doucet and Holmes, 2017, give a critical review). For deep networks, practical SG-MCMC is a biased sampler exploring one region of a highly multimodal target. Treat its output as such.

## A statistical reading of the noise

The covariance of the minibatch gradient is, up to scaling, the empirical covariance of per-observation scores. At a well-specified mode the latter estimates the Fisher information, so $V\approx(N^2/n)I_1$ while the posterior precision is $a\approx NI_1$, with $I_1$ the information per observation. Then $hV\approx ha\,(N/n)$. Stability bounds $ha$ but says nothing to make $N/n$ small. Under misspecification the score covariance and the Hessian differ, the two matrices in the sandwich estimator, and the stationary spread of constant-step SGD mixes them in a way that matches neither the Bayesian posterior nor the sandwich law without a specifically tuned preconditioner. The gradient noise is also state-dependent and can be heavy-tailed early in training, so the Gaussian, constant-variance analysis above is a local approximation.

The same analysis extends to matrices. For a quadratic target and linear recursion the stationary covariance solves a discrete Lyapunov equation, and noise in stiff and flat directions is inflated by different factors, so a single temperature correction cannot undo it.

```card
title: The SGLD variance formula
body: For a Gaussian target of precision $a$, constant-step SGLD with gradient noise variance $V$ has stationary variance $a^{-1}(1+hV/2)/(1-ha/2)$.
```

```quiz
question: |-
  With exact gradients ($V=0$), step $h$ and $a=1$, what is the stationary variance of unadjusted Langevin for $h=0.5$?
options:
  - $1$
  - $0.75$
  - $4/3$
  - $2$
answer: 2
explain: |-
  $1/(1-h/2)=1/0.75=4/3$. Removing minibatching does not remove discretisation bias; a Metropolis correction would.
```

```quiz
question: |-
  $N$ grows, $n$ is fixed, $h=c/N$, and there are no control variates. What happens to the relative variance inflation $hV/2$?
options:
  - It vanishes like $1/N$
  - It stays bounded and independent of $N$
  - It grows like $N$
  - It grows like $N^2$
answer: 2
explain: |-
  $V=O(N^2/n)$, so $hV=O(N/n)$. The shrinking step does not keep up with the growing gradient noise.
```

```quiz
question: |-
  Control variates use a reference point $\hat\theta$ far from where the chain spends its time. What is the consequence?
options:
  - The estimator becomes biased
  - It stays unbiased but may be noisier than the plain estimator
  - The chain cannot leave the region near $\hat\theta$
  - The variance bound improves with distance
answer: 1
explain: |-
  Unbiasedness holds for any fixed $\hat\theta$. The variance scales with $\|\theta-\hat\theta\|^2$, so a poor reference can be worse than none.
```
