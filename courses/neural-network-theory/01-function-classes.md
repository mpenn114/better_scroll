---
title: Networks as function classes
summary: From GLMs to learned features, universal approximation, and Barron's dimension-free rate.
minutes: 14
---
## From a GLM to a network

A generalised linear model predicts through $g^{-1}(\beta^\top x)$: one linear functional of the input, then a fixed scalar nonlinearity. To get more flexibility you replace $x$ by a feature vector $\phi(x)$ (splines, interactions, a basis expansion) and remain linear in the unknowns. The features are chosen before seeing the responses.

A neural network makes the features themselves parametric. With one **hidden layer** of **width** $m$,

$$
f_m(x)=\sum_{j=1}^{m}a_j\,\sigma(w_j^\top x+b_j).
$$

Each term is a **neuron** or unit. The vectors $w_j$ are **weights**, the scalars $b_j$ are **biases**, $a_j$ are output weights, and $\sigma:\mathbb R\to\mathbb R$ is the **activation function**. Common choices are the ReLU, $\sigma(t)=\max(t,0)$, and sigmoids, meaning functions rising from 0 to 1. **Training** means fitting all of $(a,w,b)$, usually by minimising a loss such as a negative log-likelihood.

A **deep** network composes such maps: with $h_0=x$,

$$
h_\ell=\sigma(W_\ell h_{\ell-1}+b_\ell),
$$

applied for $\ell=1,\dots,L$ with $\sigma$ acting componentwise, followed by a final linear map. This is the **multilayer perceptron** (MLP). $L$ is the **depth**.

In statistical language, a one-hidden-layer network is a GLM-like basis expansion with a learned basis. Once the $w_j,b_j$ are free, the model is nonlinear in its parameters and badly non-identifiable: permuting the neurons leaves $f_m$ unchanged, and for ReLU so does $(a,w,b)\mapsto(a/c,cw,cb)$ with $c>0$. Fisher information is singular on large sets. The object worth studying is therefore usually the function, not the parameter vector.

## What a ReLU layer looks like

In one dimension a one-hidden-layer ReLU network is a continuous linear spline: each neuron contributes at most one knot, at $-b_j/w_j$. Unlike a regression spline, the knot positions are fitted. It is a free-knot spline.

**Weight decay**, the penalty $\tfrac\lambda2\sum\theta^2$ added to the loss, is formally a Gaussian prior on the weights. Its effect in function space is more interesting than that suggests. Savarese, Evron, Soudry and Srebro (2019) showed that, with unlimited width and unpenalised biases, the smallest value of $\tfrac12\sum_j(a_j^2+w_j^2)$ needed to represent $f:\mathbb R\to\mathbb R$ is

$$
\begin{aligned}
\max\Big(&\int|f''(x)|\,dx,\\
&|f'(-\infty)+f'(\infty)|\Big).
\end{aligned}
$$

So the penalised fit behaves like total-variation penalised regression on $f'$, as in locally adaptive regression splines, not like a cubic smoothing spline with its $\int (f'')^2$. An $\ell^2$ penalty on parameters becomes an $L^1$ penalty on curvature, because each knot can trade $a_j$ against $w_j$, and the optimum makes the sum of squares equal to twice $|a_jw_j|$.

The Gaussian-prior reading fails here. The **mode** in weight space inherits this sparsity-like behaviour. Draws from the prior, and posterior averages, do not: in the wide limit they look like a Gaussian process (lesson 6).

## Universal approximation

**Theorem** (Leshno, Lin, Pinkus and Schocken, 1993; earlier forms by Cybenko and by Hornik, Stinchcombe and White, 1989). Let $\sigma$ be locally bounded, with the closure of its set of discontinuities of measure zero. The span of $\{x\mapsto\sigma(w^\top x+b)\}$ is dense in $C(\mathbb R^d)$, uniformly on compact sets, if and only if $\sigma$ is not almost everywhere equal to a polynomial.

