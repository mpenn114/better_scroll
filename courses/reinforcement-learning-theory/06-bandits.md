---
title: 'Bandits: lower bounds, UCB and Thompson sampling'
summary: 'Regret must grow logarithmically for fixed instances, and Bayesian regret is controlled by how much information each unit of regret buys.'
minutes: 13
---

## The smallest exploration problem

A **bandit** is an MDP with one state. There are $K$ arms with unknown reward laws $\nu_a$ and means $\mu_a$; at each time you pull one and see only its reward. With $\mu^*$ the best mean, $\Delta_a=\mu^*-\mu_a$ and $N_a(T)$ the pull count, the **regret** is

$$
R_T=\mathbb E\sum_{t=1}^T(\mu^*-\mu_{A_t})
=\sum_a\Delta_a\,\mathbb E N_a(T).
$$

It is sequential experimental design where allocation affects the payoff. Adaptive clinical trials were Thompson's motivation in 1933.

## A lower bound

**Theorem** (Lai and Robbins, 1985). Let arms belong to a suitably regular one-parameter exponential family, and let the policy be uniformly good: on every instance, $R_T=o(T^c)$ for all $c>0$. Then for each suboptimal arm,

$$
\liminf_{T\to\infty}\frac{\mathbb E N_a(T)}{\log T}\ge\frac{1}{\mathrm{KL}(\nu_a\,\|\,\nu^*)},
$$

where $\nu^*$ is the optimal arm's law. Uniform goodness rules out the policy that always pulls arm 1 and happens to be right.

```derivation
title: Proof by change of measure
---
Make a second instance by replacing $\nu_a$ with $\nu_a'$ whose mean slightly exceeds $\mu^*$. Let $E=\{N_a(T)>T/2\}$, with laws $\mathbb P,\mathbb P'$ of the whole history. Uniform goodness gives $\mathbb P(E)$ and $\mathbb P'(E^c)$ both $o(T^{c-1})$.

Only pulls of arm $a$ distinguish the instances, so by the chain rule

$$
\mathrm{KL}(\mathbb P\|\mathbb P')=\mathbb E N_a(T)\,\mathrm{KL}(\nu_a\|\nu_a').
$$

The Bretagnolle-Huber inequality says

$$
\mathbb P(E)+\mathbb P'(E^c)\ge\tfrac12e^{-\mathrm{KL}(\mathbb P\|\mathbb P')}.
$$

Hence $\mathrm{KL}(\mathbb P\|\mathbb P')\ge(1-c)\log T-O(1)$. Divide by $\log T$, let $c\downarrow0$, then let the mean of $\nu_a'$ decrease to $\mu^*$.
```

The logic: you must sample arm $a$ enough to reject, at error level about $1/T$, the hypothesis that it is the best.

## Optimism: UCB

**UCB1** (Auer, Cesa-Bianchi and Fischer, 2002) plays each arm once and then maximises

$$
\hat\mu_a+\sqrt{\frac{2\ln t}{N_a}},
$$

an upper confidence bound. For independent rewards in $[0,1]$,

$$
R_T\le\sum_{a:\Delta_a>0}\Big[\frac{8\ln T}{\Delta_a}
+\Big(1+\frac{\pi^2}{3}\Big)\Delta_a\Big].
$$

The idea of the proof: a bad arm is chosen only if it is underestimated for the best arm, overestimated for itself, or still so uncertain that its bonus exceeds about half the gap. The first two are rare by Hoeffding; the third stops after order $\log T/\Delta_a^2$ pulls. The constant is loose: by Pinsker the Bernoulli lower bound allows at most about $\ln T/(2\Delta_a)$. KL-UCB, which builds the confidence set from the KL divergence, matches Lai-Robbins for Bernoulli arms. The bound blows up as gaps vanish, but the gap-free worst case is still of order $\sqrt{KT\log T}$, against a minimax lower bound of order $\sqrt{KT}$.

## Thompson sampling

Place a prior on the arm parameters. At each step draw once from the posterior and play the arm that is best for the draw. Thus arm $a$ is chosen with its posterior probability of being optimal:

$$
\Pr_t(A_t=a)=\Pr_t(A^*=a).
$$

For Bernoulli arms with uniform priors it attains the Lai-Robbins constant (Kaufmann, Korda and Munos, 2012; Agrawal and Goyal, 2013), a frequentist guarantee for a Bayesian procedure.

## The information ratio

**Bayesian regret** averages $R_T$ over the prior. Russo and Van Roy gave a short analysis. Let subscript $t$ denote conditioning on the history, $\Delta_t$ the instantaneous regret and $Y_t$ the observed reward. Define

$$
\Gamma_t=\frac{(\mathbb E_t\Delta_t)^2}{I_t\big(A^*;(A_t,Y_t)\big)},
$$

squared regret per nat of information gained about which arm is best.

**Theorem.** If $\Gamma_t\le\bar\Gamma$ always, then Bayesian regret is at most $\sqrt{\bar\Gamma\,H(A^*)\,T}$, with $H$ the prior entropy.

*Proof.* $\mathbb E_t\Delta_t\le\sqrt{\bar\Gamma I_t}$. Sum, take expectations and apply Cauchy-Schwarz:

$$
\sum_t\mathbb E\sqrt{\bar\Gamma I_t}\le\sqrt{\bar\Gamma\,T\sum_t\mathbb EI_t}.
$$

By the chain rule of mutual information, $\sum_t\mathbb EI_t$ is the information the history carries about $A^*$, at most $H(A^*)$.

For Thompson sampling with rewards in $[0,1]$, $\Gamma_t\le K/2$, so Bayesian regret is at most $\sqrt{\tfrac12KT\log K}$, for any prior, even with dependent arms.

