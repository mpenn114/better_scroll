---
title: Scaling laws and optimal allocation
summary: Power-law fits for loss imply an optimal split of compute between parameters and data, and nonparametric statistics suggests why such laws arise and when they mislead.
minutes: 12
---

Across several orders of magnitude, the held-out loss of language models follows smooth power laws in the number of parameters $N$, the number of training tokens $D$ and compute $C$. This is an empirical finding, not a theorem, and it is used to plan training runs.

## The two famous fits

Kaplan et al. (2020) reported that loss behaves as a power law in whichever of $N$, $D$, $C$ is the binding constraint, and concluded that compute-optimal model size grows as about $N \propto C^{0.73}$: spend extra compute mainly on a bigger model.

Hoffmann et al. (2022), the "Chinchilla" paper, concluded that $N$ and $D$ should grow in roughly equal proportion. One of their three methods fits

$$
L(N,D) = E + \frac{A}{N^{\alpha}} + \frac{B}{D^{\beta}},
$$

with estimates $\alpha \approx 0.34$, $\beta\approx 0.28$, and $E \approx 1.69$ nats. Here $E$ is interpreted as irreducible loss (the entropy of text under that tokeniser), $A/N^\alpha$ as the penalty for a finite model and $B/D^\beta$ as the penalty for finite data.

## Deriving the allocation

From lesson 3, training costs about $C = 6ND$ flops when contexts are short enough to neglect the attention term. So minimise $L$ subject to $ND = K$, with $K = C/6$. The stationarity condition, in terms of $\log N$, is

$$
\alpha A N^{-\alpha} = \beta B D^{-\beta}.
$$

At the optimum the two excess losses are in the fixed ratio $\beta:\alpha$, whatever the budget. Solving,

$$
\begin{aligned}
N^* &= \Big(\tfrac{\alpha A}{\beta B}\Big)^{\frac{1}{\alpha+\beta}} K^{\frac{\beta}{\alpha+\beta}},\\
D^* &= \Big(\tfrac{\beta B}{\alpha A}\Big)^{\frac{1}{\alpha+\beta}} K^{\frac{\alpha}{\alpha+\beta}},
\end{aligned}
$$

and the best achievable excess loss decays as

$$
L^* - E \;\propto\; C^{-\alpha\beta/(\alpha+\beta)}.
$$

```derivation
title: The constrained minimisation
---
Substitute $D = K/N$:

$$
f(N) = A N^{-\alpha} + B K^{-\beta} N^{\beta}.
$$

This is convex in $\log N$, so the stationary point is the unique minimum:

$$
\alpha A N^{-\alpha} = \beta B K^{-\beta} N^{\beta}
\;\Rightarrow\;
N^{\alpha+\beta} = \frac{\alpha A}{\beta B} K^{\beta}.
$$

Both loss terms then scale as $K^{-\alpha\beta/(\alpha+\beta)}$.
```

With the fitted values, $N^* \propto C^{0.45}$, $D^*\propto C^{0.55}$, and excess loss goes as $C^{-0.15}$. A tenfold increase in compute multiplies the excess by about $0.70$. That is the arithmetic of diminishing returns.

The disagreement with Kaplan was largely methodological. Later work (Porian et al., 2024) traced much of it to the cost of the final output layer being treated inconsistently and to training schedules not being tuned for each model size. Besiroglu et al. (2024) also reported problems with the fitting procedure for the parametric Chinchilla law and its intervals. Treat the exponents as estimates with model uncertainty far larger than their nominal standard errors.

"Compute-optimal" also is not "cost-optimal". A model that will be queried billions of times should be smaller than $N^*$ and trained on more data, since inference cost scales with $N$.

## Why power laws might appear

Nonparametric statistics produces exactly this behaviour. Take the Gaussian sequence model you get by expanding regression in an eigenbasis:

$$
y_j = \theta_j + \frac{\sigma}{\sqrt n}\, z_j ,
\qquad z_j \sim N(0,1).
$$

Suppose the target has $\theta_j^2 \asymp j^{-(2s+1)}$ with $s>0$. A model with $P$ features that keeps the first $J \le P$ coefficients has risk of order

$$
\sum_{j>J} \theta_j^2 + \frac{\sigma^2 J}{n}
\asymp J^{-2s} + \frac{J}{n}.
$$

Choosing $J$ optimally, subject to $J\le P$, gives

$$
R(P,n) \asymp P^{-2s} + n^{-2s/(2s+1)} .
$$

This has the Chinchilla shape: additive, with a capacity term and a data term, and $\alpha = 2s$, $\beta = 2s/(2s+1)$. The data exponent is the familiar minimax rate. Note that it relies on **regularisation**: fitting all $P$ coefficients would give variance $P/n$, and then bigger models would eventually hurt.

Kernel ridge regression gives a richer version: rates are set by the decay of the kernel eigenvalues together with the smoothness of the target in that eigenbasis (Caponnetto and De Vito, 2007), and learning curves can be computed mode by mode (Bordelon, Canatar and Pehlevan, 2020). Bahri et al. (2021) use such random-feature and kernel models to relate the exponents in $N$ and $D$ to the data spectrum.

