---
title: Risk, ERM and what you give up by not having a model
summary: The learning-theory framing, how it differs from model-based inference, the three-part error decomposition and no free lunch.
minutes: 12
---
A Bayesian analysis starts with a joint model, conditions on data, and reports a posterior. Its guarantees are mostly internal: if the prior and likelihood describe how the data arose, the posterior is the right summary of uncertainty. Learning theory asks a different question. Suppose we make almost no assumption about the data-generating distribution. We pick a predictor using a sample. What can we say about how it performs on fresh data?

## Set-up

Data are pairs $Z_i = (X_i, Y_i)$, drawn i.i.d. from an unknown distribution $P$. A **predictor** (ML also says *hypothesis*) is a function $f$ from inputs to predictions. A **loss** $\ell(f(x), y)$ scores one prediction. In **classification** $y$ takes finitely many labels, and the **0-1 loss** is $\mathbf 1\{f(x) \neq y\}$. In **regression** $y$ is real and squared loss is usual.

The **risk** and **empirical risk** are

$$
\begin{aligned}
R(f) &= \mathbb E_P\,\ell(f(X), Y),\\
\hat R_n(f) &= \frac1n\sum_{i=1}^n \ell(f(X_i), Y_i).
\end{aligned}
$$

The **Bayes risk** $R^* = \inf_f R(f)$ is the infimum over all measurable $f$. (The name refers to Bayes' rule for classification; no prior is involved.) Given a class $\mathcal F$, **empirical risk minimisation** (ERM) returns

$$
\hat f \in \arg\min_{f\in\mathcal F} \hat R_n(f).
$$

The **training set** is the sample used to choose $\hat f$. **Generalisation** refers to the gap $R(\hat f) - \hat R_n(\hat f)$. This gap is not centred at zero: $\hat f$ was chosen to make the second term small, the familiar optimism that AIC and cross-validation try to correct.

## Relation to model-based inference

Take $f$ to be a conditional density $p_\theta(y\mid x)$ and the loss to be $-\log p_\theta(y\mid x)$. Then ERM is maximum likelihood. If the true conditional is $p_0$,

$$
R(\theta) - R(p_0)
= \mathbb E_X\, \mathrm{KL}(p_0 \,\|\, p_\theta).
$$

So under log loss, excess risk is an expected Kullback-Leibler divergence, and minimising risk over a misspecified family targets the KL projection of the truth, as in White's analysis of misspecified maximum likelihood.

The difference is one of emphasis, and it matters.

- **The target.** Inference usually targets a parameter. Learning theory targets predictive performance, so two very different parameter vectors with the same risk are equally good. Identifiability is often irrelevant.
- **The assumptions.** The class $\mathcal F$ is a set of candidate predictors, not a claim about $P$. Guarantees are relative: "nearly as good as the best in $\mathcal F$".
- **The nature of the statement.** Results are typically frequentist, non-asymptotic and uniform over $P$: with probability at least $1-\delta$ over the sample, excess risk is at most some $\varepsilon(n, \delta, \mathcal F)$. This is called a PAC (probably approximately correct) statement.

The price is that worst-case statements can be very conservative for the particular $P$ in front of you.

## Three sources of error

In practice we do not compute $\hat f$ exactly. An optimiser, for example gradient descent stopped after some number of steps, returns $\tilde f \in \mathcal F$. Let $f_{\mathcal F}$ attain $\inf_{f\in\mathcal F} R(f)$ (assume it exists). Then identically

$$
\begin{aligned}
R(\tilde f) - R^*
&= \underbrace{R(\tilde f) - R(\hat f)}_{\text{optimisation}}\\
&+ \underbrace{R(\hat f) - R(f_{\mathcal F})}_{\text{estimation}}\\
&+ \underbrace{R(f_{\mathcal F}) - R^*}_{\text{approximation}}.
\end{aligned}
$$

**Approximation** error is deterministic and shrinks as $\mathcal F$ grows. **Estimation** error is due to the finite sample and tends to grow with the richness of $\mathcal F$. This is the bias-variance trade-off in a more general dress; for squared loss the excess risk is exactly $\mathbb E(f(X) - \mathbb E[Y\mid X])^2$. **Optimisation** error is computational. Note that it is defined through population risk, so it can be negative: stopping early may give a better predictor than the exact minimiser. Bottou and Bousquet (2008) used this decomposition to argue that with very large datasets, a cheap, sloppy optimiser can be the right choice.

The estimation term has a basic bound that drives the next two lessons:

$$
R(\hat f) - R(f_{\mathcal F})
\le 2 \sup_{f\in\mathcal F} |\hat R_n(f) - R(f)|.
$$

```derivation
title: The ERM inequality
---
Add and subtract empirical risks:

$$
\begin{aligned}
R(\hat f) - R(f_{\mathcal F})
&= [R(\hat f) - \hat R_n(\hat f)]\\
&+ [\hat R_n(\hat f) - \hat R_n(f_{\mathcal F})]\\
&+ [\hat R_n(f_{\mathcal F}) - R(f_{\mathcal F})].
\end{aligned}
$$

The middle bracket is at most $0$ because $\hat f$ minimises $\hat R_n$. Each of the other two is at most the supremum. Only the first bracket really needs uniformity: $f_{\mathcal F}$ is fixed, whereas $\hat f$ depends on the data.
```

## A worked comparison

Take regression with $y = f_0(x) + \epsilon$, noise of mean zero and variance $\sigma^2$ independent of $x$, and $\mathcal F$ the linear functions $\theta^\top x$ on $\mathbb R^d$. A Bayesian linear model assumes $f_0$ is linear and asks about $\theta$. The risk view allows any $f_0$ with finite second moment. The best linear predictor $\theta^* = (\mathbb E XX^\top)^{-1}\mathbb E[XY]$ exists whether or not the model is right, and

$$
R(\theta) - R(\theta^*)
= \mathbb E\big[\big((\theta-\theta^*)^\top X\big)^2\big].
$$

This holds because the residual $Y - \theta^{*\top}X$ is uncorrelated with $X$. The irreducible risk $R^*=\sigma^2$, the approximation error is the squared distance from $f_0$ to the linear span in $L^2(P_X)$, and the estimation error is the quadratic form above evaluated at the fitted $\hat\theta$.

Under a correct Gaussian model one computes the estimation error exactly, often conditionally on the design. Without it, the same quantity needs control of how well the empirical second-moment matrix approximates the population one, and of residuals that are no longer independent of $x$ in distribution, only uncorrelated with it. That is where concentration inequalities come in.

It also shows why guarantees come with assumptions on tails or boundedness even when there is no model. "Distribution-free" never means assumption-free: a single rare input with enormous leverage can make the expected risk of least squares very large.

## No free lunch

Can we avoid choosing $\mathcal F$ and learn from data alone? No. Let inputs be uniform on $N$ points, and let labels be $y = f(x)$ for an unknown $f: \{1,\dots,N\} \to \{0,1\}$. Draw $f$ uniformly from all $2^N$ functions. Any learning rule, however clever, has no information about $f(x)$ at an unseen $x$, so it errs there with probability $1/2$. A test point is unseen with probability $(1-1/N)^n \ge 1 - n/N$. Hence

$$
\mathbb E_f\, \mathbb E_S\, R_f(A_S)
\ge \tfrac12\Big(1-\frac nN\Big),
$$

where $A_S$ is the rule's output from sample $S$. An average over $f$ is a lower bound for the worst $f$. With $N = 2n$, every algorithm has some target, itself perfectly predictable, on which its expected error is at least $1/4$.

For a Bayesian this is transparent. A uniform prior over all labellings makes the labels independent, so the posterior predictive at a new point equals the prior predictive. There is no learning without prior structure. Learning theory encodes that structure in $\mathcal F$ (or in a preference ordering over it) instead of in a prior.

## What this does not say

No free lunch is a statement about uniform averages over all targets. It does not say that all algorithms are equally good on the problems that occur in practice. It says that whatever advantage one has must come from a match between its **inductive bias** (the preferences built into it) and those problems. Also, there do exist **universally consistent** rules, such as $k$-nearest neighbours with $k\to\infty$ and $k/n\to 0$, whose risk converges to $R^*$ for every $P$. There is no contradiction: the convergence can be arbitrarily slow, and no rate holds uniformly over all $P$.

```card
title: Learning without assumptions is impossible
body: 'If all labellings of $N$ points are equally likely, every algorithm, from linear regression to a giant neural network, is a coin flip on unseen points.'
```

```quiz
question: 'In the decomposition above, which term can be negative?'
options:
  - 'Approximation, since a sufficiently rich class can achieve lower risk than the Bayes predictor'
  - 'Estimation, since the sample may happen to be unusually informative'
  - 'Optimisation, since an inexact minimiser may have lower population risk than the exact one'
  - 'None, since each is an excess risk relative to a minimiser'
answer: 2
explain: 'Estimation compares $R(\hat f)$ with the class infimum and approximation compares that infimum with $R^*$, so both are non-negative. $\hat f$ minimises empirical, not population, risk, so $R(\tilde f) < R(\hat f)$ is possible.'
```

```quiz
question: 'Inputs are uniform on $N = 1000$ points, $n = 100$, and the labelling is uniformly random. What is the expected risk of the rule that memorises seen labels and guesses at random elsewhere?'
options:
  - 'About $0.45$'
  - '$0.05$'
  - '$0.5$ exactly'
  - 'About $0.25$'
answer: 0
explain: '$\tfrac12(1-1/1000)^{100} \approx 0.5 \times 0.905 = 0.452$. Memorisation helps only on the roughly 10 per cent of test points already seen.'
```

```quiz
question: 'The bound $R(\hat f) - R(f_{\mathcal F}) \le 2\sup_{\mathcal F}|\hat R_n - R|$ is applied to an optimiser that returns $\tilde f$ with $\hat R_n(\tilde f) \le \hat R_n(\hat f) + \epsilon$. What is the right modification?'
options:
  - 'Nothing changes, because the supremum already covers $\tilde f$'
  - 'Add $\epsilon$ to the right-hand side'
  - 'The bound becomes invalid for any $\epsilon > 0$'
  - 'Multiply the right-hand side by $1+\epsilon$'
answer: 1
explain: 'Only the middle bracket in the proof changes: it is now at most $\epsilon$ instead of $0$.'
```
