---
title: Where classical bounds struggle with deep networks
summary: Random labels, norm bounds, a counterexample to uniform convergence, stability, information bounds and conformal prediction.
minutes: 14
---
A **deep network** is a function $x\mapsto W_L\,\phi(W_{L-1}\cdots\phi(W_1x))$: alternating **layers** of linear maps $W_i$ (the **weights**) and a fixed componentwise nonlinearity $\phi$, such as $\max(0,t)$. It is fitted by **stochastic gradient descent** (SGD), which follows gradients of the loss on small random subsets of the data. Such models often have far more parameters than data points, fit the training set exactly, and still predict well.

## The randomisation experiment

Zhang, Bengio, Hardt, Recht and Vinyals (2017) trained standard image classification networks after replacing the labels with random ones. Training error still reached essentially zero. This is an empirical finding, and its logic is sharp. If the class can fit random labels on typical samples, its empirical Rademacher complexity is near its maximum (lesson 3), so any uniform bound over that class is vacuous. The same architecture, algorithm and explicit regularisation generalise well on the true labels.

It does not show that learning theory is wrong. It shows that the explanation cannot depend only on the class. It must involve the data distribution, the algorithm, or both.

## Norm-based bounds

One response: SGD returns networks of limited norm, so bound that subclass, as in the linear case. Bartlett, Foster and Telgarsky (2017) prove a margin bound whose complexity term scales, up to logarithms, as

$$
\frac{\|X\|_F}{\gamma n}
\prod_{i=1}^L \|W_i\|_\sigma
\Big(\sum_{i=1}^L
\frac{a_i^{2/3}}{\|W_i\|_\sigma^{2/3}}\Big)^{3/2}.
$$

Here $\|W\|_\sigma$ is the spectral norm (largest singular value), $a_i$ is an entrywise-type $(2,1)$ norm of $W_i^\top$ measured from a reference matrix, $\gamma$ is the margin, $\phi$ is taken to be 1-Lipschitz, and $\|X\|_F$ is the root of the summed squared input norms. Parameter count appears only in logarithms, and the quantity tracks the difficulty of the labels: random labels need larger normalised norms.

The difficulty is size. The product over layers is typically enormous, and such bounds are vacuous for realistic networks. Nagarajan and Kolter observed empirically that some of these norm quantities even *grow* with $n$ fast enough that the bound increases with more data.

## Can any uniform bound work?

Perhaps we only need to restrict the class to what SGD actually outputs on this distribution. Nagarajan and Kolter (2019) show that even this can fail. A stripped-down version of their linear example: $x = (y\mu, z)$, with label $y=\pm1$ equally likely, a signal $\mu$ of length $s$, and noise $z\sim N(0,\sigma^2 I_D/D)$ independent of $y$. One gradient step from zero gives $w\propto\sum_i y_ix_i$.

```derivation
title: Sketch of the failure
---
Take $w = \sum_j y_jx_j = (n\mu, \sum_j y_jz_j)$. On a fresh point the margin is

$$
y\,w^\top x = ns^2 + y\Big(\sum_j y_jz_j\Big)^\top z,
$$

where the second term has standard deviation about $\sigma^2\sqrt{n/D}$. Test error is small if $ns^2 \gg \sigma^2\sqrt{n/D}$.

Now form a ghost sample $S'$ by flipping every noise vector, $z_i\to -z_i$. It has the same law as the training sample. On its $i$th point,

$$
y_i w^\top x'_i
= ns^2 - \|z_i\|^2
- \sum_{j\ne i} y_iy_j z_j^\top z_i .
$$

Here $\|z_i\|^2\approx\sigma^2$. If $ns^2\ll\sigma^2$, the margin is negative.
```

Both conditions hold when

$$
\frac{\sigma^2}{\sqrt{nD}} \ll s^2 \ll \frac{\sigma^2}{n},
$$

possible once $D\gg n$. So a typical learned classifier has near-zero risk, yet misclassifies nearly all of a perfectly legitimate sample $S'$ tied to its own training data. A two-sided uniform bound over any set containing most learned classifiers must cover that gap, so it is near $1$. The result is for particular constructions; it shows that uniform convergence *may* be unable to explain generalisation, not that it always is. One-sided and localised variants can escape.

The geometry is worth restating. The learned $w$ has a useful component along $\mu$ and a large, nearly useless component that memorises the training noise. A fresh noise vector is almost orthogonal to that memorised part, so it does no harm at test time. A training noise vector, or its negative, is aligned with it, so it dominates the prediction there. The decision boundary is simple on the data distribution and intricate only near the sample. A uniform bound cannot distinguish harmless intricacy from harmful.

## Stability: bound the algorithm

An algorithm $A$ has **uniform stability** $\beta$ if replacing one training point changes the loss at any test point by at most $\beta$. Then $\mathbb E[R(A(S)) - \hat R_n(A(S))] \le \beta$, with no reference to the size of the class (Bousquet and Elisseeff, 2002).

