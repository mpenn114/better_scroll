---
title: Policy gradients, Fisher geometry and trust regions
summary: 'The gradient of expected return is a weighted score, and its natural version performs a soft form of policy iteration.'
minutes: 13
---

## Optimising the policy directly

Instead of estimating values and acting greedily, parametrise the policy $\pi_\theta(a\mid s)$ and ascend $J(\theta)=\mathbb E_{s_0\sim\rho}V^{\pi_\theta}(s_0)$. A common choice is the **softmax** $\pi_\theta(a\mid s)\propto\exp f_\theta(s,a)$, where $f_\theta$ may be a neural network. It is an exponential family in the outputs $f$.

Define the discounted state occupancy

$$
d^\pi(s)=(1-\gamma)\sum_{t\ge0}\gamma^t\,\Pr(s_t=s),
$$

with $s_0\sim\rho$, and the **advantage** $A^\pi=Q^\pi-V^\pi$. Write $\mathbb E_\pi$ for $s\sim d^\pi$, $a\sim\pi$.

**Policy gradient theorem** (Sutton and colleagues, 2000). For finite $S,A$ and positive, differentiable $\pi_\theta$,

$$
\nabla J=\frac{1}{1-\gamma}\,\mathbb E_{\pi}\big[Q^{\pi}(s,a)\,\nabla\log\pi_\theta(a\mid s)\big].
$$

```derivation
title: Proof
---
Differentiate $V^\pi(s)=\sum_a\pi(a\mid s)Q^\pi(s,a)$:

$$
\nabla V=g+\gamma P_\pi\nabla V,
$$

where $g(s)=\sum_a\nabla\pi(a\mid s)Q^\pi(s,a)$, and we used $\nabla Q=\gamma P\nabla V$. So $\nabla V=(I-\gamma P_\pi)^{-1}g$. Since

$$
\rho^\top(I-\gamma P_\pi)^{-1}=\frac{(d^\pi)^\top}{1-\gamma},
$$

we get $\nabla J=\sum_sd^\pi(s)g(s)/(1-\gamma)$. Finally $\nabla\pi=\pi\nabla\log\pi$.
```

The striking feature is what is absent: no derivative of $d^\pi$, and no derivative of the dynamics. This is the score-function identity, also the basis of REINFORCE (Williams, 1992).

## Control variates

The score has mean zero, so for any **baseline** $b(s)$,

$$
\mathbb E_{a\sim\pi}\big[b(s)\nabla\log\pi(a\mid s)\big]=0 .
$$

We may replace $Q$ by $Q-b$: a control variate. At a given state, with $g=\nabla\log\pi$, minimising the trace of the covariance over scalar $b$ gives

$$
b^\star(s)=\frac{\mathbb E[Q\,\|g\|^2]}{\mathbb E[\|g\|^2]} .
$$

The customary choice $b=V^\pi$, which yields $A^\pi$, is natural but not variance optimal in general. In practice $V$ is learned by a second model, the **critic**, the policy being the **actor**.

## The performance difference lemma

**Lemma** (Kakade and Langford, 2002). For any two policies,

$$
J(\pi')-J(\pi)=\frac{1}{1-\gamma}\mathbb E_{s\sim d^{\pi'},\,a\sim\pi'}A^\pi(s,a).
$$

*Proof.* Under $\pi'$, $\mathbb E A^\pi(s_t,a_t)=\mathbb E[r_t+\gamma V^\pi(s_{t+1})-V^\pi(s_t)]$. Multiply by $\gamma^t$ and sum: the $V$ terms telescope to $-V^\pi(s_0)$, leaving $J(\pi')-J(\pi)$.

This is exact, global and non-perturbative. Differentiating it at $\pi'=\pi$ recovers the gradient theorem.

## The natural gradient

The Euclidean gradient depends on the parametrisation. Instead take the steepest ascent direction per unit of change in the *distribution*, measured by average KL divergence, whose quadratic approximation is $\frac12\delta^\top F\delta$ with

$$
F=\mathbb E_{\pi}\big[\nabla\log\pi\,\nabla\log\pi^\top\big].
$$

