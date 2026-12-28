---
title: Value iteration, policy iteration and error bounds
summary: 'Two algorithms for the Bellman equation, one linear and one Newton-like, and how approximation errors propagate through them.'
minutes: 12
---

## Value iteration

Given a known finite MDP, **value iteration** is Picard iteration, $V_{k+1}=TV_k$. Contraction gives

$$
\|V_k-V^*\|_\infty\le\gamma^k\|V_0-V^*\|_\infty.
$$

This is an a priori bound involving the unknown $V^*$. In practice we want an a posteriori one. From the triangle inequality,

$$
\begin{aligned}
\|V_k-V^*\|_\infty
&\le\|TV_{k-1}-TV_k\|_\infty\\
&\quad+\|TV_k-TV^*\|_\infty\\
&\le\gamma\|V_{k-1}-V_k\|_\infty\\
&\quad+\gamma\|V_k-V^*\|_\infty,
\end{aligned}
$$

so $\|V_k-V^*\|_\infty\le\frac{\gamma}{1-\gamma}\|V_k-V_{k-1}\|_\infty$. The factor $\gamma/(1-\gamma)$ matters: when $\gamma=0.999$, successive iterates can look settled while the error is a thousand times larger.

One can do better using signs. Let $\delta=TV-V$. MacQueen's bounds state that

$$
\begin{aligned}
TV+\tfrac{\gamma}{1-\gamma}\min_s\delta(s)\,\mathbf 1
&\le V^*\\
\le TV+\tfrac{\gamma}{1-\gamma}&\max_s\delta(s)\,\mathbf 1.
\end{aligned}
$$

They follow from monotonicity and the shift property. The width depends on the *span* $\max\delta-\min\delta$, which can shrink much faster than $\|\delta\|_\infty$, because a constant error in $V$ changes no decision.

## How good is the greedy policy?

We care less about $V$ than about the policy extracted from it. Say $\pi$ is **greedy** with respect to $V$ if $T^\pi V=TV$.

**Proposition** (Singh and Yee, 1994). If $\|V-V^*\|_\infty\le\varepsilon$ and $\pi$ is greedy for $V$, then

$$
\|V^*-V^\pi\|_\infty\le\frac{2\gamma\varepsilon}{1-\gamma}.
$$

```derivation
title: Proof of the greedy policy bound
---
Insert $TV=T^\pi V$:

$$
\begin{aligned}
\|V^*-V^\pi\|
&\le\|TV^*-TV\|\\
&\quad+\|T^\pi V-T^\pi V^\pi\|\\
&\le\gamma\varepsilon+\gamma\|V-V^\pi\|\\
&\le\gamma\varepsilon+\gamma\big(\varepsilon+\|V^*-V^\pi\|\big).
\end{aligned}
$$

Rearrange.
```

With finitely many policies, there is a positive gap between $V^*$ and the best suboptimal policy, so once $\varepsilon$ is small enough the greedy policy is exactly optimal, even though $V_k$ only converges asymptotically.

## Policy iteration

**Policy iteration** alternates two steps. *Evaluation*: solve the linear system $V_k=T^{\pi_k}V_k$. *Improvement*: take $\pi_{k+1}$ greedy for $V_k$.

**Theorem.** $V_{k+1}\ge TV_k\ge V_k$. Hence the values increase monotonically, $\|V^*-V_{k+1}\|_\infty\le\gamma\|V^*-V_k\|_\infty$, and a finite MDP is solved in finitely many steps.

*Proof.* By greediness $T^{\pi_{k+1}}V_k=TV_k\ge T^{\pi_k}V_k=V_k$. Applying the monotone map $T^{\pi_{k+1}}$ repeatedly gives an increasing sequence starting at $TV_k$ with limit $V_{k+1}$. The contraction statement follows from $V^*\ge V_{k+1}\ge TV_k$. If improvement stalls then $V_k=TV_k$, so $V_k=V^*$.

The rate $\gamma$ is very pessimistic. Write $F(V)=V-TV$. Where the maximiser is unique, the Jacobian of $F$ is $I-\gamma P_\pi$ with $\pi$ greedy, so a Newton step from $V$ is