Necessity is immediate: if $\sigma$ is a polynomial of degree $k$, every network is a polynomial of degree at most $k$, however wide. Sufficiency has a short proof when $\sigma$ is smooth.

```derivation
title: Sketch for smooth non-polynomial activation, one dimension
---
Since $\sigma$ is smooth and not a polynomial, for each $k$ there is a point $b_k$ with $\sigma^{(k)}(b_k)\neq0$.

Differentiating in the weight,

$$
\begin{aligned}
&\frac{\partial^k}{\partial w^k}\sigma(wx+b_k)\Big|_{w=0}\\
&\qquad=x^k\,\sigma^{(k)}(b_k).
\end{aligned}
$$

The left side is a limit, uniform on compact sets in $x$, of $k$th order finite differences in $w$. Each finite difference is a network with $k+1$ neurons. So every monomial $x^k$ lies in the closure of the span. Weierstrass' theorem finishes the proof.

In $d$ dimensions use mixed partial derivatives in the components of $w$ to obtain every multivariate monomial. Non-smooth $\sigma$ is handled by mollifying.
```

Notice what the proof does: it uses tiny weights and huge, cancelling coefficients to imitate polynomials. It shows density and nothing else. It gives no useful rate, no bound on coefficient size and no procedure for finding the parameters. Polynomials and Fourier series are also universal, so universality cannot explain why anyone would prefer networks.

## The curse of dimensionality

Suppose all you know is that $f$ has $s$ bounded derivatives on $[0,1]^d$. DeVore, Howard and Micchelli (1989) showed that any approximation scheme with $N$ real parameters, chosen **continuously** as a function of $f$, has worst-case uniform error over the unit ball of this class at least of order $N^{-s/d}$. To halve the error you need $2^{d/s}$ times as many parameters. No architecture escapes this under those conditions. Dimension-free rates require assuming more about $f$.

## Barron's theorem

Write $f(x)=\int e^{i\omega^\top x}\tilde f(\omega)\,d\omega$ and define

$$
C_f=\int\lVert\omega\rVert\,|\tilde f(\omega)|\,d\omega .
$$

**Theorem** (Barron, 1993). Let $\sigma$ be a bounded measurable sigmoid, $\mu$ any probability measure on the ball $\lVert x\rVert\le r$, and $C_f<\infty$. For every $m$ there is a network $f_m$ with $m$ sigmoidal neurons, plus the constant $f(0)$, such that

$$
\lVert f-f_m\rVert^2_{L^2(\mu)}\le\frac{(2rC_f)^2}{m}.
$$

The exponent does not involve $d$. The proof is a Monte Carlo argument that you already know in another guise.

```derivation
title: Proof sketch of Barron's bound
---
Write $\tilde f(\omega)=|\tilde f(\omega)|e^{i\theta(\omega)}$. Since $f$ is real,

$$
\begin{aligned}
f(x)-f(0)=\int\big[&\cos(\omega^\top x+\theta)\\
&-\cos\theta\big]\,|\tilde f(\omega)|\,d\omega .
\end{aligned}
$$

Multiply and divide by $\lVert\omega\rVert/C_f$, which turns $\lVert\omega\rVert|\tilde f|/C_f$ into a probability density $\Lambda$ over frequencies. The integrand under $\Lambda$ is

$$
\frac{C_f}{\lVert\omega\rVert}\big[\cos(\omega^\top x+\theta)-\cos\theta\big].
$$

It is a function $h(z)$ of the single variable $z=\omega^\top x/\lVert\omega\rVert\in[-r,r]$, with $h(0)=0$ and $|h'|\le C_f$. By the fundamental theorem of calculus,

$$
\begin{aligned}
h(z)&=\int_0^r h'(t)\,1\{z>t\}\,dt\\
&\quad-\int_{-r}^0 h'(t)\,1\{z<t\}\,dt .
\end{aligned}
$$

So $h$ is a mixture of step functions of total mass at most $2rC_f$. Hence $f-f(0)$ is an average $\mathbb E[g]$ of random step neurons with $\lVert g\rVert_{L^2(\mu)}\le 2rC_f=B$.

**Maurey's lemma.** Draw $g_1,\dots,g_m$ independently from this mixture. The usual variance identity in Hilbert space gives

$$
\begin{aligned}
\mathbb E\Big\lVert\tfrac1m\sum_j g_j-\mathbb Eg\Big\rVert^2
&=\frac{\mathbb E\lVert g\rVert^2-\lVert\mathbb Eg\rVert^2}{m}\\
&\le\frac{B^2}{m}.
\end{aligned}
$$

Some realisation does at least as well as the expectation. Finally, steps are $L^2(\mu)$ limits of sigmoids with steep slopes (choosing thresholds $t$ that carry no $\mu$ mass).
```

