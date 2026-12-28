---
title: Exploration in MDPs and the Bayes-adaptive problem
summary: 'Optimism and posterior sampling give near-optimal regret, while exact Bayesian optimality is well defined but computationally out of reach.'
minutes: 13
---

## Why dithering fails

A popular rule, **$\epsilon$-greedy**, acts greedily except for a uniformly random action with probability $\epsilon$. Consider a chain of length $H$ where only "right" advances, "left" resets you to the start of the chain for the rest of the episode, and the only reward is at the far end. Before any reward is seen there is nothing to be greedy about, and uniform choice reaches the end with probability $2^{-H}$ per episode. Efficient exploration must be **deep**: it must plan to visit places precisely because they are uncertain.

The setting here is episodic: $H$ steps per episode, $S$ states, $A$ actions, $K$ episodes, $T=KH$, rewards in $[0,1]$. Value functions $V_h$ depend on the step $h$, and regret is $\sum_k[V_1^*(s_1)-V_1^{\pi_k}(s_1)]$. Rewards are taken as known and transitions unknown but the same at every step.

## Optimism

Build an upper bound on $Q^*$ and act greedily on it. In the style of UCBVI (Azar, Osband and Munos, 2017), run backward induction on the empirical model $\hat P$ with a bonus:

$$
\begin{aligned}
\bar Q_h(s,a)=\min\Big\{H,\;&r+\hat P\bar V_{h+1}\\
&+H\sqrt{\tfrac{L}{2\,n(s,a)}}\Big\},
\end{aligned}
$$

where $n(s,a)$ is the visit count, $L$ is a logarithmic factor from a union bound, $\bar V_h=\max_a\bar Q_h$, $\bar V_{H+1}=0$, and unvisited pairs get $H$.

**Optimism lemma.** With high probability $\bar V_h\ge V^*_h$ everywhere. By backward induction, $\hat P\bar V_{h+1}\ge\hat PV^*_{h+1}$, and Hoeffding gives $(\hat P-P)V^*_{h+1}\ge-H\sqrt{L/2n}$. Note that concentration is applied to the fixed function $V^*$, not to the data-dependent $\bar V$.

Then regret in episode $k$ is at most $\bar V_1-V_1^{\pi_k}$, which unrolls exactly into

$$
\mathbb E_{\pi_k}\sum_{h=1}^H\big(\bar Q_h-r-P\bar V_{h+1}\big)(s_h,a_h).
$$

The expectation is over the *true* trajectory. So we pay only for errors in places we actually go, and going there shrinks them. Either optimism is right and we earn reward, or we learn. A pigeonhole argument bounds the sum of $n^{-1/2}$ along visits by order $\sqrt{SAT}$.

Controlling the remaining cross term, $(\hat P-P)(\bar V-V^*)$, needs further work. With Hoeffding bonuses the leading regret is $\tilde O(H\sqrt{SAT})$, where $\tilde O$ hides logarithms. With variance-aware (Bernstein) bonuses, Azar and colleagues obtain $\tilde O(\sqrt{HSAT})$ for sufficiently large $T$, matching the lower bound order $\sqrt{HSAT}$. For non-episodic problems, UCRL2 (Jaksch, Ortner and Auer, 2010) applies optimism over a confidence set of MDPs.

## Posterior sampling

**PSRL** (Strens, 2000; analysed by Osband, Russo and Van Roy, 2013) is Thompson sampling for MDPs. With a prior on the model, at the start of episode $k$ draw $M_k$ from the posterior, solve it, and follow its optimal policy for the whole episode.

The analysis rests on one identity. Given the history $\mathcal H_k$, the true model $M^*$ and the sample $M_k$ are identically distributed. Hence, for the optimal value,

$$
\mathbb E\big[V^*_{M^*}\mid\mathcal H_k\big]
=\mathbb E\big[V^*_{M_k}\mid\mathcal H_k\big].
$$

Therefore Bayesian regret equals the expectation of $V_{M_k}^{\pi_k}-V_{M^*}^{\pi_k}$, summed over episodes: the same on-policy model error as before, with no explicit optimism or constructed confidence set in the algorithm (one appears only in the proof). Osband and colleagues obtain Bayesian regret $\tilde O(HS\sqrt{AT})$. It is an average over the prior, not a guarantee for each MDP.

Holding $M_k$ fixed for an episode matters. Resampling at every step can produce a walk that keeps changing its mind and never reaches anything distant.

## The Bayes-optimal solution

A Bayesian need not invent heuristics: the problem of maximising prior expected reward is well posed. Augment the state with the posterior. With independent Dirichlet priors on each row, the posterior is a table of pseudo-counts $\alpha$, and

$$
\Pr(s'\mid s,a,\alpha)=\frac{\alpha_{sas'}}{\sum_{u}\alpha_{sau}},
$$

