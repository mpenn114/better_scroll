---
title: Stochastic approximation, the ODE method and TD(0)
summary: 'Noisy iterations with vanishing step sizes track an ODE, which turns convergence of TD learning into a stability question.'
minutes: 12
---

## Learning without a model

Dynamic programming needs $P$. Now suppose we only see transitions. We want to solve $V=T^\pi V$ when each evaluation of the right hand side is corrupted by sampling noise. Robbins and Monro (1951) posed the general problem: find a root of $h$ from noisy evaluations. Their recursion is

$$
\theta_{n+1}=\theta_n+\alpha_n\big(h(\theta_n)+M_{n+1}\big),
$$

where $M_{n+1}$ is noise. The running mean is the case $\alpha_n=1/(n+1)$, $h(\theta)=\mu-\theta$. Stochastic gradient descent (SGD), which fits a model by stepping along the gradient of the loss on a random subsample, is the case $h=-\nabla L$.

## The ODE method

Regard $\alpha_n$ as a time increment, $t_n=\sum_{k<n}\alpha_k$. The recursion is an Euler scheme for $\dot\theta=h(\theta)$ with noise added. As steps shrink, the noise over any fixed time window averages out.

**Theorem** (in the form given by Benaïm and by Borkar). Assume

- $h$ is Lipschitz;
- $\sum\alpha_n=\infty$ and $\sum\alpha_n^2<\infty$;
- $M_{n}$ is a martingale difference sequence with $\mathbb E[\|M_{n+1}\|^2\mid\mathcal F_n]\le K(1+\|\theta_n\|^2)$;
- $\sup_n\|\theta_n\|<\infty$ almost surely.

Then almost surely $\theta_n$ converges to a compact, connected, internally chain transitive invariant set of $\dot\theta=h(\theta)$. In particular, if the ODE has a globally asymptotically stable equilibrium $\theta^*$, then $\theta_n\to\theta^*$.

Chain transitivity is a form of recurrence under arbitrarily small perturbations; it allows limit cycles, not only points.

```derivation
title: Sketch of why the iterates shadow the ODE
---
Bounded iterates make the conditional noise variance bounded (localise with a stopping time to be rigorous). Then $N_n=\sum_{k<n}\alpha_kM_{k+1}$ is a martingale with summable conditional variances, since $\sum\alpha_k^2<\infty$, so it converges almost surely. Hence

$$
\sup_{m\ge n}\Big\|\sum_{k=n}^{m}\alpha_kM_{k+1}\Big\|\to0 .
$$

Interpolate $\theta_n$ linearly in the time $t_n$. Over a window of fixed length $L$ after $t_n$, compare with the ODE solution started at $\theta_n$. The difference consists of the Euler discretisation error, of order $\sum\alpha_k^2$ over the tail, and the noise term above. Both vanish, and Gronwall's inequality bounds their amplification by $e^{CL}$. So the interpolated path is an asymptotic pseudotrajectory of the flow, and limit sets of such paths are internally chain transitive.
```

The step conditions have distinct jobs. Divergent $\sum\alpha_n$ lets the algorithm travel arbitrarily far in ODE time, so it cannot stall short of the root. Square summability kills the noise. Boundedness is a real assumption; one route to it (Borkar and Meyn, 2000) is to check that the origin is asymptotically stable for the rescaled limit $\dot\theta=\lim_{c\to\infty}h(c\theta)/c$.

## TD(0)

To evaluate $\pi$, observe $(s_n,r_n,s_{n+1})$ and form the **temporal difference**

$$
\delta_n=r_n+\gamma V_n(s_{n+1})-V_n(s_n).
$$

TD(0) updates only the visited state: $V_{n+1}(s_n)=V_n(s_n)+\alpha_n\delta_n$. It uses its own current estimate inside the target, which is called **bootstrapping**. Compare Monte Carlo, which regresses on the full observed return: unbiased, but with variance accumulating along the whole trajectory.

Take $s_n$ i.i.d. from $\mu$, with $\mu(s)>0$. Then the noise really is a martingale difference and, with $D=\mathrm{diag}(\mu)$, the mean field is

$$
h(V)=D\,(r_\pi+\gamma P_\pi V-V).
$$

Along a single trajectory the noise is Markov, not a martingale difference. The conclusion survives for an ergodic chain, with $\mu$ its stationary law, but needs the Markov-noise theory (Benveniste, Métivier and Priouret, 1990).

Is the ODE stable? Put $e=V-V^\pi$, so $\dot e=-D(I-\gamma P_\pi)e$. Let $\mu$ be **stationary** for $P_\pi$. Jensen gives $\|P_\pi e\|_\mu\le\|e\|_\mu$, hence

$$
\begin{aligned}
\frac{d}{dt}\tfrac12\|e\|_2^2
&=-\langle e,(I-\gamma P_\pi)e\rangle_\mu\\
&\le-(1-\gamma)\|e\|_\mu^2 .
\end{aligned}
$$

So the Euclidean norm is a Lyapunov function and TD(0) converges. In the tabular case stationarity is not actually needed: $D(I-\gamma P_\pi)$ is a nonsingular M-matrix for any positive $D$, so its eigenvalues have positive real part. With shared parameters this generosity disappears.

## Rates

Almost sure convergence can be painfully slow. One state, reward $r$, $\alpha_n=1/n$: the error obeys

$$
e_{n+1}=\Big(1-\frac{1-\gamma}{n}\Big)e_n,
$$

