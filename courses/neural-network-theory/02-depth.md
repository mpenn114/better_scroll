---
title: What depth buys
summary: Telgarsky's sawtooth shows that some deep networks need exponentially wide shallow imitators.
minutes: 13
---
## The question

One hidden layer is already universal. Why compose? The answer from approximation theory is about **cost**: certain functions have small deep representations and only enormous shallow ones. The cleanest example can be proved in a page.

Throughout, $\sigma(t)=\max(t,0)$. A ReLU network computes a continuous, piecewise linear function, so a natural measure of its complexity in one dimension is the number of linear pieces.

## The hat and its iterates

Define on $[0,1]$ the **hat function**

$$
g(x)=2\sigma(x)-4\sigma(x-\tfrac12).
$$

It rises from 0 to 1 on $[0,\tfrac12]$ and falls back to 0 on $[\tfrac12,1]$. It needs two neurons. Since $g$ maps $[0,1]$ onto itself, we can compose it: $g_k=g\circ\dots\circ g$, $k$ times.

Each application folds the interval in half. Thus $g_1$ has one tooth, $g_2$ two, and $g_k$ is a sawtooth with $2^{k-1}$ teeth and $2^k$ linear pieces. As a network, $g_k$ has $k$ hidden layers of width 2, so $O(k)$ parameters. Pieces grow exponentially in depth.

## How many pieces can a network have?

**Lemma.** A ReLU network with scalar input and hidden widths $m_1,\dots,m_L$ has at most $\prod_{\ell}(m_\ell+1)$ linear pieces.

Proof. Suppose the outputs of layer $\ell-1$ are all affine on an interval. Each neuron in layer $\ell$ takes an affine function of them, which changes sign at most once. So the $m_\ell$ neurons introduce at most $m_\ell$ breakpoints, splitting the interval into at most $m_\ell+1$ parts. Induct on $\ell$.

So with one hidden layer, pieces grow **linearly** in width. With $L$ layers of width $m$ they grow at most like $(m+1)^L$: polynomial in width, exponential in depth.

## Separation, not merely non-equality

Counting pieces shows a narrow shallow network cannot equal $g_k$. A stronger claim is that it cannot even approximate it on average.

**Proposition** (after Telgarsky, 2015 and 2016). If $h:[0,1]\to\mathbb R$ is continuous and piecewise linear with $P$ pieces, then

$$
\int_0^1|g_k-h|\,dx\ge\frac18-\frac{P+1}{2^{k+2}}.
$$

```derivation
title: Proof by counting crossings of one half
---
The sawtooth $g_k$ equals $\tfrac12$ at the $2^k$ points $(2i+1)/2^{k+1}$. Between consecutive such points lies a triangle above or below the line $y=\tfrac12$, alternately. There are $N=2^k-1$ full triangles, each with base $2^{-k}$, height $\tfrac12$ and area $2^{-k-2}$.

Each linear piece of $h$ crosses $\tfrac12$ at most once, so $h$ changes side at most $P$ times. Call a triangle spoiled if $h$ changes side over its base. At most $P$ are spoiled, so the unspoiled ones form at most $P+1$ consecutive runs with total length at least $N-P$.

Within a run, $h$ stays on one side while the triangles alternate. So a run of length $r$ contains at least $\lfloor r/2\rfloor\ge (r-1)/2$ triangles on the opposite side from $h$. On each of those, $|g_k-h|$ is at least the triangle's height at every point, so the error is at least its area.

The number of such triangles is at least

$$
\frac{(N-P)-(P+1)}{2}=2^{k-1}-P-1.
$$

Multiplying by $2^{-k-2}$ gives the bound.
```

Consequently, if $P+1\le 2^{k-2}$ the $L^1$ error is at least $1/16$. A one-hidden-layer competitor has $P\le m+1$, so it needs width exponential in $k$. A depth $L$ competitor of width $m$ needs $(m+1)^L\ge 2^{k-2}$. Telgarsky's headline form: there are networks with order $k^3$ layers that networks with order $k$ layers cannot approximate unless they have exponentially many (in $k$) neurons.

## Depth that does something useful

The sawtooth looks contrived, but it is a computational primitive. Yarotsky (2017) observed that

$$
x^2=x-\sum_{s=1}^{\infty}\frac{g_s(x)}{4^s}.
$$

Truncating after $K$ terms gives exactly the piecewise linear interpolant of $x^2$ on a grid of spacing $2^{-K}$, with maximal error $2^{-2K-2}$. A network of depth and size $O(K)$ therefore achieves error exponentially small in $K$. From squares come products, via $xy=\tfrac14[(x+y)^2-(x-y)^2]$, then monomials, then local Taylor polynomials, and hence efficient approximation of smooth functions.

