---
title: "Simulation-based inference"
summary: "When the likelihood can be sampled but not evaluated, proper scoring rules turn posterior, likelihood and ratio estimation into one optimisation principle."
minutes: 14
---
Many mechanistic models, such as stochastic epidemics or agent-based systems, define $p(x\mid\theta)$ implicitly: one can run the simulator, but the density is an intractable integral over its internal randomness.

## ABC

Approximate Bayesian computation draws $\theta\sim p(\theta)$, $x\sim p(x\mid\theta)$, and keeps $\theta$ if $\|s(x)-s(x_o)\|\le\epsilon$ for summaries $s$ and observed data $x_o$. The draws are exact from $p(\theta\mid\|s(x)-s(x_o)\|\le\epsilon)$. Two approximations separate this from the posterior: insufficiency of $s$, and $\epsilon>0$. The acceptance probability scales like $\epsilon^{\dim s}$, so rich summaries are unaffordable. Regression adjustment (Beaumont, Zhang and Balding, 2002) corrects accepted draws for the discrepancy, and is the seed of what follows: learn how $\theta$ depends on $x$.

## Proper scoring rules

A **scoring rule** $S(q,y)$ is a loss for forecasting $q$ when $y$ occurs. It is **proper** if $E_{y\sim p}S(q,y)$ is minimised at $q=p$, and strictly proper if only there (Gneiting and Raftery, 2007). The log score $-\log q(y)$ is strictly proper because the excess is $\mathrm{KL}(p\|q)$.

The unifying idea: simulate pairs $(\theta,x)$ from the joint, choose which conditional quantity to forecast, and minimise the average of a strictly proper score over a flexible family, typically a neural network. At the population optimum, with a rich enough family, one recovers the true conditional law almost everywhere. Everything else is a question of approximation and sample size.

## Three targets

**Neural posterior estimation** (NPE) forecasts $\theta$ from $x$:

$$
\min_\phi\ E_{p(\theta)p(x\mid\theta)}\big[-\log q_\phi(\theta\mid x)\big].
$$

The objective equals $E_{p(x)}\mathrm{KL}(p(\theta\mid x)\,\|\,q_\phi)$ plus a constant. Note the direction, opposite to variational inference: it penalises omitted mass, favouring over-dispersion within a restricted family. This tendency is not a guarantee for a finitely trained network. The family is often a **normalising flow**, an invertible network transforming a Gaussian, whose density follows from the change of variables formula. Inference is amortised over $x$. If $\theta$ is drawn from a proposal $\tilde p$ to concentrate simulations near $x_o$, the naive optimum is $\propto p(x\mid\theta)\tilde p(\theta)$ and must be corrected (Greenberg, Nonnenmacher and Macke, 2019).

**Neural likelihood estimation** (NLE) forecasts $x$ from $\theta$, fitting $q_\phi(x\mid\theta)$, then runs MCMC on $q_\phi(x_o\mid\theta)p(\theta)$ (Papamakarios, Sterratt and Murray, 2019). The conditional optimum does not depend on which proposal supplied $\theta$, on its support, and iid observations combine by multiplication. But one must model the density of possibly high-dimensional $x$.

**Neural ratio estimation** (NRE) forecasts a label. Present a **classifier** with pairs from the joint $p(\theta,x)$, labelled 1, and from the product $p(\theta)p(x)$, labelled 0, in equal numbers. The log score (**cross-entropy**) is minimised by

$$
d^*(\theta,x)=\frac{p(\theta,x)}{p(\theta,x)+p(\theta)p(x)},
$$

so that

$$
\frac{d^*}{1-d^*}=\frac{p(x\mid\theta)}{p(x)} .
$$

Multiply by the prior to get the posterior (Hermans, Begy and Louppe, 2020).

```derivation
title: The optimal classifier
---
Pointwise in $(\theta,x)$ the expected loss is proportional to $-a\log d-b\log(1-d)$ with $a=p(\theta,x)$ and $b=p(\theta)p(x)$. The derivative $-a/d+b/(1-d)$ vanishes at $d=a/(a+b)$, and the function is convex in $d$. Unequal class proportions multiply the odds by their ratio.
```

The Brier score would yield the same $d^*$ at the population level. Strictly proper scores agree on the optimum and differ in how they weight finite-sample and misspecification errors.

## Learned summaries and the simulation budget

With high-dimensional $x$, the network in NPE is usually split into an embedding $s_\eta(x)$ followed by a density estimator $q_\phi(\theta\mid s_\eta(x))$, trained jointly. The population loss then decomposes as

$$
\begin{aligned}
E[-\log q]={}&H(\theta\mid x)\\
&+I(\theta;x\mid s_\eta)\\
&+E\,\mathrm{KL}\big(p(\theta\mid s_\eta)\,\|\,q_\phi\big),
\end{aligned}
$$

where $H$ is conditional (differential) entropy and $I$ conditional mutual information. The first term is irreducible, the second is information lost by the summary, and the third is error in the density model. So minimising the log score over both parts drives $s_\eta$ towards Bayesian sufficiency, within the limits of the architecture. It answers the question ABC left to the analyst.