so $e_n\sim Cn^{-(1-\gamma)}$. At $\gamma=0.99$, reducing the error tenfold takes a factor of $10^{100}$ in $n$. In general, for $\alpha_n=c/n$ near a linear stable root, the usual $n^{-1/2}$ central limit theorem requires $c\lambda>\frac12$, where $\lambda$ is the smallest real part among eigenvalues of the matrix in $\dot e=-Ae$. The standard cure is **Polyak-Ruppert averaging**: use larger steps $\alpha_n\propto n^{-a}$, $a\in(\frac12,1)$, and report the average iterate. Under regularity conditions this attains the covariance $A^{-1}\Sigma A^{-\top}$ without tuning $c$, with $\Sigma$ the noise covariance. You will recognise the sandwich form from M-estimation.

## Where the central limit theorem comes from

Take the linear recursion with error $e_n$, mean field $-Ae$, i.i.d. noise of covariance $\Sigma$, and $\alpha_n=c/n$. Rescale $Z_n=\sqrt n\,e_n$. To leading order,

$$
\begin{aligned}
Z_{n+1}&\approx Z_n-\frac1n\big(cA-\tfrac12I\big)Z_n\\
&\quad+\frac{c}{\sqrt n}M_{n+1}.
\end{aligned}
$$

This is an Euler scheme for an Ornstein-Uhlenbeck process in the time $\log n$. It has a stationary law only if $cA-\frac12I$ has eigenvalues with positive real part, which is the condition above, and the stationary covariance $\Lambda$ solves the Lyapunov equation

$$
\begin{aligned}
\big(cA-\tfrac12I\big)\Lambda
&+\Lambda\big(cA-\tfrac12I\big)^\top\\
&=c^2\Sigma .
\end{aligned}
$$

In one dimension, with $A=\lambda$ and $\Sigma=\sigma^2$, the variance is $c^2\sigma^2/(2c\lambda-1)$. It is minimised at $c=1/\lambda$, giving $\sigma^2/\lambda^2$, which is exactly the Polyak-Ruppert value. Averaging therefore achieves automatically what the scalar step size would need knowledge of $\lambda$ to achieve. In several dimensions no scalar $c$ suffices; one would need the matrix gain $A^{-1}$, a stochastic Newton method.

For TD(0), $\lambda$ is of order $(1-\gamma)\min_s\mu(s)$ in the worst case. Long horizons and rarely visited states both make the mean field nearly flat in some direction.

## What TD converges to on finite data

Suppose you have a fixed batch of episodes and cycle over it until convergence, with small steps. Monte Carlo returns, at each state, the average of the observed returns. Batch TD(0) returns the value function of the empirical Markov chain: estimate transition frequencies and mean rewards by maximum likelihood, then solve the Bellman equation exactly. Sutton (1988) introduced TD methods, and this certainty-equivalence reading is the clearest statement of what bootstrapping does.

The difference is a modelling assumption. TD uses the Markov property to pool information: a transition into state $s'$ borrows everything ever observed after $s'$, including from other episodes. If the state really is Markov this is usually much more efficient. If it is not, because relevant history has been omitted, TD is confidently wrong while Monte Carlo remains a valid estimate of the return. The intermediate family TD($\lambda$) interpolates by mixing returns truncated at different lengths with geometric weights.

## Reading stability off the ODE

The method separates two questions that are easily confused. *Where* can the algorithm settle is answered by the equilibria of $h$, a statement about the fixed point equation. *Whether* it gets there is answered by the flow, which depends on how updates are weighted. Multiplying $h$ by a positive diagonal matrix, as changing the sampling distribution does, leaves every equilibrium in place and can turn a stable one into an unstable one. For a Jacobian $J$, stability of $J$ does not imply stability of $DJ$ for positive diagonal $D$. The M-matrix structure of tabular evaluation is a special protection against this.

The same lens covers SGD. There $h=-\nabla L$, $L$ itself is a Lyapunov function, and under the conditions above the iterates approach the set of stationary points. TD(0) is in general not of this form, because $D(\gamma P_\pi-I)$ is not symmetric unless the chain has special structure such as reversibility with $\mu$ stationary, so it need not be the gradient of anything.

```card
title: A step size that satisfies the theorem and is useless
body: |-
  With $\alpha_n=1/n$ and $\gamma=0.99$, the deterministic error of TD(0) decays like $n^{-0.01}$. Gaining one decimal place costs a factor $10^{100}$ in data.
```

```quiz
question: |-
  You use $\alpha_n=1/n^2$. What goes wrong?
options:
  - 'The noise no longer averages out'
  - 'The total ODE time is finite, so the iterates may stop short of the root'
  - 'The mean field is no longer Lipschitz'
  - 'The noise stops being a martingale difference'
answer: 1
explain: |-
  $\sum1/n^2<\infty$, so the algorithm only integrates the ODE for a finite time. It converges, but generally to the wrong random point.
```

```quiz
question: |-
  A constant step size $\alpha$ is used in a stable linear problem with persistent noise. What is the long-run behaviour?
options:
  - 'Almost sure convergence, only faster'
  - 'Divergence with probability one'
  - 'Fluctuation around the root with variance of order $\alpha$'
  - 'Convergence to a biased point with no fluctuation'
answer: 2
explain: |-
  The iterates form a stationary autoregression for small $\alpha$. Its mean is the root in the linear case with exogenous noise, and its covariance is of order $\alpha$.
```

```quiz
question: |-
  Why is stationarity of $\mu$ used in the Lyapunov argument?
options:
  - 'To make $P_\pi$ non-expansive in the $\mu$-weighted norm'
  - 'To make the rewards bounded'
  - 'To make $\sum\alpha_n$ diverge'
  - 'To make $V^\pi$ exist'
answer: 0
explain: |-
  $\sum_s\mu(s)P_\pi(s'\mid s)=\mu(s')$ is what turns Jensen's inequality into $\|P_\pi e\|_\mu\le\|e\|_\mu$.
```