The direction is $F^{+}\nabla J$, a Fisher scoring step (Amari, 1998; Kakade, 2002). There is a regression identity: if $w^\star$ minimises $\mathbb E_\pi(A^\pi-w^\top\nabla\log\pi)^2$, the normal equations read $Fw^\star=(1-\gamma)\nabla J$. So the natural gradient is $w^\star/(1-\gamma)$, the coefficient of the advantage projected on the score.

In the tabular softmax case the regression is exact, and a natural gradient step of size $\eta$ becomes

$$
\pi'(a\mid s)\propto\pi(a\mid s)\,
e^{\eta A^\pi(s,a)/(1-\gamma)} .
$$

This is a multiplicative weights update, a generalised Bayes update with $\pi$ as prior, and it tends to policy iteration as $\eta\to\infty$. The occupancy weighting cancels, so rarely visited states learn as fast as common ones. Agarwal, Kakade, Lee and Mahajan (2021) show that with exact advantages, rewards in $[0,1]$ and $\eta\ge(1-\gamma)^2\log|A|$, the suboptimality after $k$ steps is at most $2/((1-\gamma)^2k)$, with no dependence on $|S|$.

## Trust regions, TRPO and PPO

The lemma needs $d^{\pi'}$, which we cannot sample before trying $\pi'$. Substitute $d^\pi$ and control the error. With $\mathrm{TV}(s)$ the total variation distance between $\pi'(\cdot\mid s)$ and $\pi(\cdot\mid s)$, and $\varepsilon=\max_s|\mathbb E_{a\sim\pi'}A^\pi(s,a)|$,