$$
\begin{aligned}
V'&=V-(I-\gamma P_\pi)^{-1}(V-TV)\\
&=(I-\gamma P_\pi)^{-1}r_\pi=V^\pi .
\end{aligned}
$$

Policy iteration is Newton's method on a piecewise linear convex system (Puterman and Brumelle, 1979). Ye (2011) showed that for fixed $\gamma$ the number of iterations is polynomial in $|S|$ and $|A|$, independent of the numerical values of rewards and transitions. The price is a linear solve per step. **Modified policy iteration** replaces it with a few applications of $T^{\pi}$, interpolating between the two algorithms.

There is also a linear programming view: minimise $\sum_s\rho(s)V(s)$, with $\rho>0$, subject to $V\ge TV$. The dual variables are discounted state-action visit frequencies, the *occupancy measure*, which returns in lesson 5.

## When evaluation is approximate

In large problems $V^{\pi_k}$ is estimated, say by regression. Suppose each estimate has sup-norm error at most $\varepsilon$ and improvement is exactly greedy on the estimate. Then (Bertsekas and Tsitsiklis, 1996)

$$
\limsup_k\|V^*-V^{\pi_k}\|_\infty\le\frac{2\gamma\varepsilon}{(1-\gamma)^2}.
$$

```derivation
title: Proof of the approximate policy iteration bound
---
Let $\pi$ be current, $U$ its estimate with $\|U-V^\pi\|\le\varepsilon$, and $\pi'$ greedy for $U$. Then

$$
\begin{aligned}
T^{\pi'}V^\pi&\ge T^{\pi'}U-\gamma\varepsilon=TU-\gamma\varepsilon\\
&\ge TV^\pi-2\gamma\varepsilon\ge V^\pi-2\gamma\varepsilon.
\end{aligned}
$$

So $V^{\pi'}-V^\pi\ge-c$ with $c=2\gamma\varepsilon/(1-\gamma)$, by iterating $T^{\pi'}$. Then

$$
\begin{aligned}
V^{\pi'}&=T^{\pi'}V^{\pi'}\ge T^{\pi'}V^\pi-\gamma c\\
&\ge TV^\pi-2\gamma\varepsilon-\gamma c.
\end{aligned}
$$

Hence, with $d=\|V^*-V^\pi\|$,

$$
d'\le\gamma d+2\gamma\varepsilon+\gamma c=\gamma d+c .
$$

Iterating gives $\limsup d\le c/(1-\gamma)$.
```

The two powers of $1/(1-\gamma)$ have different sources: a greedy step converts value error into a per-step loss, which then accumulates over the horizon. The bound is worst case, and approximate policy iteration need not converge: it can cycle among policies. Also, sup-norm error control is not what regression delivers. Least squares controls a weighted $L^2$ error under the sampling distribution, and translating that requires assumptions about how far new policies can move from that distribution.

## A two-state example

State 1 offers *stay* (reward 1) or *move* (reward 0, go to state 2). State 2 only stays, with reward 2. Clearly $V^*(2)=2/(1-\gamma)$, and moving beats staying at state 1 exactly when $\gamma>\frac12$.

Policy iteration from *stay* at $\gamma=0.9$ evaluates $V=(10,20)$. Improvement compares $1+0.9\times10=10$ with $0.9\times20=18$, switches to *move*, and is optimal after one step.

Value iteration from zero behaves differently. While it prefers staying, $V_k(1)=(1-\gamma^k)/(1-\gamma)$. The value of moving at step $k$ is $\gamma V_{k-1}(2)=2(\gamma-\gamma^k)/(1-\gamma)$. So it first prefers moving when

$$
\gamma^k<2\gamma-1 .
$$

At $\gamma=0.9$ this is $k=3$. At $\gamma=0.51$ it is $k=6$. As the two actions approach a tie the time to identify the right one grows without bound, even though the loss from choosing wrongly shrinks to zero. Finding an optimal *policy* and finding a nearly optimal *value* are different problems, and only the second has difficulty that is uniform in the size of the action gaps.

## The dual programme

The dual of the linear programme has variables $x(s,a)\ge0$:

