---
title: 'Uniform convergence: Rademacher and VC'
summary: Symmetrisation turns a supremum over an infinite class into a measure of how well it correlates with random signs.
minutes: 13
---
The finite-class bound is useless for linear classifiers, of which there are uncountably many. But on $n$ points, infinitely many of them behave identically. We need a measure of the size of a class as seen by the data.

## Symmetrisation

Let $\mathcal G = \{z \mapsto \ell(f(x), y) : f\in\mathcal F\}$ be the **loss class**, with values in $[0,1]$. Let $\sigma_1,\dots,\sigma_n$ be independent signs, $\pm 1$ with equal probability (**Rademacher** variables). The **empirical Rademacher complexity** is

$$
\hat{\mathfrak R}_n(\mathcal G)
= \mathbb E_\sigma \sup_{g\in\mathcal G}
\frac1n\sum_{i=1}^n \sigma_i g(Z_i),
$$

and $\mathfrak R_n$ is its expectation over the sample. It measures how well the class can correlate with pure noise.

**Theorem.** With probability at least $1-\delta$, for all $g\in\mathcal G$,

$$
\mathbb Eg \le \frac1n\sum_i g(Z_i)
+ 2\mathfrak R_n(\mathcal G)
+ \sqrt{\frac{\log(1/\delta)}{2n}}.
$$

One may replace $\mathfrak R_n$ by $\hat{\mathfrak R}_n$, a computable data-dependent quantity, if the last term becomes $3\sqrt{\log(2/\delta)/(2n)}$.

```derivation
title: Proof by a ghost sample
---
By McDiarmid it suffices to bound $\mathbb E\sup_g(\mathbb Eg - P_ng)$, where $P_n g$ is the sample average. Draw an independent copy $Z'_1,\dots,Z'_n$ with averages $P'_n g$. Since $\mathbb Eg = \mathbb E' P'_n g$, Jensen gives

$$
\begin{aligned}
&\mathbb E\sup_g (\mathbb Eg - P_n g)\\
&\le \mathbb E\sup_g (P'_n g - P_n g)\\
&= \mathbb E\sup_g \tfrac1n\textstyle\sum_i (g(Z'_i) - g(Z_i)).
\end{aligned}
$$

Swapping $Z_i$ with $Z'_i$ does not change the joint law, so each difference may be multiplied by $\sigma_i$. Splitting the supremum into two parts then gives $2\mathfrak R_n(\mathcal G)$.
```

The factor of two and the signs have a familiar flavour. $\hat{\mathfrak R}_n$ is close in spirit to a resampling estimate of optimism: it asks how much a fit can be improved by exploiting random perturbations. For a linear smoother $Hy$ with Gaussian noise, the covariance penalty is proportional to $\mathrm{tr}(H)$, which likewise measures how strongly fitted values chase noise. The difference is that Rademacher complexity takes a supremum over a whole class rather than analysing one fitting rule.

The bound is essentially tight as a statement about the supremum. There is a matching lower bound of the form $\mathbb E\sup_g|\mathbb Eg - P_ng| \ge \tfrac12\mathfrak R_n$ minus a term of order $n^{-1/2}$. So if the Rademacher complexity does not vanish, uniform convergence fails; the looseness lies in using a supremum, not in symmetrisation.

To see the two extremes, take $\mathcal G$ to be a single function: the supremum disappears, $\mathbb E\sigma_i = 0$ and the complexity is zero, leaving only the Hoeffding term. At the other end, if $\mathcal G$ contains every 0-1 pattern on the sample, each sign vector can be matched and the complexity is of constant order, so no amount of this kind of data helps. Real classes sit between these, and how quickly the complexity decays with $n$ is what we need to determine.

## Finite behaviour: VC dimension

For 0-1 loss, only the vector $(g(Z_1),\dots,g(Z_n))$ matters. The **growth function** $\Pi(n)$ is the largest number of distinct labellings $\mathcal F$ can produce on $n$ points. A set is **shattered** if all $2^m$ labellings of its $m$ points occur. The **VC dimension** $d$ (Vapnik and Chervonenkis) is the size of the largest shattered set.

Massart's finite-class lemma, a case of the maximal inequality of lesson 2, gives $\hat{\mathfrak R}_n(\mathcal G) \le \sqrt{2\log\Pi(n)/n}$. The **Sauer-Shelah lemma** says that for $n \ge d \ge 1$,

$$
\Pi(n) \le \sum_{i=0}^d \binom ni \le \Big(\frac{en}{d}\Big)^d .
$$

Growth is exponential up to $d$ and then only polynomial. Hence

$$
\hat{\mathfrak R}_n(\mathcal G)
\le \sqrt{\frac{2d\log(en/d)}{n}}.
$$

