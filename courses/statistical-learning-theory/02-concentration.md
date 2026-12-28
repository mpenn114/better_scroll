---
title: Concentration inequalities and finite classes
summary: Sub-Gaussian variables, Hoeffding, Bernstein and McDiarmid, and the first generalisation bound.
minutes: 12
---
The central limit theorem says that $\hat R_n(f) - R(f)$ is approximately Gaussian with standard deviation of order $n^{-1/2}$. That is not enough for us. We need bounds valid at finite $n$, in the far tails, because we will ask many predictors to behave well at once and each gets only a tiny share of the failure probability.

## Sub-Gaussian variables

A random variable $X$ is **$\sigma^2$-sub-Gaussian** if for all real $\lambda$

$$
\mathbb E\, e^{\lambda(X - \mathbb EX)} \le e^{\lambda^2\sigma^2/2}.
$$

Its cumulant generating function is dominated by that of a Gaussian. Markov's inequality applied to $e^{\lambda(X-\mathbb EX)}$, then optimised at $\lambda = t/\sigma^2$, gives the **Chernoff bound**

$$
P(X - \mathbb EX \ge t) \le e^{-t^2/(2\sigma^2)}.
$$

Independent sub-Gaussian variables add like variances: the sum has parameter $\sum_i\sigma_i^2$, because moment generating functions multiply.

**Hoeffding's lemma.** If $X \in [a,b]$ almost surely then $X$ is sub-Gaussian with $\sigma^2 = (b-a)^2/4$.

```derivation
title: Proof by exponential tilting
---
Let $\psi(\lambda) = \log \mathbb E e^{\lambda(X - \mathbb EX)}$. This is the log-partition function of the exponential family obtained by tilting the law of $X$ by $e^{\lambda x}$. So $\psi'(\lambda)$ is the tilted mean minus $\mathbb EX$, and $\psi''(\lambda)$ is the tilted variance.

Every tilted law still lives on $[a,b]$. A variable on $[a,b]$ has variance at most $(b-a)^2/4$, since

$$
\mathrm{Var}(X) \le \mathbb E\Big(X - \tfrac{a+b}2\Big)^2
\le \tfrac{(b-a)^2}4.
$$

With $\psi(0) = \psi'(0) = 0$, Taylor's theorem gives $\psi(\lambda) \le \lambda^2 (b-a)^2/8$.
```

Combining these gives **Hoeffding's inequality**: for independent $X_i \in [a,b]$,

$$
P(\bar X - \mathbb E\bar X \ge t)
\le \exp\Big(\!-\frac{2nt^2}{(b-a)^2}\Big).
$$

## The first generalisation bound

Let the loss lie in $[0,1]$ and let $\mathcal F$ be finite, chosen before seeing the data. Apply Hoeffding to both tails for each $f$ and take a union bound. With probability at least $1-\delta$, simultaneously for all $f\in\mathcal F$,

$$
|\hat R_n(f) - R(f)|
\le \sqrt{\frac{\log(2|\mathcal F|/\delta)}{2n}}.
$$

By the ERM inequality of lesson 1, the estimation error is at most twice this. The class size enters only logarithmically. If $\mathcal F$ is a set of predictors described by $b$ bits, then $\log|\mathcal F| \le b\log 2$: we need $n$ large compared with the description length, a theme that returns as KL divergence in PAC-Bayes.

The independence of $\mathcal F$ from the data is essential. If you look at the data, design a predictor, and then treat it as a class of size one, the bound is simply false. This is the learning-theory form of the garden of forking paths.

It is worth comparing this with what asymptotics would suggest. The central limit theorem gives an interval of half-width about $z_{\delta}\sqrt{v/n}$, with $v$ the loss variance. Hoeffding has the same $n^{-1/2}$ and essentially the same $\sqrt{\log(1/\delta)}$ growth, but with $v$ replaced by its largest possible value, $1/4$. The finite-sample guarantee is therefore cheap when errors are near one half and expensive when they are near zero.