```derivation
title: Why the truncation is the interpolant
---
Let $f_K$ be the linear interpolant of $x^2$ at the points $j2^{-K}$. Going from $f_{K-1}$ to $f_K$, nothing changes at old grid points. At a new midpoint, with old half-spacing $h=2^{-K}$, the old interpolant is the average

$$
\frac{(x-h)^2+(x+h)^2}{2}=x^2+h^2 .
$$

So $f_{K-1}-f_K$ is zero at old points and $4^{-K}$ at new ones, and linear between: it is $4^{-K}g_K$. With $f_0(x)=x$ this gives the series. The interpolation error of $x^2$ on spacing $h$ is at most $h^2/4=2^{-2K-2}$.
```

## Rates for smooth functions

Combining these pieces, Yarotsky showed that functions in the unit ball of $W^{s,\infty}([0,1]^d)$ can be approximated to uniform error $\epsilon$ by ReLU networks of depth $O(\log(1/\epsilon))$ with $O(\epsilon^{-d/s}\log(1/\epsilon))$ weights. Up to the logarithm this matches the classical benchmark of lesson 1. So for plain smoothness classes depth does not beat the curse of dimensionality; depth lets a piecewise linear model exploit high-order smoothness. A linear spline cannot do that: its rate stops improving beyond two derivatives.

One can go beyond $\epsilon^{-d/s}$ with very deep, narrow networks (Yarotsky, 2018). This does not contradict DeVore, Howard and Micchelli, because the weights then depend **discontinuously** on the target: information is packed into the digits of a few numbers. Such a scheme is useless statistically, since tiny perturbations of the weights destroy it. It is a reminder to count precision as well as parameters.

## Beyond one dimension

In $\mathbb R^d$, Eldan and Shamir (2016) constructed a radial function and input distribution for which a network with two hidden-to-output stages (one hidden layer) needs width exponential in $d$ to reach a fixed accuracy, while two hidden layers need only polynomial size. The mechanism differs from the sawtooth: a radial function is naturally "compute $\lVert x\rVert^2$, then apply a univariate function", and a single layer of ridge functions is bad at doing both.

That observation generalises into a statistical statement. Suppose the regression function is a composition of maps, where the components at level $i$ have smoothness $\beta_i$ and each depends on only $t_i$ variables. Schmidt-Hieber (2020) showed that sparse deep ReLU least-squares estimators attain, up to logarithmic factors, the rate

$$
\max_i\; n^{-2\beta_i^*/(2\beta_i^*+t_i)},
$$

where $\beta_i^*=\beta_i\prod_{l>i}\min(\beta_l,1)$ accounts for how later non-smooth maps degrade earlier accuracy. The ambient dimension $d$ is absent from the exponent. It is the usual nonparametric rate $n^{-2\beta/(2\beta+d)}$ with $d$ replaced by an intrinsic one, and the network adapts without being told which variables matter.

## What this does and does not show

- These are statements about **representation**. They do not say gradient descent will find the deep solution. The sawtooth is in fact very fragile: its slope is $\pm2^k$, and small random perturbations of the weights destroy it.
- Schmidt-Hieber's estimator is an exact minimiser over a sparsity-constrained class, which nobody computes in practice.
- Separation results exhibit particular hard functions. They do not show that functions met in applications are of this kind. That is an empirical matter.
- Depth also changes the **training dynamics**, for better and worse (lessons 4 and 7).

A reasonable Bayesian reading: depth changes the prior over functions implied by a prior over weights, placing more mass on compositional structure. That is suggestive, but it is a heuristic, not a theorem.

```quiz
question: |-
  A ReLU network has scalar input and three hidden layers of width 3. What is the lemma's upper bound on the number of linear pieces?
options:
  - '10'
  - '27'
  - '64'
  - '512'
answer: 2
explain: |-
  $(3+1)^3=64$. A single layer with the same 9 neurons gives at most 10 pieces.
```

```quiz
question: |-
  The separation proof uses the fact that the triangles alternate. Which competitor would defeat a version of the argument that only showed $h\neq g_k$ at many points?
options:
  - A function that stays within a tiny uniform distance of $g_k$ without equalling it
  - The constant function $\tfrac12$
  - A network with more layers than $g_k$
  - A polynomial of degree one
answer: 0
explain: |-
  Inequality at points says nothing about the size of the error. The area argument gives a quantitative $L^1$ gap. The constant $\tfrac12$ has error exactly $1/8$, consistent with the bound.
```

```quiz
question: |-
  Which conclusion follows from Telgarsky's theorem?
options:
  - Deep networks generalise better than shallow ones
  - Every smooth function needs exponentially fewer parameters with depth
  - Gradient descent learns sawtooth functions efficiently
  - Some functions are far cheaper to represent deeply than shallowly
answer: 3
explain: |-
  It is an existence statement about representation. It says nothing about estimation, optimisation or typical target functions.
```

```card
title: Folding paper
body: |-
  Composing a two-neuron hat function $k$ times produces $2^{k-1}$ teeth. A one-hidden-layer ReLU network needs width exponential in $k$ to get within $1/16$ of it in $L^1$.
```