The analogy has limits. A transformer learns its features, so there is no fixed eigenbasis. $N$ counts weights, not coefficients in an expansion. Text is dependent and heterogeneous. These models show that power laws are unsurprising when the data have structure at all scales; they do not predict $0.34$.

## The same calculation, Bayesianly

Give the sequence model the Gaussian prior $\theta_j \sim N(0, j^{-(2a+1)})$ independently. The posterior mean shrinks each coordinate:

$$
\hat\theta_j =
\frac{j^{-(2a+1)}}{j^{-(2a+1)} + \sigma^2/n}\, y_j .
$$

The factor is near one for $j \ll n^{1/(2a+1)}$ and near zero beyond, a soft version of truncation. So the effective number of parameters is of order $n^{1/(2a+1)}$, set by the prior and the sample size, not by how many coordinates the model nominally has. For a truth of Sobolev smoothness $s$, the squared-error rate is $n^{-2\min(a,s)/(2a+1)}$ (see Knapik, van der Vaart and van Zanten, 2011, for this analysis in a more general setting). It is minimax when $a=s$. A mismatched prior still gives a power law, with a worse exponent.

This has a moral for scaling exponents: they reflect the **pair** (data distribution, learning procedure). A different optimiser, initialisation or architecture acts like a different prior and can change $\beta$, not only the constant $B$.

## Parameters are not complexity

Classical intuition says a model with more parameters than observations must overfit. In the calculation above it need not, because shrinkage controls the effective dimension. Over-parameterised models fitted by gradient methods can show **double descent**, where test risk peaks near the point of interpolation and then falls again (Belkin et al., 2019; Nakkiran et al., 2020). Language model pretraining usually sits in a different regime, with far more tokens than parameters, so $D/N$ is around 20 at the Chinchilla optimum.

## Extrapolation

A scaling law is a regression on a log-log plot, used far outside the design points. Standard cautions apply, sharply.

- **The asymptote is weakly identified.** Over a limited range, $E + Ax^{-\alpha}$ allows trade-offs between $E$ and $\alpha$.
- **The regime can change.** New data sources, new architectures, long contexts (where $6ND$ fails) or running out of unique text change the law. Repeated data is not new data.
- **Loss is not the quantity of interest.** Performance on a task can be a sharply nonlinear function of per-token loss. Schaeffer, Miranda and Koyejo (2023) showed that many apparently "emergent" abilities look smooth under continuous metrics: if a task needs $k$ tokens all correct, exact-match accuracy behaves roughly like $p^k$ and looks flat before rising.
- **Average loss hides tails.** A rare skill contributes almost nothing to the corpus average, so the aggregate curve says little about when it is learned.

A sensible forecast therefore fits several functional forms, holds out the **largest** runs as a test of extrapolation, not a random subset, and reports the disagreement between forms. This is ordinary practice for dose-response or extreme-value extrapolation, and the same humility applies.

It also helps to separate interpolation from discovery. Within the range of the pilot runs, a fitted law is a good tool for choosing hyperparameters and spotting a run that is underperforming. Beyond that range it is a hypothesis about the next experiment.

```card
title: The price of the next nat
body: 'With the Chinchilla exponents, the best achievable excess loss falls like $C^{-0.15}$. Ten times the compute removes only about 30% of what was left.'
```

```quiz
question: |-
  In $E + AN^{-\alpha} + BD^{-\beta}$ with $ND$ fixed and $\alpha = \beta$, $A = 4B$, what is true at the optimum?
options:
  - '$N = D$'
  - 'The model term equals the data term'
  - 'The model term is four times the data term'
  - '$N = 16 D$'
answer: 1
explain: |-
  Stationarity gives $\alpha AN^{-\alpha} = \beta BD^{-\beta}$, so equal exponents mean equal excess terms, and then $N/D = (A/B)^{1/\alpha}$, which depends on $\alpha$.
```

```quiz
question: |-
  In the sequence model, the variance term is $P/n$ (all $P$ coefficients fitted without regularisation). What happens as $P$ grows with $n$ fixed?
options:
  - 'Risk decreases towards zero'
  - 'Risk settles at the data term, as in the Chinchilla form'
  - 'Risk eventually increases, so the additive capacity-plus-data form fails'
answer: 2
explain: |-
  Without truncation or shrinkage the variance grows with $P$. The separable form needs effective complexity to be controlled by $n$.
```

```quiz
question: |-
  Per-token accuracy rises smoothly from 0.80 to 0.95. A task needs 30 tokens all correct (treat them as independent). Roughly how does task accuracy move?
options:
  - 'From about 0.001 to about 0.21'
  - 'From 0.80 to 0.95'
  - 'From about 0.04 to about 0.60'
answer: 0
explain: |-
  $0.8^{30}\approx 0.0012$ and $0.95^{30}\approx 0.215$. A smooth improvement can look like an abrupt arrival.
```