```derivation
title: Why stability implies generalisation
---
Let $S^i$ have $z_i$ replaced by a fresh $z'_i$. By exchangeability,

$$
\mathbb E\,\ell(A(S), z_i) = \mathbb E\,\ell(A(S^i), z'_i).
$$

The left side averaged over $i$ is the expected training loss. The expected risk is $\mathbb E\,\ell(A(S),z'_i)$. The difference between these is at most $\beta$.
```

For a convex loss that is $G$-Lipschitz in $w$ with penalty $\tfrac\lambda2\|w\|^2$, strong convexity gives $\beta\le 2G^2/(\lambda n)$. Hardt, Recht and Singer (2016) showed that SGD on convex, smooth, Lipschitz losses with small enough steps has $\beta\le (2G^2/n)\sum_t\alpha_t$, where $\alpha_t$ are the step sizes: stopping early regularises. For non-convex networks the available bounds are much weaker.

## Information-theoretic bounds

Let $W = A(S)$, possibly random. If the loss is $\tau$-sub-Gaussian for each fixed $w$, then Xu and Raginsky (2017) give

$$
\big|\mathbb E[R(W)-\hat R_n(W)]\big|
\le\sqrt{\frac{2\tau^2 I(W;S)}{n}},
$$

where $I(W;S)$ is mutual information. It follows from Donsker-Varadhan, and is PAC-Bayes averaged over samples with the optimal prior, the marginal of $W$. The catch: for deterministic algorithms and continuous data, $I(W;S)$ is often infinite. Added noise, or the **conditional** mutual information of Steinke and Zakynthinou (2020), repairs this.

Stability and information are two views of one requirement: the output should not reveal much about any particular observation. Bayesians meet the same idea in leave-one-out diagnostics, where a highly influential point signals that conclusions rest on it. These bounds ask for low influence on average, and say nothing about the conditional gap for the dataset actually observed unless strengthened to high-probability forms.

## A contrast: conformal prediction

Conformal methods give up on explaining generalisation and certify the output. Fit any model on one dataset. On $n$ fresh calibration points compute a score such as $s_i = |y_i - \hat f(x_i)|$. Let $\hat q$ be the $\lceil (n+1)(1-\alpha)\rceil$th smallest (infinite if that index exceeds $n$), and report $C(x) = \{y : |y-\hat f(x)|\le\hat q\}$. If calibration and test points are exchangeable,

$$
P\big(Y_{n+1}\in C(X_{n+1})\big)\ge 1-\alpha .
$$

The reason is that the rank of the test score among all $n+1$ is uniform (or better, with ties). No model need be right. But coverage is **marginal**, averaged over calibration and test draws; distribution-free conditional coverage at each $x$ is impossible in any useful sense. A useless $\hat f$ simply yields wide sets. Compare a posterior predictive interval: conditional on $x$, but only as good as the model.

## Where this leaves us

Current empirical and theoretical work points to the **implicit bias** of the optimiser (among interpolating solutions, gradient descent on least squares from zero picks the minimum norm one), to "benign overfitting" in certain high-dimensional regressions (Bartlett, Long, Lugosi and Tsigler, 2020), and to structure in real data. A general, quantitative theory of why deep networks generalise is still open.

```card
title: Perfect on test, wrong on a twin of the training set
body: 'In high dimensions a linear classifier can have tiny test error yet misclassify almost every point of a dataset made by negating the noise in its own training data.'
```

```quiz
question: 'What does the random-label experiment rule out?'
options:
  - 'Any theoretical explanation of generalisation in deep networks, since the same network both fits noise and predicts real labels well'
  - 'Explanations based on algorithmic stability for the true data distribution'
  - 'Explanations based on uniform convergence over the whole class reachable by the architecture and algorithm, independently of the data'
  - 'Good test performance of models that interpolate'
answer: 2
explain: 'Random labels are a different data distribution. Data-dependent or distribution-dependent arguments, including stability on the true distribution, are not excluded by this alone.'
```

```quiz
question: 'Split conformal with $n=19$ calibration points and $\alpha = 0.1$, no ties. Which statement is right?'
options:
  - 'Use the 17th smallest score; coverage is exactly $0.9$'
  - 'Use the 19th smallest score; coverage is $0.95$ at every $x$'
  - 'The set must be infinite'
  - 'Use the 18th smallest score; marginal coverage is $0.9$'
answer: 3
explain: '$\lceil 20\times0.9\rceil = 18$ and the test rank is uniform on $1,\dots,20$, so coverage is $18/20$. It is not conditional on $x$.'
```

```quiz
question: 'In the ghost-sample construction, what happens if $ns^2 \gg \sigma^2$?'
options:
  - 'Test error becomes large'
  - 'The ghost points are also classified correctly, so the construction no longer demonstrates a failure'
  - '$S''$ no longer has the same law as $S$'
  - 'The weight vector becomes zero'
answer: 1
explain: 'The signal term then exceeds the self-overlap $\|z_i\|^2\approx\sigma^2$. Symmetry of the noise still makes $S''$ equal in law to $S$.'
```
