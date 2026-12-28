---
title: Q-learning, function approximation and the deadly triad
summary: 'Tabular Q-learning converges, but bootstrapping with shared parameters and off-policy data can diverge in a two-state example.'
minutes: 12
---

## Tabular Q-learning

Recall that $Q^*$ solves $Q=HQ$, where

$$
(HQ)(s,a)=r(s,a)+\gamma\,\mathbb E\max_bQ(s',b),
$$

a $\gamma$-contraction in the sup norm. **Q-learning** (Watkins, 1989) is stochastic approximation for this equation. On observing $(s,a,r,s')$,

$$
\begin{aligned}
Q(s,a)&\leftarrow Q(s,a)+\alpha\,\delta,\\
\delta&=r+\gamma\max_bQ(s',b)-Q(s,a).
\end{aligned}
$$

**Theorem** (Watkins and Dayan, 1992; Tsitsiklis, 1994; Jaakkola, Jordan and Singh, 1994). In a finite MDP with $\gamma<1$ and bounded reward variance, suppose every pair $(s,a)$ is updated infinitely often with step sizes satisfying the Robbins-Monro conditions pair by pair. Then $Q_n\to Q^*$ almost surely.

The algorithm is **off-policy**: the data may come from any sufficiently exploratory behaviour, while the limit describes the optimal policy. The theorem gives no rate, and "infinitely often" hides the entire exploration problem.

There is also a finite-sample bias. For noisy estimates, $\mathbb E\max_b\hat Q_b\ge\max_b\mathbb E\hat Q_b$, the winner's curse. Double Q-learning (van Hasselt, 2010) selects the maximiser with one independent estimate and evaluates it with another.

## Sharing parameters

With huge state spaces we cannot keep a table. We posit $Q_\theta$. In the **linear** case $Q_\theta=\phi(s,a)^\top\theta$ for fixed features $\phi$. A **neural network** learns features too: it composes affine maps with fixed componentwise nonlinearities, and $\theta$ collects all the matrices and offsets. The usual update is

$$
\theta\leftarrow\theta+\alpha\,\delta\,\nabla_\theta Q_\theta(s,a).
$$

This is called a **semi-gradient**: it differentiates the prediction but treats the target, which also depends on $\theta$, as a constant. It is not the gradient of any fixed objective in general, so the reassurance of SGD is absent.

## The projected Bellman equation

Take linear policy evaluation, $V_\theta=\Phi\theta$ with $\Phi$ of full column rank. $T^\pi V_\theta$ usually leaves the span of $\Phi$. The mean TD(0) update vanishes where

$$
\Phi\theta=\Pi_\mu T^\pi\Phi\theta,
$$

with $\Pi_\mu$ the orthogonal projection onto that span in $L^2(\mu)$ and $\mu$ the distribution of updated states. Equivalently $A\theta=b$, where

$$
\begin{aligned}
A&=\Phi^\top D(I-\gamma P_\pi)\Phi,\\
b&=\Phi^\top Dr_\pi,\quad D=\mathrm{diag}(\mu),
\end{aligned}
$$

and the mean dynamics are $\dot\theta=b-A\theta$.

**Theorem** (Tsitsiklis and Van Roy, 1997). If $\mu$ is the stationary distribution of an ergodic $P_\pi$ (**on-policy** sampling), then $A$ is positive definite in the quadratic form sense, TD(0) with Robbins-Monro steps converges to the unique $\theta^*$, and

$$
\|\Phi\theta^*-V^\pi\|_\mu\le\frac{\|\Pi_\mu V^\pi-V^\pi\|_\mu}{\sqrt{1-\gamma^2}} .
$$

```derivation
title: Stability and the error bound
---
Stationarity makes $P_\pi$ non-expansive in $L^2(\mu)$, so with $v=\Phi x$,

$$
x^\top Ax=\langle v,(I-\gamma P_\pi)v\rangle_\mu\ge(1-\gamma)\|v\|_\mu^2>0.
$$

For the bound, write $V_*=\Phi\theta^*$ and $V=V^\pi$. By Pythagoras,

$$
\|V_*-V\|^2=\|V_*-\Pi V\|^2+\|\Pi V-V\|^2 .
$$

Since $V_*=\Pi T^\pi V_*$, $V=T^\pi V$, and $\Pi$ is non-expansive,

$$
\|V_*-\Pi V\|\le\|T^\pi V_*-T^\pi V\|\le\gamma\|V_*-V\|.
$$

Substitute and rearrange.
```

## Divergence in two states

Let $V_\theta(1)=\theta$ and $V_\theta(2)=2\theta$. Under the target policy both states move to state 2, and all rewards are zero. The truth $V=0$ is exactly representable by $\theta=0$. If updates are applied to state 1 with probability $\mu_1$ and state 2 otherwise, the expected update direction is

$$
\begin{aligned}
h(\theta)=\theta\big[&\mu_1(2\gamma-1)\\
&-4(1-\mu_1)(1-\gamma)\big].
\end{aligned}
$$

The coefficient is positive exactly when

$$
\mu_1>\frac{4(1-\gamma)}{3-2\gamma}.
$$

At $\gamma=0.9$ that is $\mu_1>1/3$, so even uniform weighting diverges. On-policy, the chain sits in state 2, $\mu_1=0$, and the iteration is stable. Smaller steps do not help: with $\sum\alpha_n=\infty$ the instability of the ODE is faithfully reproduced. No noise is involved.

The mechanism: raising $\theta$ to move $V(1)$ towards $2\gamma\theta$ also raises the target. On-policy sampling would visit state 2 often enough to pull it back down. Sutton and Barto call the combination of **function approximation, bootstrapping and off-policy training** the deadly triad. Any two are manageable; all three remove the general guarantee, though they do not force divergence. Baird (1995) gave a well-known larger example.

With the max in Q-learning, matters are worse, because the data-generating policy and the target move together, and projected value iteration may have no fixed point at all (de Farias and Van Roy, 2000).

## Remedies

Gradient TD methods (Sutton and colleagues, 2009) perform true stochastic gradient descent on the projected Bellman error, using a second, faster iteration to estimate an inner expectation. Emphatic TD reweights updates to restore positive definiteness. Deep Q-networks (Mnih and colleagues, 2015) use a **target network**, a periodically frozen copy of $\theta$ in the target, and a **replay buffer**, a store of past transitions resampled to reduce correlation. These are empirically effective stabilisers, not convergence proofs.

## Why not minimise the Bellman residual?

The obvious repair is to descend an honest objective, $\|T^\pi V_\theta-V_\theta\|_\mu^2$. But we only observe samples of the target. The squared TD error has expectation

$$
\begin{aligned}
\mathbb E[\delta^2\mid s]
={}&\big(T^\pi V_\theta-V_\theta\big)^2(s)\\
&+\mathrm{Var}(\delta\mid s),
\end{aligned}
$$

and the variance term depends on $\theta$ through $\gamma V_\theta(s')$. Minimising it penalises value functions that vary across successor states, biasing the solution towards smoothness. An unbiased gradient needs two independent draws of $s'$ from the same $s$, available in a simulator but not along one trajectory of a stochastic system. This is the **double sampling** problem. Even with it solved, a small Bellman residual implies a small value error only up to factors depending on $1-\gamma$ and on how well $\mu$ covers the states that matter.

## Fitted iteration and closure

An alternative view of the deep methods is **fitted Q iteration**: freeze $Q_k$, regress the targets $r+\gamma\max_bQ_k(s',b)$ on $(s,a)$ over some function class $\mathcal F$, call the result $Q_{k+1}$, and repeat. Each step is ordinary nonparametric regression with no instability of its own. The issue is whether the regression function $HQ_k$ lies in or near $\mathcal F$.

If $\mathcal F$ is closed under $H$ (called **Bellman completeness**), the errors are only estimation errors, they are damped by $\gamma$, and finite-sample bounds follow given data with adequate coverage (Munos and Szepesvári, 2008, treat the general case). Note that this is much stronger than *realisability*, $Q^*\in\mathcal F$. Completeness is not monotone in the class: adding functions to $\mathcal F$ creates new targets that must also be representable, so a richer model can break it. Statistical intuition from regression, where enlarging the model reduces bias, does not transfer.

The counterexample above is exactly a failure of closure combined with a mismatched design: the best weighted fit to the target overshoots the previous iterate. A class that is closed by construction is the **linear MDP**, where both rewards and transition densities are linear in $\phi(s,a)$; then $HQ$ is linear in $\phi$ for any $Q$. It is a strong structural assumption about the environment, not about the learner.

## Judging an algorithm

It helps to separate three failures that are often all called instability. The fixed point equation may have no solution. It may have a solution that the iteration repels, as in the two-state example. Or the iteration may converge to a solution that is a poor approximation, which can happen off-policy even when $\Pi_\mu V^\pi$ is excellent, because $\Pi_\mu T^\pi$ need not be a contraction. Changing the optimiser addresses only the second. Gradient TD methods, which follow, fix the iteration but inherit the third problem from the objective they minimise.

For your own diagnostics, the scalar case is worth keeping in mind. The coefficient of $\theta$ is a weighted covariance between the current feature and the change in feature along a transition, with $\gamma$ attached to the successor. Divergence occurs when, on the data you weight, successors systematically have larger features than predecessors and nothing pulls them back.

```card
title: Divergence with one parameter
body: |-
  Two states, one weight, zero reward, the truth exactly representable, no noise: off-policy TD can still send the weight to infinity.
```

```quiz
question: |-
  In the two-state example, would solving $A\theta=b$ by least squares (LSTD) from the same off-policy weighting diverge, for $\mu_1\ne4(1-\gamma)/(3-2\gamma)$?
options:
  - 'Yes, because the fixed point does not exist'
  - 'No, it returns $\theta=0$; the instability belongs to the iteration'
  - 'Yes, because the data are off-policy'
  - 'No, because LSTD does not bootstrap'
answer: 1
explain: |-
  Here $A\ne0$ is a scalar and $b=0$, so $\theta=0$. LSTD still bootstraps. In other problems the off-policy fixed point can exist and yet approximate $V^\pi$ arbitrarily badly.
```

```quiz
question: |-
  Which change leaves the deadly triad intact?
options:
  - 'Using full returns as regression targets'
  - 'Giving each state its own parameter'
  - 'Sampling updates from the stationary law of the target policy'
  - 'Halving every step size'
answer: 3
explain: |-
  The first removes bootstrapping, the second approximation, the third off-policy training. Rescaling steps does not change the sign of an unstable eigenvalue.
```

```quiz
question: |-
  Two actions have true value 0 and independent unbiased estimates $\pm1$ with equal probability. What is the expectation of the maximum estimate?
options:
  - '$0$'
  - '$0.25$'
  - '$0.5$'
  - '$1$'
answer: 2
explain: |-
  The maximum is $-1$ only if both are $-1$ (probability $1/4$) and is $1$ otherwise, giving $3/4-1/4=1/2$.
```
