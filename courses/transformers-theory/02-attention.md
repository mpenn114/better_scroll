---
title: Attention, from kernel smoothing to softmax over dot products
summary: Attention is a learned Nadaraya-Watson smoother whose scaling, symmetries and gradients can be derived exactly.
minutes: 12
---

We need a network that computes $h_t$ from a context of variable length. The central difficulty is that which earlier tokens matter depends on their content: in "the keys to the cabinet are", the verb must find "keys", wherever it is. Attention solves this with a data-dependent weighted average.

## Start with Nadaraya-Watson

Given pairs $(k_i, v_i)$ and a query point $q$, the Nadaraya-Watson regression estimate is

$$
\hat v(q) = \sum_{i=1}^n
\frac{K(q,k_i)}{\sum_j K(q,k_j)}\, v_i .
$$

Take a Gaussian kernel with unit bandwidth and expand the square:

$$
e^{-\|q-k_i\|^2/2} =
e^{-\|q\|^2/2}\, e^{q^\top k_i}\, e^{-\|k_i\|^2/2}.
$$

The factor in $q$ alone cancels in the ratio. If the keys share a common norm, the last factor cancels too, and the weights are exactly the softmax of the inner products $q^\top k_i$. If the norms differ, dot-product weighting tilts towards long keys relative to the Gaussian smoother.

The difference from classical smoothing is where the geometry comes from. In kernel regression you choose the metric and perhaps cross-validate a bandwidth. Here the coordinates themselves are learned.

## A variational reading

Softmax also solves an optimisation problem you know as the Gibbs variational principle. For scores $s \in \mathbb R^n$ and temperature $\tau>0$,

$$
\mathrm{softmax}(s/\tau) =
\arg\max_{p\in\Delta}\;
\big\{ p^\top s + \tau H(p) \big\},
$$

where $\Delta$ is the probability simplex and $H$ the entropy, and the maximum value is $\tau \log \sum_i e^{s_i/\tau}$. Attention is a relaxed, differentiable version of "look up the best match": $\tau \to 0$ gives the argmax (ties shared), $\tau\to\infty$ gives uniform averaging. A hard lookup has zero derivative almost everywhere, so it could not be trained by gradients.

## Self-attention

Each token $i$ has a current representation $x_i \in \mathbb R^{d}$, initially a learned vector (its **embedding**). Three learned linear maps produce

$$
q_i = W_Q x_i,\quad
k_i = W_K x_i,\quad
v_i = W_V x_i,
$$

called the **query**, **key** and **value**. With $q_i, k_i \in \mathbb R^{d_k}$, the output at position $t$ is

$$
o_t = \sum_i a_{ti} v_i,\quad
a_{ti} = \mathrm{softmax}_i\!\Big(\frac{q_t^\top k_i}{\sqrt{d_k}}\Big).
$$

In matrix form, with tokens as rows, $O = \mathrm{softmax}(QK^\top/\sqrt{d_k})\,V$, the softmax acting row by row. Because $q$ and $k$ come from separate maps, the similarity is a general bilinear form $x_t^\top W_Q^\top W_K x_i$. It need not be symmetric or positive definite: "what I am looking for" differs from "what I am".

## Why divide by the square root of the dimension

Suppose the components of $q$ and $k$ are independent with mean 0 and variance 1. Then $q^\top k = \sum_{j=1}^{d_k} q_j k_j$ is a sum of independent terms, each with mean $\mathbb E q_j \mathbb E k_j = 0$ and variance $\mathbb E q_j^2 \, \mathbb E k_j^2 = 1$. So

$$
\mathrm{Var}(q^\top k) = d_k .
$$

Unscaled logits therefore have standard deviation $\sqrt{d_k}$. Softmax depends on differences of logits, and differences of order $\sqrt{d_k}$ make the largest weight close to 1 when $d_k$ is large relative to $\log n$. The smoother degenerates into nearest-neighbour lookup: the effective bandwidth has gone to zero. Dividing by $\sqrt{d_k}$ keeps the logits of order one.

The assumption describes the network **at initialisation**. Training can and does produce sharp attention when that is useful. The scaling is about starting in a region where gradients are informative.

## The softmax Jacobian

To see why saturation hurts, let $p = \mathrm{softmax}(s)$. Differentiating $\log p_i = s_i - \log\sum_j e^{s_j}$ gives

$$
J = \frac{\partial p}{\partial s} = \mathrm{diag}(p) - pp^\top .
$$

You have met this matrix: it is the covariance of a one-hot categorical variable, the Hessian of the log-partition function. It is symmetric positive semidefinite, and for $u \in \mathbb R^n$, $u^\top J u = \mathrm{Var}_p(u)$, the variance of $u_I$ when $I \sim p$. Hence constants are in its null space, and its operator norm is at most $1/2$. As $p$ approaches a vertex of the simplex, $J \to 0$: a saturated attention head receives almost no gradient telling it to look elsewhere.

The derivative of the output with respect to the query is also revealing:

$$
\frac{\partial o}{\partial q}
= \frac{1}{\sqrt{d_k}}\, \mathrm{Cov}_p(v, k).
$$

It is the attention-weighted covariance between values and keys.

```derivation
title: The output Jacobian
---
Stack values and keys as rows of $V$ and $K$. Then $o = V^\top p$ and $s = Kq/\sqrt{d_k}$, so

$$
\begin{aligned}
\frac{\partial o}{\partial q}
&= V^\top J K / \sqrt{d_k},\\
V^\top J K
&= \sum_i p_i v_i k_i^\top - \bar v\,\bar k^\top ,
\end{aligned}
$$

where $\bar v = \sum_i p_i v_i$ and $\bar k = \sum_i p_i k_i$.
```

## Multiple heads

One softmax produces one set of weights, so one notion of relevance. **Multi-head** attention runs $H$ attention operations in parallel, each with its own maps into dimension $d_k = d/H$, concatenates the $H$ outputs and applies a further linear map $W_O \in \mathbb R^{d\times d}$. Equivalently, the layer output is a sum over heads of low-rank linear images of weighted averages. One head can track syntax while another tracks repeated names, at about the same cost as a single head of full width.

## Permutation equivariance

**Proposition.** Without positional information or masking, self-attention satisfies $F(\Pi X) = \Pi F(X)$ for every permutation matrix $\Pi$.

*Proof.* Replacing $X$ by $\Pi X$ replaces $Q, K, V$ by $\Pi Q, \Pi K, \Pi V$, so the score matrix $S$ becomes $\Pi S \Pi^\top$. Row-wise softmax commutes with this: $\mathrm{softmax}(\Pi S\Pi^\top) = \Pi\,\mathrm{softmax}(S)\,\Pi^\top$. The output is $\Pi A\Pi^\top \Pi V = \Pi A V$. $\square$

So the layer is a function on **sets** of tokens (with multiplicity), applied at each element. In "dog bites man" and "man bites dog", each word receives the same output in both. Word order must be injected separately. Conversely, when the data really are exchangeable, as for a dataset of i.i.d. observations, this symmetry is exactly what you want.

If instead queries come from one sequence and keys and values from another (**cross-attention**), the output is invariant to permuting the second sequence and equivariant in the first.

## Cost and parameters of one layer

For $n$ tokens, forming $QK^\top$ takes order $n^2 d_k$ operations per head, and applying the weights to $V$ takes the same order. The number of parameters, about $4d^2$ across $W_Q, W_K, W_V, W_O$, does not depend on $n$. So one set of weights defines a smoother for every context length, with a quadratic price for longer ones. In the statistical picture, the parameters specify **how to build** a kernel, and each input then supplies its own design points.

## What the kernel analogy misses

The smoother output is a convex combination of values, so one head cannot extrapolate beyond the convex hull of the $v_i$; the surrounding linear maps and nonlinear layers must do that. The weights sum to one, so a head cannot say "nothing here is relevant"; in practice models often park spare attention on an early token. And there is no consistency theory of the usual kind: the "data" being smoothed are a handful of context tokens, the feature map is learned from a different objective, and layers feed smoothed outputs back in as new keys and queries. The analogy explains one layer well and a deep stack poorly.

```card
title: Attention is Nadaraya-Watson
body: 'With equal-norm keys, softmax of $q^\top k_i$ is exactly the Gaussian-kernel smoother. What is new is that the space in which distances are measured is learned.'
```

```quiz
question: |-
  Entries of $q$ are independent with mean 0 and variance 1; entries of $k$ are independent of $q$ with mean 0 and variance $\sigma^2$. What should the dot product be divided by to have unit variance?
options:
  - '$\sigma \sqrt{d_k}$'
  - '$\sigma^2 d_k$'
  - '$\sqrt{d_k}$ regardless of $\sigma$'
  - '$\sigma d_k$'
answer: 0
explain: |-
  Each term has variance $\sigma^2$, so the sum has variance $\sigma^2 d_k$ and standard deviation $\sigma\sqrt{d_k}$.
```

```quiz
question: |-
  The mean of $q$ and of $k$ entries is $\mu \neq 0$ rather than 0, with all entries independent. What happens to the dot products as $d_k$ grows, before scaling?
options:
  - 'Nothing changes, since softmax is shift invariant'
  - 'They acquire a mean of order $d_k$, though only the fluctuations between keys affect the softmax'
  - 'Their variance stops growing with $d_k$'
answer: 1
explain: |-
  The mean is $d_k \mu^2$. A shift common to all keys cancels in softmax. The fluctuations between keys, conditional on $q$, still have variance of order $d_k$.
```

```quiz
question: |-
  All logits are equal, so $p_i = 1/n$. What is the largest eigenvalue of $\mathrm{diag}(p) - pp^\top$?
options:
  - '$1/2$'
  - '$0$'
  - '$1/n$'
  - '$1 - 1/n$'
answer: 2
explain: |-
  The matrix is $(I - \mathbf 1\mathbf 1^\top/n)/n$, a projection scaled by $1/n$.
```