```derivation
title: Why the ratio is at most K/2
---
Let $p_a=\Pr_t(A^*=a)$ and $m_a=\mathbb E_t[R_a\mid A^*=a]-\mathbb E_tR_a$, where $R_a$ is the reward of arm $a$. Probability matching gives $\mathbb E_t\Delta_t=\sum_ap_am_a$.

Since $A_t$ is independent of $A^*$ given the history,

$$
\begin{aligned}
I_t&=\sum_ap_a\,I_t(A^*;R_a)\\
&=\sum_ap_a\sum_{a'}p_{a'}\,\mathrm{KL}_{a,a'},
\end{aligned}
$$

where $\mathrm{KL}_{a,a'}$ compares the law of $R_a$ given $A^*=a'$ with its marginal. Keep only $a'=a$ and use Pinsker, $\mathrm{KL}\ge2m_a^2$:

$$
I_t\ge2\sum_ap_a^2m_a^2\ge\frac{2}{K}\Big(\sum_ap_am_a\Big)^2 .
$$
```

## Limits

Thompson sampling only plays arms that might be optimal. If some arm is certainly suboptimal but highly informative about the others, it is never pulled; information-directed sampling, which minimises the ratio directly, repairs this. For independent arms under discounted reward, the Bayes-optimal rule is instead the Gittins index (1979). And all of the above assumes stationary rewards and, for the frequentist claims, correct boundedness or family assumptions.

## The worst case over instances

Logarithmic bounds are *instance dependent*: the instance is fixed and $T\to\infty$. For fixed $T$, an adversary can choose gaps that shrink with $T$. Split the arms at a threshold $\Delta_0$. Arms with smaller gaps cost at most $T\Delta_0$ in total. The rest cost at most order $K\ln T/\Delta_0$. Balancing,

$$
\Delta_0=\sqrt{\frac{K\ln T}{T}},\quad
R_T=O\big(\sqrt{KT\ln T}\big).
$$

The matching difficulty is a needle problem: all arms are equal except one, better by about $\sqrt{K/T}$. Each arm can receive on average only $T/K$ pulls, not enough to resolve a difference of that size, so some arm is missed with constant probability and regret is of order $T\sqrt{K/T}=\sqrt{KT}$. Both regimes are honest descriptions; which is relevant depends on whether your gaps are large compared with $\sqrt{K/T}$.

Why not simply act greedily on posterior means? With positive probability the best arm produces a poor early run, its estimate drops below a rival's, and it is never tried again, so there is no data to correct the estimate. Expected regret is then linear. The difficulty is that the data are collected adaptively: the sample mean of an arm is biased downwards in general, since arms that look bad stop being sampled while arms that look good get the chance to regress.

## Shared structure

Suppose mean rewards are linear, $\mu_a=a^\top\theta$ for action vectors $a\in\mathbb R^d$. Now a pull informs us about every arm not orthogonal to it. With a Gaussian prior and noise, the posterior is Bayesian linear regression, and Thompson sampling draws $\tilde\theta$ and plays its maximiser. Russo and Van Roy show the information ratio is then at most order $d/2$ under bounded-reward assumptions, replacing $K$ by the dimension. The number of arms enters only through the entropy of $A^*$, and can be removed by arguing about a discretisation of $\theta$. UCB analogues use confidence ellipsoids in the metric of the design matrix, which is the sequential version of optimal design: explore in directions where $X^\top X$ is small, but only if they could plausibly be optimal.

## Contextual and delayed versions

If side information $x_t$ is observed before each choice and the mean reward is $f(x_t,a)$, the problem is a **contextual bandit**: the current action affects the reward but not the next context. It sits exactly between bandits and MDPs, and is the usual formalisation of adaptive treatment rules and of recommendation.

A practical reading of these results: the guarantees for UCB and for Thompson sampling differ in kind. The first holds for each instance with bounded rewards. The information ratio bound is an average over a prior that the analysis assumes is correct, so under misspecification it says nothing by itself.

```card
title: Why log T is unavoidable
body: |-
  To stop pulling a bad arm you must reject that it is the best, at error level near $1/T$. That takes about $\log T/\mathrm{KL}$ observations.
```

```quiz
question: |-
  A policy always pulls arm 1. Why does it not contradict Lai-Robbins?
options:
  - 'Its regret is never zero'
  - 'It has linear regret on instances where arm 1 is not best'
  - 'The theorem only covers Bayesian policies'
  - 'The theorem requires at least three arms'
answer: 1
explain: |-
  It fails uniform goodness. The change-of-measure argument needs good behaviour on the alternative instance too.
```

```quiz
question: |-
  In Thompson sampling with two Bernoulli arms, the posterior probability that arm 1 is better is $0.9$. With what probability is arm 2 pulled next?
options:
  - '$0$'
  - '$0.5$'
  - '$0.1$'
  - '$0.01$'
answer: 2
explain: |-
  The choice probability equals the posterior probability of optimality. A greedy rule on posterior means would give $0$ or $1$.
```

```quiz
question: |-
  The prior makes $A^*$ known with certainty, though the mean values remain unknown. What does the information ratio bound say about Thompson sampling?
options:
  - 'Its Bayesian regret is zero'
  - 'Its regret is linear in $T$'
  - 'Its regret is of order $\log T$'
  - 'Nothing, since the ratio is undefined'
answer: 0
explain: |-
  $H(A^*)=0$, and indeed the sampled optimal arm is always the true one, so there is no regret. Here $\mathbb E_t\Delta_t$ and $I_t$ both vanish.
```