This is a population statement. With $M$ simulations one minimises an empirical average, and a flexible network can fit the sample too sharply, giving narrow and wrong posteriors. Held-out loss, early stopping and ensembles of estimators are the usual defences. Sequential schemes, which refocus simulations around $x_o$ over several rounds, reduce the budget needed for one data set but give up amortisation, and with it the ability to run SBC cheaply on fresh data.

Amortisation is also what makes SBC affordable: each calibration replicate costs a forward pass, where an MCMC analysis would need a new chain.

## Simulation-based calibration

How do we check an approximate posterior $q(\theta\mid x)$? **SBC** (Talts et al., 2018): draw $\theta^\star\sim p$, then $x\sim p(x\mid\theta^\star)$, then $L$ iid draws from $q(\cdot\mid x)$, and record the rank of a scalar $g(\theta^\star)$ among the $g$ values of the draws. If $q$ is the exact posterior and ties have probability zero, the rank is uniform on $\{0,\dots,L\}$. Proof: given $x$, $\theta^\star$ and the $L$ draws are iid from the posterior, hence exchangeable. Deviations are informative: a U shape suggests posteriors too narrow, a hump too wide, a slope bias.

Passing is necessary, not sufficient. Set $q(\theta\mid x)=p(\theta)$, ignoring the data. Then $\theta^\star$ and the draws are again iid, and every rank of a function of $\theta$ is exactly uniform. The same holds for $p(\theta\mid s(x))$ for *any* summary $s$. So SBC with parameter functions cannot detect lost information. It also averages over $x$, so overconfidence for some data sets can cancel underconfidence for others.

Remedies are partial. Use test quantities depending on the data, such as the likelihood $p(x\mid\theta)$ when available (Modrák et al., 2023), which exposes the prior-as-posterior failure. Report sharpness through a proper score such as held-out $\log q(\theta^\star\mid x)$. Hermans et al. (2022) found empirically that several SBI methods can produce overconfident posteriors, especially with small simulation budgets.

## Misspecification

All of the above conditions on the simulator being right. A network is trained only on data the simulator can produce. If $x_o$ is atypical for every $\theta$, the learned map is being evaluated where it was never constrained, and its output can be confident and arbitrary. This is worse than ordinary misspecification, where the exact posterior at least concentrates on the KL-closest parameter under regularity conditions. SBC cannot detect it, since SBC only ever generates data from the model.

Sensible checks: compare $x_o$ or $s(x_o)$ with the prior predictive distribution; run posterior predictive simulations; build an explicit error model into the simulator (Ward et al., 2022). Even ABC is not immune: under misspecification its regression adjustment can behave badly (Frazier, Robert and Rousseau, 2020).

## Checking locally

Averaged diagnostics can be sharpened. Expected coverage asks how often the highest-density region of nominal level $1-\alpha$ contains $\theta^\star$, which tests the joint posterior rather than one scalar at a time, but it shares SBC's blindness to the prior-as-posterior. A second classifier can be trained to distinguish $(\theta^\star,x)$ from $(\tilde\theta,x)$ with $\tilde\theta\sim q(\cdot\mid x)$. If $q$ is exact the two laws coincide, so any reliable accuracy above chance is evidence of error, and the fitted probabilities localise it in $x$. The converse fails: chance accuracy may only mean that the classifier was too weak or undertrained. Power, as usual, has to be bought with simulations.

```card
title: A useless posterior that passes calibration
body: Reporting the prior as your posterior passes simulation-based calibration exactly, for every function of the parameters, because the truth and the draws are iid.
```

```quiz
question: |-
  Your approximate posterior equals $p(\theta\mid s(x))$ exactly, where $s$ discards useful information. What does SBC on functions of $\theta$ show?
options:
  - A U-shaped histogram
  - A uniform histogram
  - A hump in the middle
  - A sloped histogram
answer: 1
explain: |-
  Conditionally on $s(x)$, the true $\theta^\star$ and the draws are iid. Calibration holds although the posterior is needlessly wide on average.
```

```quiz
question: |-
  An NRE classifier is trained with three independent pairs for every joint pair. What is the optimal odds $d/(1-d)$, with joint labelled 1, and $r=p(x\mid\theta)/p(x)$?
options:
  - $3r$
  - $r$
  - $r^3$
  - $r/3$
answer: 3
explain: |-
  Class priors multiply the density ratio, and joint examples are outnumbered three to one. Forgetting this rescales the estimated ratio by a constant.
```

```quiz
question: |-
  Why can NLE use simulations from a proposal other than the prior without correction, on the proposal's support?
options:
  - The conditional law of $x$ given $\theta$ is unaffected
  - MCMC removes any bias in the training set
  - The log score is not proper for likelihoods
  - The proposal cancels in the evidence
answer: 0
explain: |-
  The proposal changes only which $\theta$ values are seen, not $p(x\mid\theta)$. With a restricted family it still changes where the fit is accurate.
```