## Maxima

The same machinery controls expectations. If $Z_1,\dots,Z_N$ are centred $\sigma^2$-sub-Gaussian, **dependent or not**, then

$$
\mathbb E \max_j Z_j \le \sigma\sqrt{2\log N}.
$$

```derivation
title: Proof of the maximal inequality
---
For $\lambda > 0$, by Jensen,

$$
\begin{aligned}
e^{\lambda\, \mathbb E\max_j Z_j}
&\le \mathbb E\, e^{\lambda \max_j Z_j}
\le \sum_j \mathbb E e^{\lambda Z_j}\\
&\le N e^{\lambda^2\sigma^2/2}.
\end{aligned}
$$

So $\mathbb E\max_j Z_j \le \log N/\lambda + \lambda\sigma^2/2$. Set $\lambda = \sqrt{2\log N}/\sigma$.
```

The inequality needs only each marginal to be sub-Gaussian. Strong positive dependence only helps: if all the $Z_j$ are the same variable, the maximum has mean zero. The worst case is essentially independence or negative dependence, and for independent standard Gaussians $\mathbb E\max_j Z_j$ is asymptotically $\sqrt{2\log N}$, so the constant cannot be improved.

This explains the shape of the finite-class bound. There $Z_f = \hat R_n(f) - R(f)$ has $\sigma^2 = 1/(4n)$, and similar predictors have highly correlated $Z_f$. The union bound ignores this, which is why it is wasteful for a class containing many near-duplicates, such as a fine grid over a continuous parameter. The next lesson replaces the cardinality by quantities that see the duplication.

In Bayesian terms, you have met the logarithm before. A Laplace approximation to a marginal likelihood penalises a model by roughly half the parameter dimension times $\log n$, which counts, loosely, the number of distinguishable parameter values. The analogy is one of bookkeeping only: here nothing is averaged over a prior.

## Concentration of norms: an example

Let $Z\sim N(0, I_D/D)$, so $\|Z\|^2$ is a scaled $\chi^2_D$ with mean $1$ and variance $2/D$. A squared Gaussian is not sub-Gaussian (its moment generating function is infinite for large $\lambda$) but it is **sub-exponential**, and a Bernstein-type bound gives fluctuations of order $\sqrt{\log(1/\delta)/D}$. Two independent copies satisfy $Z^\top Z' \approx 0$ to order $D^{-1/2}$. In high dimensions random vectors have nearly fixed length and are nearly orthogonal. Lesson 7 turns exactly this into a counterexample.

## Bernstein: use the variance

Hoeffding uses only the range. For a Bernoulli variable with $p = 0.001$ it acts as though the variance were $1/4$. **Bernstein's inequality** does better: if the $X_i$ are independent, $|X_i - \mathbb EX_i| \le b$, and $v = \frac1n\sum_i \mathrm{Var}(X_i)$, then

$$
P(\bar X - \mathbb E\bar X \ge t)
\le \exp\Big(\!-\frac{nt^2}{2(v + bt/3)}\Big).
$$

For small $t$ the tail is Gaussian with the true variance; for large $t$ it is exponential, as for a Poisson count. Inverting, with probability at least $1-\delta$ and $L = \log(1/\delta)$,

$$
\bar X - \mathbb E\bar X
\le \sqrt{\frac{2vL}{n}} + \frac{2bL}{3n}.
$$

When $v$ is tiny the second term dominates and the rate is $1/n$, not $n^{-1/2}$. Lesson 4 builds on this.

A clean special case: suppose some $f\in\mathcal F$ has zero risk (the **realisable** case). A predictor with $R(f) > \varepsilon$ fits all $n$ points with probability at most $(1-\varepsilon)^n \le e^{-n\varepsilon}$. So with probability at least $1-\delta$, every ERM solution has $R(\hat f) \le \log(|\mathcal F|/\delta)/n$.