A finer multi-scale argument (Dudley's chaining) removes the logarithm, giving $C\sqrt{d/n}$ for a universal constant $C$. Conversely, a binary class is learnable in the distribution-free sense if and only if $d$ is finite. Half-spaces in $\mathbb R^p$ with an intercept have $d = p+1$. Parameter counting is not the definition, though: $\{x \mapsto \mathrm{sign}(\sin \omega x)\}$ has one parameter and infinite VC dimension.

Two ideas are worth carrying away from the proof of Sauer-Shelah, though we omit it. First, it is purely combinatorial: no distribution appears. Second, the consequence $\log\Pi(n)\approx d\log(n/d)$ looks like the BIC penalty. A class of VC dimension $d$ behaves, on $n$ points, like a finite class described by about $d\log(n/d)$ nats.

The price of this generality is that VC bounds are **distribution-free**: they must hold for the least favourable input law. A half-space classifier on data concentrated near a line is charged for all $p+1$ dimensions. Rademacher complexity, computed on the actual sample, can exploit such structure.

## Contraction and linear classes

For real-valued predictors one peels off the loss. **Ledoux-Talagrand contraction**: if each $\varphi_i$ is $L$-Lipschitz, then

$$
\begin{aligned}
&\mathbb E_\sigma \sup_f \tfrac1n\textstyle\sum_i \sigma_i\varphi_i(f(x_i))\\
&\le L\, \mathbb E_\sigma \sup_f \tfrac1n\textstyle\sum_i \sigma_i f(x_i).
\end{aligned}
$$

Now take $f_w(x) = \langle w, x\rangle$ with $\|w\|_2 \le B$, and data with $\|x_i\|_2 \le r$. Then $\hat{\mathfrak R}_n \le Br/\sqrt n$.

```derivation
title: The linear class
---
By Cauchy-Schwarz, attained by aligning $w$ with the sum,

$$
\sup_{\|w\|\le B} \Big\langle w, \sum_i\sigma_i x_i\Big\rangle
= B\,\Big\|\sum_i\sigma_ix_i\Big\|.
$$

By Jensen, $\mathbb E\|\cdot\| \le (\mathbb E\|\cdot\|^2)^{1/2}$. Cross terms vanish because $\mathbb E\sigma_i\sigma_j = 0$, leaving $(\sum_i\|x_i\|^2)^{1/2} \le r\sqrt n$. Multiply by $B/n$.
```

The dimension has disappeared. A norm constraint controls complexity even in infinitely many dimensions, which lesson 5 exploits. With an $\ell_1$ ball of radius $B_1$ and $\|x_i\|_\infty \le r_\infty$ in $\mathbb R^p$, one gets $B_1 r_\infty\sqrt{2\log(2p)/n}$, the familiar mild dimension dependence of the lasso.

Contraction matters because it separates two issues that are otherwise tangled: the geometry of the predictor class, and the shape of the loss. Once $f_w$ is understood, the hinge, logistic and ramp losses all follow by reading off a Lipschitz constant. Squared loss is Lipschitz only on a bounded range, so there one must also assume bounded responses and predictions, and the constant grows with that bound.

## Margins

The 0-1 loss is not Lipschitz. For labels $y\in\{-1,1\}$, bound it above by the **ramp loss** of the **margin** $y f(x)$: equal to $1$ for margin at most $0$, to $0$ for margin at least $\gamma$, and linear between. It is $1/\gamma$-Lipschitz. So with probability $1-\delta$, for all $\|w\|\le B$,

$$
\begin{aligned}
P(Y f_w(X)\le 0)
&\le \hat R_\gamma(w) + \frac{2Br}{\gamma\sqrt n}\\
&+ \sqrt{\frac{\log(1/\delta)}{2n}},
\end{aligned}
$$

where $\hat R_\gamma$ is the average ramp loss and $\|X\|\le r$ almost surely.

A norm ball is what penalised estimation uses, and $\ell_2$ penalisation (**weight decay** in ML) is MAP estimation under a Gaussian prior. The analogy is only partial. The bound does not assume $w$ was drawn from anything, holds for every $w$ in the ball however it was found, and concerns predictive error rather than the posterior.

Choosing among nested classes follows naturally. If $\mathcal F_1\subset\mathcal F_2\subset\cdots$, apply the bound to class $k$ with confidence $\delta_k = \delta 2^{-k}$. All hold at once with probability $1-\delta$, so one may choose $k$ and $f$ by minimising empirical risk plus complexity penalty plus $\sqrt{\log(2^k/\delta)/(2n)}$. This is **structural risk minimisation**. The weights $2^{-k}$ act as a prior over model index, a first hint of lesson 6.

## Limitations

The supremum covers the worst member of $\mathcal F$, including ones your algorithm would never return. The rate is typically $n^{-1/2}$ even where faster rates hold. The next lesson addresses the second complaint, the last lesson the first.

```card
title: One parameter, infinite capacity
body: 'The classifiers $\mathrm{sign}(\sin\omega x)$ can realise every labelling of suitably chosen point sets of any size. Counting parameters does not measure capacity.'
```

```quiz
question: 'What is the VC dimension of the class of indicators of closed intervals $[a,b]$ on the line?'
options:
  - '$1$'
  - '$3$'
  - 'Infinite'
  - '$2$'
answer: 3
explain: 'Any two points can be labelled in all four ways. With three points $x_1<x_2<x_3$, no interval contains $x_1$ and $x_3$ but not $x_2$.'
```

```quiz
question: 'A class $\mathcal G$ of 0-1 functions is so rich that on almost every sample it realises all $2^n$ binary vectors. What is $\hat{\mathfrak R}_n(\mathcal G)$ on such a sample?'
options:
  - '$1/2$'
  - '$0$'
  - '$1$'
  - '$1/\sqrt n$'
answer: 0
explain: 'For each $\sigma$ choose $g_i = 1$ exactly when $\sigma_i = 1$. The sum is the fraction of positive signs, with expectation $1/2$. So $2\hat{\mathfrak R}_n = 1$ and the bound is vacuous.'
```

```quiz
question: 'In the margin bound, you scale the inputs by $10$ (so $r$ becomes $10r$). Which change leaves the bound unaltered?'
options:
  - 'Multiply $B$ by $10$'
  - 'Divide $\gamma$ by $10$'
  - 'Divide $B$ by $10$, keeping $\gamma$ fixed'
  - 'Multiply $n$ by $10$'
answer: 2
explain: 'Replacing $w$ by $w/10$ leaves every margin unchanged, so $\hat R_\gamma$ is the same, and $Br$ is unchanged. Multiplying $n$ by 10 would not compensate a factor of 10 in $r/\sqrt n$.'
```