after which $\alpha_{sas'}$ increases by one. This **Bayes-adaptive MDP** (Duff, 2002; the idea goes back to Bellman and to Martin, 1967) on the hyperstate $(s,\alpha)$ has *fully known* dynamics. Its optimal policy trades exploration against exploitation exactly, valuing information only insofar as it changes future decisions.

The difficulty is size. The number of histories of length $t$ grows exponentially in $t$. Merging histories with the same counts still leaves a number of hyperstates growing polynomially in $t$ with a degree that can be of order $S^2A$, so exponential in the problem size. Conjugacy makes each update trivial and does nothing to shrink the tree. Since a BAMDP is a POMDP whose hidden variable is the model, general POMDP solvers apply, but the worst-case hardness of POMDP planning (Papadimitriou and Tsitsiklis, 1987) leaves little hope of a general efficient method. That is evidence, not by itself a hardness proof for this subclass.

The notable exception is the independent discounted bandit, where the Gittins index decomposes the problem arm by arm. In MDPs the arms are coupled through where you can go. Practical methods approximate, for instance by Monte Carlo tree search over sampled models (BAMCP; Guez, Silver and Dayan, 2012).

PSRL is not Bayes-optimal. Suppose one action costs a little and reveals which of many doors hides the prize. It is optimal in no sampled MDP, since each sample already "knows" the door, so PSRL never takes it.

## Counting visits

The pigeonhole step is worth making explicit. Ignoring for simplicity that counts are refreshed only between episodes, the $j$th visit to a pair contributes a bonus of order $j^{-1/2}$. With $N_{sa}$ total visits,

$$
\begin{aligned}
\sum_{s,a}\sum_{j=1}^{N_{sa}}j^{-1/2}
&\le2\sum_{s,a}\sqrt{N_{sa}}\\
&\le2\sqrt{SAT},
\end{aligned}
$$

by Cauchy-Schwarz with $\sum N_{sa}=T$. Multiply by the bonus scale $H\sqrt L$ to obtain the $H\sqrt{SAT}$ rate. No assumption was made about mixing or reachability. A state that is hard to reach is visited rarely, so its large uncertainty is charged rarely.

Where does PSRL get an extra $\sqrt S$? Its analysis bounds $(P_k-P)V$ where $V$ depends on the sampled model, so it cannot use concentration for one fixed function. It bounds the whole transition vector in $L^1$, which costs $\sqrt{S/n}$ rather than $\sqrt{1/n}$. This is a feature of the proof technique; whether the algorithm itself pays it is a separate question.

## From regret to sample complexity, and beyond tables

If the average regret over $K$ episodes is $\bar r_K$, then a policy drawn uniformly from those played has expected suboptimality $\bar r_K$. So a regret bound of order $\sqrt K$ yields an $\varepsilon$-optimal policy after order $1/\varepsilon^2$ episodes, the parametric rate.

All tabular bounds scale with $S$, which is hopeless for large problems. Progress requires structure. In a linear MDP with feature dimension $d$, optimistic least-squares value iteration (Jin and colleagues, 2020) achieves regret $\tilde O(\sqrt{d^3H^3T})$, with no dependence on $S$ or $A$: the bonus becomes the elliptical $\sqrt{\phi^\top\Lambda^{-1}\phi}$, where $\Lambda$ is the regularised design matrix. Without structural assumptions of this kind, lower bounds show that even good function approximation of values can leave sample requirements exponential in $H$ or $d$.

It is also worth separating regret from the quality of the learned model. An efficient explorer need not learn $P$ everywhere: it may remain ignorant of regions it has established are not worth reaching, which is precisely why its regret is small.

```card
title: Optimal exploration has a formula
body: |-
  Treat (state, posterior) as the state and solve Bellman's equation. No exploration bonus is needed, and almost no one can compute it.
```

```quiz
question: |-
  In the chain with $H=10$, how many episodes of uniformly random actions are needed on average to first reach the end?
options:
  - '$20$'
  - '$100$'
  - '$1024$'
  - '$10$'
answer: 2
explain: |-
  Each episode succeeds with probability $2^{-10}$, so the waiting time is geometric with mean $2^{10}$.
```

```quiz
question: |-
  Why does the PSRL identity not immediately give a worst-case bound for a fixed $M^*$?
options:
  - 'For fixed $M^*$, the sample $M_k$ does not share its conditional law'
  - 'The posterior does not exist for a fixed model'
  - 'The value function is unbounded'
  - 'The simulation lemma needs random models'
answer: 0
explain: |-
  The identity uses $M^*$ as a random draw from the prior. Frequentist analyses must show the samples are optimistic often enough, usually by modifying the sampling.
```

```quiz
question: |-
  In a Bayes-adaptive MDP, when is an informative but unrewarding action worthless?
options:
  - 'When the posterior is diffuse'
  - 'When the horizon is long'
  - 'When no outcome of it would change later decisions'
  - 'When the prior is conjugate'
answer: 2
explain: |-
  Information has value only through decisions. If the optimal continuation is the same after every outcome, the action buys nothing.
```
