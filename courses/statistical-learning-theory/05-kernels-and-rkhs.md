---
title: Kernels, RKHSs and their uneasy marriage with Gaussian processes
summary: The representer theorem, why GP sample paths miss the RKHS, and kernel ridge rates via effective dimension.
minutes: 13
---
Lesson 3 showed that norm-bounded linear classes have dimension-free complexity. So map inputs into a very high or infinite dimensional feature space and stay linear there. Kernel methods do this without ever computing the features.

## Reproducing kernel Hilbert spaces

A **kernel** $k(x,x')$ is a symmetric positive semi-definite function, that is, a GP covariance function. A **reproducing kernel Hilbert space** (RKHS) $\mathcal H$ is a Hilbert space of functions in which evaluation $f\mapsto f(x)$ is continuous. The Moore-Aronszajn theorem gives a bijection between kernels and RKHSs, with the **reproducing property**

$$
f(x) = \langle f, k(\cdot, x)\rangle_{\mathcal H}.
$$

Hence $|f(x)|\le \|f\|_{\mathcal H}\sqrt{k(x,x)}$: the norm controls pointwise values. By the same calculation as for linear classes, the ball $\|f\|_{\mathcal H}\le B$ has $\hat{\mathfrak R}_n \le (B/n)\sqrt{\sum_i k(x_i,x_i)}$.

The **feature map** is $x\mapsto k(\cdot,x)$, and $f$ is linear in it. Algorithms need only the inner products $k(x,x')$, which is the **kernel trick**. For example, the squared exponential kernel corresponds to infinitely many features, yet costs one exponential to evaluate. The **support vector machine**, a classical ML classifier, is what one gets with the hinge loss $\max(0, 1-yf(x))$ and the squared RKHS penalty.

## The representer theorem

Consider minimising over $f\in\mathcal H$

$$
L\big(f(x_1),\dots,f(x_n)\big) + \Omega(\|f\|_{\mathcal H}),
$$

with $\Omega$ strictly increasing. Then every minimiser has the form $f = \sum_i \alpha_i k(\cdot,x_i)$.

```derivation
title: Proof
---
Write $f = f_\parallel + f_\perp$, with $f_\parallel$ in the span of the $k(\cdot,x_i)$. Then $f_\perp(x_i) = \langle f_\perp, k(\cdot,x_i)\rangle = 0$, so the loss term ignores $f_\perp$. But $\|f\|^2 = \|f_\parallel\|^2 + \|f_\perp\|^2$. A non-zero $f_\perp$ strictly increases the penalty, so a minimiser has none.
```

**Kernel ridge regression** (KRR) takes squared loss:

$$
\min_f \frac1n\sum_i (y_i - f(x_i))^2 + \lambda\|f\|_{\mathcal H}^2 .
$$

Its solution is $\hat f(x) = k_x^\top (K + n\lambda I)^{-1}y$, with $K$ the Gram matrix $k(x_i,x_j)$ and $k_x$ the vector $k(x,x_i)$. This is the GP posterior mean with noise variance $s^2 = n\lambda$. Note the scaling: a GP with fixed prior and noise corresponds to $\lambda = s^2/n$, a specific and fairly weak regularisation.

The GP posterior variance also has an RKHS meaning. With noise-free observations it equals the squared worst-case interpolation error at $x$ over the unit ball of $\mathcal H$.

```derivation
title: Why the KRR formula holds
---
By the representer theorem put $f=\sum_j\alpha_jk(\cdot,x_j)$. The fitted values are $K\alpha$ and $\|f\|^2 = \alpha^\top K\alpha$. Setting the gradient of $\frac1n\|y-K\alpha\|^2 + \lambda\alpha^\top K\alpha$ to zero gives

$$
K\big[(K+n\lambda I)\alpha - y\big] = 0.
$$

So $\alpha = (K+n\lambda I)^{-1}y$ is a solution. Any other differs by an element of the null space of $K$, which represents the zero function.
```

A common slogan says that KRR and GP regression are "the same thing". The point estimates are. The assumptions are not. KRR theory typically fixes a truth $f^*\in\mathcal H$ with bounded norm and asks about worst-case error. A GP prior describes a random function, and average-case error under that prior. The quadratic penalty $\lambda\|f\|^2_{\mathcal H}$ looks like a log prior density $\propto e^{-\|f\|^2/2}$, but in infinite dimensions there is no Lebesgue measure for that to be a density against. The penalised estimator is a posterior mode only in a generalised, small-ball sense.

## Where the analogy breaks

Mercer's theorem (say for a continuous kernel on a compact set, with input distribution of full support) gives $k(x,x') = \sum_j \mu_j e_j(x)e_j(x')$, with $e_j$ orthonormal in $L^2(P_X)$. Then for $f = \sum_j a_j e_j$,

$$
\|f\|_{\mathcal H}^2 = \sum_j \frac{a_j^2}{\mu_j}.
$$

A draw from $GP(0,k)$ is $f = \sum_j\sqrt{\mu_j}\,\xi_j e_j$ with $\xi_j$ i.i.d. standard normal. Its squared RKHS norm is $\sum_j \xi_j^2$, which is infinite almost surely when there are infinitely many positive eigenvalues. **The GP prior puts probability zero on its own RKHS.** The posterior mean lives in $\mathcal H$; the sample paths do not.

Brownian motion, $k(s,t)=\min(s,t)$ on $[0,1]$, is the classic case. Its RKHS (the Cameron-Martin space) contains functions with $f(0)=0$ and $\int f'^2 < \infty$, which is the squared norm. Brownian paths are nowhere differentiable. For a Matérn kernel of smoothness $\nu$ in $d$ dimensions, the RKHS is norm-equivalent to the Sobolev space $H^{\nu+d/2}$ (on suitably regular domains), while sample paths lie in $H^s$ only for $s<\nu$: rougher by about $d/2$ derivatives. See Kanagawa and co-authors (2018) for a careful review.

## Rates: effective dimension

Define the **effective dimension**

$$
N(\lambda) = \sum_j \frac{\mu_j}{\mu_j+\lambda},
$$

the population analogue of the trace of a ridge hat matrix. It counts eigendirections with $\mu_j$ well above $\lambda$. Suppose the truth $f^*$ is in $\mathcal H$, the noise variance is $\sigma^2$, the kernel is bounded and $\mu_j\le c j^{-b}$ with $b>1$. Under suitable moment conditions on the noise and for $n$ large, with high probability

$$
\|\hat f - f^*\|^2_{L^2}
\lesssim \lambda\|f^*\|^2_{\mathcal H} + \frac{\sigma^2 N(\lambda)}{n}.
$$

The full random-design proof (Caponnetto and De Vito, 2007) uses operator concentration. The structure is visible in an idealised sequence model.

```derivation
title: Sketch in the sequence model
---
Pretend we observe each coefficient directly: $z_j = a_j + \sigma n^{-1/2}\epsilon_j$. Ridge shrinks to $\hat a_j = z_j\,\mu_j/(\mu_j+\lambda)$. The squared bias is

$$
\sum_j \frac{a_j^2}{\mu_j}\cdot
\frac{\mu_j\lambda^2}{(\mu_j+\lambda)^2}
\le \frac\lambda4\|f^*\|^2,
$$

since $\mu\lambda/(\mu+\lambda)^2\le 1/4$. The variance is

$$
\frac{\sigma^2}n\sum_j\Big(\frac{\mu_j}{\mu_j+\lambda}\Big)^2
\le \frac{\sigma^2N(\lambda)}{n}.
$$

For polynomial decay, bound each term of $N$ by $\min(1, \mu_j/\lambda)$ and split at $j\approx\lambda^{-1/b}$. Both parts are of order $\lambda^{-1/b}$.
```

So $N(\lambda)\lesssim\lambda^{-1/b}$. Balancing gives $\lambda\asymp n^{-b/(b+1)}$ and excess risk of order $n^{-b/(b+1)}$, which is minimax optimal over this class.

The assumption $f^*\in\mathcal H$ can be strengthened or weakened by a **source condition**, which asks that $\sum_j a_j^2/\mu_j^{\,s}$ be finite. Here $s=1$ is the RKHS, $s>1$ is smoother, and $s<1$ covers truths outside it. In the sequence sketch the squared bias becomes of order $\lambda^{\min(s,2)}$. The cap at $2$ is called **saturation**: ridge cannot exploit smoothness beyond it, whereas iterated ridge or gradient descent with early stopping can. For $s<1$ the random-design proofs need extra conditions, typically control of the sup norm of the eigenfunction expansion.

## The Bayesian reading

For Matérn, $b = (2\nu+d)/d$. A GP regression with fixed hyperparameters has $\lambda\asymp 1/n$, so its variance term is $N(1/n)/n\asymp n^{-2\nu/(2\nu+d)}$. That is slower than the KRR rate above for $f^*\in\mathcal H$. There is no conflict: the GP prior expects truths of smoothness about $\nu$, while $f^*\in\mathcal H$ is smoother, so the prior under-smooths. Van der Vaart and van Zanten (2011) show that posterior contraction is optimal when prior and truth smoothness match. Rescaling the prior with $n$, or learning its amplitude, repairs much of the mismatch within limits.

The effective dimension also shows what a kernel buys over a finite basis. There is no hard truncation: every eigendirection is retained, weighted by $\mu_j/(\mu_j+\lambda)$, and the number that matter grows smoothly as $\lambda$ falls. Choosing $\lambda$ by marginal likelihood or cross-validation is choosing that number.

## Limitations

Exact KRR costs $O(n^3)$. Rates depend on eigenvalues with respect to the unknown input law, and on $f^*$ being well aligned with the kernel. A kernel is fixed in advance, whereas neural networks learn their features.

```card
title: A Gaussian process never lands in its own RKHS
body: 'For an infinite-rank kernel, a draw from $GP(0,k)$ has infinite RKHS norm with probability one, although the posterior mean always has finite norm.'
```

```quiz
question: 'You double $n$ in a GP regression with fixed kernel and noise variance $s^2$. In KRR language, what happens to the implied $\lambda$?'
options:
  - 'It is unchanged'
  - 'It doubles'
  - 'It halves'
  - 'It falls by a factor of $\sqrt2$'
answer: 2
explain: '$s^2 = n\lambda$, so $\lambda = s^2/n$. The likelihood accumulates while the prior stays fixed.'
```

```quiz
question: 'In the representer theorem, what if $\Omega$ is only non-decreasing (for example, a constraint $\|f\|\le B$ written as an indicator penalty)?'
options:
  - 'There may be minimisers outside the span, but if any minimiser exists then one lies in the span'
  - 'No minimiser lies in the span'
  - 'The loss must then be convex for the span to contain a minimiser'
  - 'Every minimiser is still in the span'
answer: 0
explain: 'Projecting onto the span leaves the loss unchanged and does not increase the penalty, so the projection is also optimal. Strictness is needed only to force every minimiser into the span.'
```

```quiz
question: 'A kernel has finite rank $p$. What is $N(\lambda)$ as $\lambda\to0$?'
options:
  - 'It diverges like $\lambda^{-1}$'
  - 'It tends to $0$'
  - 'It tends to $\mathrm{tr}(K)$'
  - 'It tends to $p$'
answer: 3
explain: 'Each of the $p$ non-zero terms tends to $1$, recovering the parametric variance $\sigma^2p/n$. In this case GP draws do lie in the RKHS.'
```