$$
\begin{aligned}
J(\pi')-J(\pi)\ge\frac{1}{1-\gamma}&\,
\mathbb E_{s\sim d^\pi}\Big[\mathbb E_{a\sim\pi'}A^\pi\\
&-\frac{2\gamma\varepsilon}{1-\gamma}\mathrm{TV}(s)\Big].
\end{aligned}
$$

This form is due to Achiam and colleagues (2017). It follows from $\|d^{\pi'}-d^\pi\|_1\le\frac{2\gamma}{1-\gamma}\mathbb E_{d^\pi}\mathrm{TV}$.

**TRPO** (Schulman and colleagues, 2015) maximises the surrogate first term subject to an average KL constraint. **PPO** (2017) drops the constraint and clips the importance ratio $\rho=\pi'/\pi$, maximising

$$
\mathbb E_{\pi}\min\big\{\rho A,\;
\mathrm{clip}(\rho,1-\epsilon,1+\epsilon)A\big\}.
$$

Clipping removes the incentive to push $\rho$ further once it has helped by $\epsilon$. Both are practical heuristics motivated by the bound. The bound's penalty constant is far too conservative to use directly, PPO does not in fact bound the KL, and neither keeps a monotonic improvement guarantee once advantages are estimated from finite samples.

## A two-action calculation

With two actions, write $x=f_1-f_2$ and $p=\sigma(x)$ for the probability of action 1, where $\sigma$ is the logistic function. With reward gap $\Delta$, the gradient of the one-step return in $x$ is $p(1-p)\Delta$. If the policy has confidently chosen wrongly, $p\approx0$ with $\Delta>0$, the gradient is nearly zero and escape is slow. The Fisher information in $x$ is $p(1-p)$, so the natural gradient is just $\Delta$: the logit moves at constant speed however extreme the policy. This is the same cure as Fisher scoring in logistic regression near separation. The flip side is variance: estimating that direction from samples requires actually trying the rare action, and its importance weight is $1/p$. Natural gradients fix the geometry, not exploration.

## Bias and variance in the critic

With a learned $V$ one can estimate advantages from the TD error $\delta_t=r_t+\gamma V(s_{t+1})-V(s_t)$. **Generalised advantage estimation** (Schulman and colleagues, 2016) takes

$$
\hat A_t=\sum_{l\ge0}(\gamma\lambda)^l\,\delta_{t+l},\quad\lambda\in[0,1].
$$

At $\lambda=1$ the sum telescopes to the observed return minus $V(s_t)$. The critic is then merely a baseline, so the advantage estimate is unbiased however poor $V$ is, but noisy. At $\lambda=0$ only $\delta_t$ remains, with low variance, and unbiased only if $V=V^\pi$. Intermediate values trade one against the other, much as shrinkage does.

Linear critics can avoid bias altogether in a special case. If the critic is linear in the score features $\nabla\log\pi$ (**compatible** features) and fitted by least squares under $d^\pi$, then substituting it for $A^\pi$ leaves the gradient exact, because the residual is orthogonal to the score by the normal equations. This is the same identity that gave the natural gradient.

## A caveat on what is implemented

The theorem weights states by $d^\pi$, which discounts later times by $\gamma^t$. Most deep implementations use $\gamma<1$ inside the advantage but weight all sampled times equally. The resulting update is in general not the gradient of the discounted return, nor of any other function (Nota and Thomas, 2020). It is better read as approximating an average-reward objective with $\gamma$ serving as a variance control. When a paper says "the policy gradient", check which of the two it means.

## What is guaranteed in general

With function approximation, $J$ is a non-concave function of $\theta$, and stochastic gradient ascent with unbiased gradients and Robbins-Monro steps gives, under smoothness conditions, only approach to stationary points. The tabular case is better: although still non-concave, $J$ satisfies a gradient domination property, so that stationarity implies global optimality, up to a factor measuring how well $d^\pi$ covers the states visited by an optimal policy (Agarwal and colleagues, 2021). That **distribution mismatch coefficient** can be enormous. Choosing a diffuse initial distribution $\rho$ is what keeps it under control.

## Likelihood ratios and pathwise gradients

The score-function estimator needs only the ability to evaluate $\log\pi$ and to observe returns: $Q$ may be discontinuous and the actions discrete. When actions are continuous and a differentiable critic is available, one can instead write $a=g_\theta(s,\varepsilon)$ with $\varepsilon$ from a fixed law and differentiate through $g_\theta$, the **reparametrisation** or pathwise estimator, familiar from non-centred parametrisations. It typically has much lower variance, but inherits any error in the critic's *gradient*, which value regression does not directly control. The deterministic policy gradient (Silver and colleagues, 2014) is its zero-noise limit.

```card
title: An exact identity for comparing policies
body: |-
  The gain of $\pi'$ over $\pi$ is the old advantage $A^\pi$ averaged along the new trajectory. No approximation and no small-step assumption.
```

```quiz
question: |-
  You use a baseline $b(s,a)$ depending on the action. What happens in general?
options:
  - 'The estimator stays unbiased with lower variance'
  - 'The estimator becomes biased unless a correction term is added'
  - 'The score no longer has mean zero'
  - 'Only the variance can change'
answer: 1
explain: |-
  $\mathbb E[b(s,a)\nabla\log\pi]=\sum_ab(s,a)\nabla\pi(a\mid s)$, which vanishes when $b$ is free of $a$ but not otherwise.
```

```quiz
question: |-
  Suppose $\mathbb E_{a\sim\tilde\pi}A^\pi(s,a)\ge0$ in every state. What can be concluded?
options:
  - '$J(\tilde\pi)$ is at least $J(\pi)$ only for small changes'
  - 'Nothing, since $d^{\tilde\pi}$ is unknown'
  - '$J(\tilde\pi)\ge J(\pi)$, however far $\tilde\pi$ is from $\pi$'
  - '$\tilde\pi$ is optimal'
answer: 2
explain: |-
  The lemma averages a non-negative function against some distribution, whatever it is. This is policy improvement again.
```

```quiz
question: |-
  Why can plain gradient ascent with a tabular softmax stall for a very long time?
options:
  - 'Components are scaled by $d^\pi(s)\,\pi(a\mid s)$, which can be tiny'
  - 'The softmax is not differentiable near the boundary'
  - 'The baseline cancels the gradient'
  - 'The Fisher information diverges there'
answer: 0
explain: |-
  The partial derivative is $d^\pi(s)\pi(a\mid s)A^\pi(s,a)/(1-\gamma)$. A good action with tiny probability gets almost no signal. The natural gradient divides these factors out.
```
