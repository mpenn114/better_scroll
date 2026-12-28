---
title: Markov decision processes and the Bellman contraction
summary: 'The optimality equation is a fixed point of a monotone contraction, and its greedy policy beats every history-dependent rule.'
minutes: 11
---

## From one decision to many

In static Bayesian decision theory you choose an action to maximise posterior expected utility, and the action does not change what you will later know or face. Sequential analysis relaxes this: in Wald's sequential test, or any optimal stopping problem, today's choice determines which decisions remain. Backward induction solves such problems, with the posterior (or a sufficient statistic) as the state. Reinforcement learning (RL) is the study of this structure when it recurs indefinitely and, usually, when the model is unknown. We start with the model known.

A **Markov decision process** (MDP) consists of a state space $S$, an action space $A$, a transition kernel $P(s'\mid s,a)$, a reward function $r(s,a)$ and a discount factor $\gamma\in[0,1)$. Take $S$ and $A$ finite. A **policy** says how to act. In full generality it maps the whole history $h_t=(s_0,a_0,\dots,s_t)$ to a distribution over actions. A **stationary Markov** policy $\pi(a\mid s)$ uses only the current state.

The value of a policy is the expected discounted return

$$
V^\pi(s)=\mathbb E_\pi\Big[\sum_{t\ge0}\gamma^t r(s_t,a_t)\,\Big|\,s_0=s\Big].
$$

We want $V^*(s)=\sup_\pi V^\pi(s)$, the supremum running over all history-dependent randomised policies. Discounting has a probabilistic reading: if the process is killed at an independent geometric time, so that it survives to time $t$ with probability $\gamma^t$, then $V^\pi$ is the expected undiscounted reward before death. The effective horizon is $1/(1-\gamma)$.

## The two Bellman operators

For $V:S\to\mathbb R$ and a stationary policy, define

$$
(T^\pi V)(s)=r_\pi(s)+\gamma (P_\pi V)(s),
$$

where $r_\pi$ and $P_\pi$ are $r$ and $P$ averaged over $\pi(\cdot\mid s)$. The **optimality operator** is

$$
\begin{aligned}
(TV)(s)=\max_a\Big\{&r(s,a)\\
&+\gamma\sum_{s'}P(s'\mid s,a)V(s')\Big\}.
\end{aligned}
$$

$T^\pi$ is affine; $T$ is convex and piecewise affine, being a pointwise maximum of affine maps. Both have two structural properties:

1. **Monotonicity.** If $V\le W$ componentwise then $TV\le TW$.
2. **Constant shift.** $T(V+c\mathbf 1)=TV+\gamma c\mathbf 1$.

Together these imply contraction. Put $c=\|V-W\|_\infty$. Then $V\le W+c\mathbf 1$, so $TV\le TW+\gamma c\mathbf 1$. Swapping $V$ and $W$ gives

$$
\|TV-TW\|_\infty\le\gamma\|V-W\|_\infty.
$$

The same holds for $T^\pi$. By Banach's fixed point theorem each has a unique fixed point, and iterating from any start converges to it geometrically. For $T^\pi$ the fixed point is $V^\pi=(I-\gamma P_\pi)^{-1}r_\pi$, the Neumann series $\sum_t\gamma^tP_\pi^tr_\pi$.

Note the norm. A stochastic matrix is non-expansive in the sup norm whatever its structure. It need not be non-expansive in an arbitrary weighted $L^2$ norm, and that fact will cause real trouble in lesson 4.

## The optimality theorem

Contraction gives a unique $V$ with $V=TV$. It does not by itself say that $V$ is the best achievable value. That needs a verification argument.

**Theorem.** For a finite MDP with $\gamma<1$, the fixed point of $T$ equals $V^*$, and any stationary deterministic policy choosing a maximiser in $TV$ is optimal from every initial state, among all history-dependent policies.

The proof is a supermartingale argument.

```derivation
title: Verification via a supermartingale
---
Let $V=TV$ and let $\pi$ be any policy. Define

$$
M_t=\sum_{k<t}\gamma^k r(s_k,a_k)+\gamma^tV(s_t).
$$

Conditioning on the history and the chosen action,

$$
\begin{aligned}
&\mathbb E[M_{t+1}-M_t\mid h_t,a_t]\\
&=\gamma^t\big\{r(s_t,a_t)\\
&\quad+\gamma\,\mathbb E[V(s_{t+1})\mid s_t,a_t]\\
&\quad-V(s_t)\big\}\le 0,
\end{aligned}
$$

because $V(s_t)$ is the maximum over actions of the first two terms. So $M_t$ is a bounded supermartingale, and $V(s_0)=M_0\ge\mathbb E M_t$. Let $t\to\infty$: the tail $\gamma^tV(s_t)$ vanishes and dominated convergence gives $V(s_0)\ge V^\pi(s_0)$.

If $a_t$ is greedy, the inequality is an equality, $M_t$ is a martingale, and $V(s_0)=V^\pi(s_0)$.
```

Two consequences deserve emphasis. Memory and randomisation buy nothing in a fully observed, discounted, finite MDP. And one policy is simultaneously optimal from every starting state, so there is no need for a prior over $s_0$.

It is convenient to define the **action value** $Q^\pi(s,a)$, the return from taking $a$ in $s$ and following $\pi$ thereafter. The optimal $Q^*$ satisfies

$$
\begin{aligned}
Q^*(s,a)={}&r(s,a)\\
&+\gamma\,\mathbb E\big[\max_{b}Q^*(s',b)\big].
\end{aligned}
$$

The maximum now sits inside the expectation. That permits estimating the right hand side from samples of $s'$ without knowing $P$, the basis of Q-learning.

## What the model hides

The Markov property is a modelling assumption, not a fact about the world. If the state is only partially observed you have a POMDP (partially observed MDP), and the correct state is the filtering distribution over the hidden variable. That is your decision-theoretic posterior again, and it is continuous even when the underlying state space is finite.

For general state and action spaces the theorem needs care: suprema over uncountable action sets can break measurability, and optimal policies may only be approximable (Bertsekas and Shreve, 1978, treat this fully). With $\gamma=1$ the operator is no longer a sup-norm contraction. One then needs structure such as guaranteed termination, or one studies the long-run average reward, whose theory depends on the chain's recurrence classes.

## Sequential testing as an MDP

It is worth seeing a familiar problem in this notation. You must decide between $H_0$ and $H_1$. The state is $p=\Pr(H_1\mid\text{data})$. You may stop and declare a hypothesis, losing $L$ if wrong, or pay $c>0$ for another observation, which moves $p$ to a new posterior $p'$. Working with costs, so that minima replace maxima, the Bellman equation is

$$
\begin{aligned}
V(p)=\min\big\{&Lp,\;L(1-p),\\
&c+\mathbb E[V(p')\mid p]\big\}.
\end{aligned}
$$

The expectation is under the predictive distribution. The transition kernel is therefore not an extra modelling ingredient: it is Bayes' rule together with the predictive. No discounting appears. The sampling cost plays the stabilising role, since any policy with finite expected cost must eventually stop.

The structure of the solution follows from the operator. Value iteration started from $\min\{Lp,L(1-p)\}$ preserves concavity in $p$, because a minimum of concave functions is concave, and averaging $V$ over posteriors preserves concavity too. So the limit $V$ is concave. The set where stopping and declaring $H_0$ is optimal, where concave $V$ meets the line $Lp$ that bounds it from above, is then an interval containing $p=0$, and similarly at $p=1$. You continue while $p$ lies between two thresholds. For i.i.d. data this is Wald's sequential probability ratio test, since thresholds on the posterior are thresholds on the likelihood ratio.

This pattern recurs: prove that $T$ preserves a property (monotonicity, concavity, submodularity), deduce that the fixed point has it, and read off the shape of the optimal policy without computing it.

## Occupancy: the dual view

The series $(I-\gamma P_\pi)^{-1}=\sum_t\gamma^tP_\pi^t$ can be read from either side. Acting on a reward vector it gives values. Acting to the left on an initial distribution it gives expected discounted visit counts. The first view is a backward equation and the second a forward one, the same adjoint pair as Kolmogorov's equations. The return is the inner product of occupancy and reward, which is linear in the occupancy even though it is nonlinear in the policy. Much of the later theory switches between these two descriptions.

## Comparing two policies or two models

The same resolvent gives a perturbation identity. If $V$ and $V'$ are the values of one policy under models $(r,P)$ and $(r',P')$, subtracting the two Bellman equations gives

$$
\begin{aligned}
V'-V=(I-\gamma P'_\pi)^{-1}
\big[&r'_\pi-r_\pi\\
&+\gamma(P'_\pi-P_\pi)V\big].
\end{aligned}
$$

This **simulation lemma** says that model error matters only through its effect on the expectation of the value function, and only in states the policy visits. It underlies both certainty-equivalent control and the exploration analyses of lesson 7.

```card
title: Discounting is a death rate
body: |-
  Maximising $\gamma$-discounted reward is the same as maximising total reward when you are killed at each step with probability $1-\gamma$.
```

```quiz
question: |-
  One state, two actions that both return to it. Action $a$ pays 1, action $b$ pays 0, and $\gamma=0.9$. What is $Q^*(s,b)$?
options:
  - '$0$'
  - '$9$'
  - '$8.1$'
  - '$10$'
answer: 1
explain: |-
  $V^*=1/(1-0.9)=10$. Taking $b$ once then acting optimally gives $0+0.9\times10=9$. The value $0$ would be the return from using $b$ for ever, which is not what $Q^*$ means.
```

```quiz
question: |-
  Suppose some $V$ satisfies $TV\le V$ componentwise. What follows?
options:
  - '$V\le V^*$'
  - '$V=V^*$'
  - '$V\ge V^*$'
  - 'Nothing without knowing the sign of the rewards'
answer: 2
explain: |-
  Apply monotonicity repeatedly: $V\ge TV\ge T^2V\ge\dots\to V^*$. Such superharmonic functions are exactly the feasible points of the linear programme for $V^*$.
```

```quiz
question: |-
  Which step of the verification argument fails for $\gamma=1$ with bounded rewards and no terminating state?
options:
  - 'The greedy action no longer exists'
  - 'The tail term no longer vanishes and returns may diverge'
  - 'The Markov property is lost'
  - 'The operator is no longer monotone'
answer: 1
explain: |-
  Monotonicity and existence of a maximiser over a finite set are unaffected. What is lost is contraction, finiteness of the return, and the vanishing of $\gamma^tV(s_t)$.
```