## Reading the theorem honestly

The dimension has not vanished; it has moved into $C_f$. Take $f(x)=e^{-\lVert x\rVert^2/2}$. Then $\tilde f$ is the standard Gaussian density, so $C_f=\mathbb E\lVert Z\rVert\approx\sqrt d$, which is mild. But for a generic function with $s$ derivatives, finiteness of $C_f$ needs $s$ of order $d/2$ or more: the smoothness assumption strengthens with dimension. Barron's class is not "all reasonable functions". It is a specific ball defined by an $L^1$ Fourier norm, much as the lasso's good behaviour relies on an $\ell^1$ assumption.

The adaptivity still matters. Barron also showed that **any fixed** basis of $m$ functions has worst-case error over this class of order at least $m^{-1/d}$ in norm (with constants depending on $d$ and $C$). Choosing the features after seeing $f$ beats every linear method. This is the first real theoretical case for learned features.

For estimation from $n$ noisy observations, Barron (1994) obtained, for a suitably penalised or constrained least-squares network, a risk bound of order

$$
\frac{C_f^2}{m}+\frac{md}{n}\log n .
$$

This is a familiar bias-variance trade-off: approximation error against (parameters)/(sample size). Balancing gives a rate near $C_f\sqrt{(d\log n)/n}$.

## Limitations

The theorem asserts that good weights exist. It does not say gradient descent finds them. The sampling argument draws frequencies from a density that depends on the unknown $f$, so it is not an algorithm. Everything about training must be argued separately, which occupies lessons 5 to 7.

```quiz
question: |-
  A network uses activation $\sigma(t)=t^3$ with one hidden layer of arbitrary width, on inputs in $\mathbb R$. What can it represent?
options:
  - Any continuous function on a compact set, given enough width
  - Only polynomials of degree at most 3
  - Only functions of the form $a(wx+b)^3$
  - Any odd continuous function
answer: 1
explain: |-
  Every neuron is a cubic in $x$, so every finite sum is too. Width adds nothing beyond dimension 4. This is why non-polynomiality is necessary.
```

```quiz
question: |-
  In Maurey's argument, where does the rate $1/m$ (in squared error) come from?
options:
  - Smoothness of the activation function
  - The input dimension being fixed
  - The variance of an average of $m$ independent draws
  - A Taylor expansion of $f$ about the origin
answer: 2
explain: |-
  It is the Monte Carlo variance rate, valid in any Hilbert space. Dimension enters only through the bound $B=2rC_f$ on each draw.
```

```quiz
question: |-
  Barron gives squared error $O(1/m)$, while for $C^s$ functions one cannot beat $N^{-s/d}$ in uniform error. Why is there no contradiction?
options:
  - Barron's class is much smaller than a fixed-smoothness ball in high dimension
  - Neural networks are not parametric approximation schemes
  - The lower bound only applies to polynomial methods
  - Barron's bound holds only for Gaussian inputs
answer: 0
explain: |-
  Finite $C_f$ is a restriction that in effect demands more smoothness as $d$ grows. The norms also differ, but the essential point is the smaller class.
```

```card
title: Dimension-free, with a catch
body: |-
  One-hidden-layer networks approximate Barron functions with squared error $O(C_f^2/m)$ in any dimension. The proof is just the Monte Carlo variance formula; the catch is hiding inside $C_f$.
```