## McDiarmid: beyond averages

We will need concentration of $\sup_f (R(f) - \hat R_n(f))$, which is not an average. Say $g(z_1,\dots,z_n)$ has **bounded differences** $c_i$ if changing the $i$th argument alone changes $g$ by at most $c_i$. **McDiarmid's inequality** states that for independent $Z_i$,

$$
P(g - \mathbb Eg \ge t)
\le \exp\Big(\!-\frac{2t^2}{\sum_i c_i^2}\Big).
$$

The proof writes $g - \mathbb Eg$ as a sum of martingale increments obtained by revealing one $Z_i$ at a time, and applies Hoeffding's lemma conditionally to each. For the supremum above with losses in $[0,1]$, $c_i = 1/n$, so it lies within $\sqrt{\log(1/\delta)/(2n)}$ of its mean with probability $1-\delta$. All the dependence on the richness of $\mathcal F$ is now in the mean.

Two examples show the reach of the inequality. The number of distinct values among $n$ i.i.d. draws has $c_i = 1$, so it fluctuates by at most order $\sqrt n$, whatever the law. A kernel density estimate's $L^1$ error, with a kernel that is a probability density, has $c_i = 2/n$ for any bandwidth, so it concentrates at scale $n^{-1/2}$ even though its mean converges more slowly. In both cases McDiarmid says nothing about the size of the mean, only about the spread around it.

Its weakness mirrors Hoeffding's: it uses worst-case differences. The **Efron-Stein inequality** bounds the variance by average squared differences, and Talagrand's inequality is the Bernstein-type refinement for suprema of empirical processes, which underlies the localisation of lesson 4.

## Limitations

These results need independence (there are mixing and martingale extensions) and light tails. With heavy-tailed losses the empirical mean itself concentrates poorly, and one replaces it, for instance by a median of block means.

```card
title: A maximum barely notices dependence
body: 'The expected maximum of $N$ centred $\sigma^2$-sub-Gaussian variables is at most $\sigma\sqrt{2\log N}$, with no independence assumption at all. A million candidates cost a factor of about $5.3$.'
```

```quiz
question: 'You test $|\mathcal F| = 1000$ fixed classifiers on $n$ points and want all empirical errors within $\varepsilon$ of the truth with a given confidence. You then move to $10^6$ classifiers. By roughly what factor must $n$ grow, at $\delta = 0.05$?'
options:
  - '$1000$'
  - '$2$ or slightly less'
  - 'About $32$'
  - 'It need not grow'
answer: 1
explain: '$n \propto \log(2|\mathcal F|/\delta)$. The ratio is $\log(4\times 10^7)/\log(4\times 10^4) = 17.5/10.6 \approx 1.65$.'
```

```quiz
question: 'Losses are Bernoulli with $p = 0.01$. Why is Bernstein much sharper than Hoeffding for a deviation of $t = 0.005$?'
options:
  - 'It assumes the loss is Gaussian'
  - 'It drops the requirement of independence'
  - 'It has a better dependence on $n$ in the exponent'
  - 'It replaces the range-based proxy $1/4$ by the variance, about $0.0099$, plus a small correction'
answer: 3
explain: 'Both exponents are linear in $n$. Hoeffding gives $2nt^2$; Bernstein gives roughly $nt^2/(2v + 2t/3)$, about twenty times larger here.'
```

```quiz
question: 'Which step of the finite-class bound fails if the class is chosen after looking at the sample?'
options:
  - 'Hoeffding, because the losses of a data-dependent predictor are no longer independent with mean $R(f)$'
  - 'The union bound, which requires disjoint events'
  - 'The loss is no longer bounded'
  - 'Nothing, provided the class remains finite'
answer: 0
explain: 'Union bounds need no disjointness. The problem is that for data-dependent $f$, the summands are not i.i.d. draws with expectation $R(f)$.'
```