$$
\begin{aligned}
\max_x\;&\sum_{s,a}r(s,a)\,x(s,a)\quad\text{s.t.}\\
\sum_ax(s',a)&=\rho(s')\\
+\gamma&\sum_{s,a}P(s'\mid s,a)\,x(s,a).
\end{aligned}
$$

The constraint is a flow balance: mass at $s'$ equals mass injected plus discounted mass arriving. Summing over $s'$ gives total mass $\sum_s\rho(s)/(1-\gamma)$. Every feasible $x$ is the occupancy of the stationary policy $\pi(a\mid s)\propto x(s,a)$, and the vertices correspond to deterministic policies. The simplex method changing one basic variable is policy iteration improving one state; ordinary policy iteration pivots in all states at once. This formulation also accommodates linear constraints, such as a bound on expected discounted cost, at the price that optimal constrained policies may need to randomise.

## Asynchronous updates

Value iteration need not sweep all states together. Updating one state at a time, in any order and using the latest values, still converges provided every state is updated infinitely often, because each full round of updates contracts the sup-norm error by at least $\gamma$. This robustness is special to the sup norm, and it is what lets the sampled algorithms of the next lesson update only the states they happen to visit.

## Which algorithm, and why it matters later

Each value iteration sweep costs order $|S|^2|A|$ operations with a dense kernel. Exact policy evaluation costs order $|S|^3$ for a direct solve, but needs few outer iterations. When $\gamma$ is near 1, value iteration needs order $\log(1/\varepsilon)/(1-\gamma)$ sweeps in the worst case, since the slow mode is the constant vector and, more generally, any slowly mixing component of $P_\pi$. Removing the constant, as in *relative* value iteration, leaves a rate governed by $\gamma$ times the mixing of the chain.

The two algorithms are templates for what follows. Q-learning is a noisy, asynchronous value iteration. Actor-critic methods are noisy policy iteration, with the critic performing partial evaluation and the actor partial improvement. Two step sizes, a faster one for the critic, let the stochastic approximation theory of the next lesson treat the actor as frozen while evaluation equilibrates.

One warning carries over. In both templates the guarantees rest on properties of exact operators: monotonicity and sup-norm contraction. Every approximation should be checked for which of the two it keeps. Averaging successor values with fixed non-negative weights keeps both. Least squares projection generally keeps neither.

Finally, note what none of these results needs: any statistical assumption. The errors here are deterministic perturbations, and the bounds hold for whatever perturbation of the stated size arrives, including an adversarial one. Sharper results are possible when errors are zero-mean noise that can average out across iterations, which is the subject of the next lesson.

```card
title: Policy iteration is Newton's method
body: |-
  Evaluating the greedy policy is exactly one Newton step on $V-TV=0$, whose nonlinearity is a maximum of affine functions.
```

```quiz
question: |-
  With $\gamma=0.9$ you observe $\|V_k-V_{k-1}\|_\infty=0.01$. What is the best guarantee from the a posteriori bound on $\|V_k-V^*\|_\infty$?
options:
  - '$0.01$'
  - '$0.009$'
  - '$0.09$'
  - '$0.1$'
answer: 2
explain: |-
  $\gamma/(1-\gamma)=9$, so the bound is $0.09$.
```

```quiz
question: |-
  In value iteration, $TV-V=5\cdot\mathbf 1$ exactly. What can you conclude?
options:
  - 'The greedy policy for $V$ is optimal'
  - 'The greedy policy may be poor, since the residual is large'
  - 'The iteration is diverging'
  - 'Nothing until the residual is below $1-\gamma$'
answer: 0
explain: |-
  The MacQueen bounds coincide, so $V^*$ differs from $V$ by a constant. Constants do not affect the maximising actions.
```

```quiz
question: |-
  Why does the monotone improvement proof break when $V^{\pi_k}$ is replaced by a noisy estimate?
options:
  - '$T^\pi$ stops being monotone'
  - '$T^{\pi_k}U$ need not equal $U$, so greediness no longer implies $T^{\pi_{k+1}}U\ge U$'
  - 'The greedy policy stops being deterministic'
  - 'The discount factor effectively exceeds one'
answer: 1
explain: |-
  The chain starts from the identity $T^{\pi_k}V_k=V_k$. For an estimate that identity only holds up to error, which is what the approximate bound accounts for.
```
