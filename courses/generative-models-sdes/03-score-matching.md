---
title: "Score matching and Tweedie's formula"
summary: "Scores can be estimated without normalising constants, and denoising turns the task into least squares regression."
minutes: 14
---

## Fitting a gradient

We want $s_\theta(x)\approx\nabla\log p(x)$, where only samples from $p$ are available. The natural criterion is the **Fisher divergence**

$$
J(\theta)=\tfrac12\,\mathbb E_p\,\big|s_\theta(X)-\nabla\log p(X)\big|^2 ,
$$

which looks useless because it contains the unknown score.

**Theorem (Hyvärinen, 2005).** Suppose $p$ is differentiable and positive on $\mathbb R^d$, $s_\theta$ is differentiable, $\mathbb E|\nabla\log p|^2$, $\mathbb E|s_\theta|^2$ and $\mathbb E|\nabla\cdot s_\theta|$ are finite, and $p\,s_\theta\to0$ at infinity fast enough for boundary terms to vanish. Then $J(\theta)=J_H(\theta)+C$ with $C$ free of $\theta$ and

$$
J_H=\mathbb E_p\Big[\tfrac12|s_\theta|^2+\nabla\cdot s_\theta\Big].
$$

**Proof.** Expand the square. The only awkward term is the cross term, and $p\nabla\log p=\nabla p$, so

$$
\begin{aligned}
-\int s_\theta\cdot\nabla p\,dx
=\int p\,\nabla\cdot s_\theta\,dx. \qquad\square
\end{aligned}
$$

For an exponential family with $\log p_\eta(x)=\eta^\top t(x)+b(x)-A(\eta)$, the score is linear in $\eta$, so $J_H$ is **quadratic** in $\eta$ and has a closed form minimiser that never touches $A(\eta)$. For a Gaussian it reproduces the sample mean and covariance. In general score matching is consistent under identifiability but less efficient than maximum likelihood.

```quiz
question: |-
  Data are $\mathrm{Exp}(\lambda)$ on $(0,\infty)$, with model score $s_\theta=-\theta$. What does minimising $J_H$ as written give?
options:
  - |-
    The correct estimate $\theta=\lambda$
  - |-
    $\theta=0$, because the boundary term at zero was dropped illegitimately
  - |-
    $\theta=1/\lambda$
  - |-
    No minimiser, since $J_H$ is unbounded below
answer: 1
explain: |-
  $\nabla\cdot s_\theta=0$, so $J_H=\theta^2/2$, minimised at zero. Integration by parts leaves $p(0)s_\theta(0)\ne0$, violating the theorem's boundary condition. Weighted variants that vanish at the boundary repair this.
```

In high dimensions $\nabla\cdot s_\theta$ is expensive (lesson 1), and there is a deeper problem: if data lie near a low dimensional surface, $\nabla\log p$ is enormous or undefined.

## Statistical efficiency

With samples $x_i$ the empirical objective is $n^{-1}\sum_i[\tfrac12|s_\theta(x_i)|^2+\nabla\cdot s_\theta(x_i)]$, an M-estimator. Under the usual conditions it is asymptotically normal with sandwich covariance $H^{-1}\mathrm{Var}(\nabla_\theta\ell)H^{-1}$, where $\ell$ is the per-observation term and $H$ its expected Hessian. It is generally less efficient than the MLE. Koehler, Heckett and Risteski (2023) connect the size of the loss to isoperimetry: when the distribution has a small Poincaré or log-Sobolev constant, score matching can be much worse than maximum likelihood, while for distributions with good constants it can be comparable. This is lesson 2 reappearing as a property of an estimator.

The trace can also be avoided by projecting onto random directions $v$, giving **sliced** score matching (Song and co-authors, 2019):

$$
\mathbb E\Big[v^\top\nabla s_\theta\,v+\tfrac12(v^\top s_\theta)^2\Big].
$$

Note what score matching does not require: a normalisable model, or even that $s_\theta$ be a gradient. A network with $d$ outputs is usually not curl free. One may force it by modelling a scalar energy and differentiating, at extra cost, but most large models do not.

## Denoising score matching

Both problems are cured by adding noise. Let

$$
Y=X+\sigma\varepsilon,\qquad\varepsilon\sim\mathsf N(0,I),
$$

and let $q_\sigma$ be the density of $Y$, the convolution of $p$ with a Gaussian. It is smooth and positive for any $p$ whatsoever. The conditional score of $Y$ given $X$ is $-(Y-X)/\sigma^2=-\varepsilon/\sigma$.

**Theorem (Vincent, 2011).** Up to a constant in $\theta$, the Fisher divergence to $q_\sigma$ equals

$$
\tfrac12\,\mathbb E\,\Big|s_\theta(Y)+\frac{\varepsilon}{\sigma}\Big|^2 .
$$

The reason is a fact about least squares. The minimiser over all functions of $\mathbb E|s(Y)-U|^2$ is $\mathbb E[U\mid Y]$, and here

$$
\begin{aligned}
\nabla\log q_\sigma(y)
&=\frac{\int\nabla_y q(y|x)\,p(x)\,dx}{q_\sigma(y)}\\
&=\mathbb E\big[\nabla_y\log q(Y|x)\,\big|\,Y=y\big],
\end{aligned}
$$

with the inner $x$ taken to be $X\sim p(x\mid y)$. This is Fisher's identity for latent variables. So: draw data, add noise, and regress the noise on the noisy point. No divergence, no constants.

The irreducible part of the regression is the conditional variance of $\varepsilon/\sigma$, of order $1/\sigma^2$, so the raw loss does not tend to zero even for a perfect model. Practical losses are reweighted by $\sigma^2$.

## Tweedie's formula

Rearranging the identity above,

$$
\mathbb E[X\mid Y=y]=y+\sigma^2\,\nabla\log q_\sigma(y).
$$

Learning the score and learning the optimal **denoiser** are the same problem. Differentiating once more gives the posterior covariance:

$$
\mathrm{Cov}(X|y)=\sigma^2I+\sigma^4\nabla^2\log q_\sigma(y).
$$

The formula is classical empirical Bayes. Robbins (1956) showed that for $Y\mid\lambda\sim\mathrm{Poisson}(\lambda)$,

$$
\mathbb E[\lambda\mid y]=(y+1)\,\frac{m(y+1)}{m(y)},
$$

with $m$ the marginal, so the posterior mean needs no knowledge of the prior. The Gaussian version is credited to M. C. K. Tweedie via Robbins; Efron (2011) revisited it as a remedy for selection bias. A diffusion model is, in this light, empirical Bayes f-modelling carried out with a neural network in very high dimensions.

```derivation
title: Hyvärinen's objective is Stein's unbiased risk estimate
---
Consider the denoiser $g(y)=y+\sigma^2s(y)$. Stein's lemma (1981) gives

$$
\begin{aligned}
\mathbb E|g(Y)-X|^2
&=d\sigma^2+\sigma^4\,\mathbb E|s(Y)|^2\\
&\quad+2\sigma^4\,\mathbb E\,\nabla\cdot s(Y).
\end{aligned}
$$

So the risk equals $d\sigma^2+2\sigma^4 J_H(s)$, with $J_H$ evaluated under $q_\sigma$. Minimising Stein's unbiased risk estimate over denoisers of this form, using noisy data only, is exactly implicit score matching.
```

```quiz
question: |-
  $X$ takes the values $\pm1$ with equal probability and $Y=X+\sigma\varepsilon$. What is $\mathbb E[X\mid Y=y]$?
options:
  - |-
    $y/(1+\sigma^2)$
  - |-
    $\mathrm{sign}(y)$
  - |-
    $\tanh(y/\sigma^2)$
  - |-
    $\tanh(y/\sigma)$
answer: 2
explain: |-
  The posterior odds are $e^{2y/\sigma^2}$, so the mean is $\tanh(y/\sigma^2)$. The linear shrinkage $y/(1+\sigma^2)$ would be right only for a Gaussian prior with the same variance. As $\sigma\to0$ the denoiser approaches the sign function.
```

## Proof of the covariance identity

Write $q(y)=\int\varphi_\sigma(y-x)\,p(x)\,dx$, with $\varphi_\sigma$ the Gaussian density. Differentiating once,

$$
\nabla q=q\,\frac{m(y)-y}{\sigma^2},\qquad m(y)=\mathbb E[X|y].
$$

Differentiating $m$ under the integral, the posterior is an exponential family in $y/\sigma^2$, so its mean has derivative

$$
\nabla m(y)=\frac{\mathrm{Cov}(X|y)}{\sigma^2}.
$$

Since $m=y+\sigma^2\nabla\log q$, we also have $\nabla m=I+\sigma^2\nabla^2\log q$, and equating the two gives the result. Two corollaries follow. The denoiser is the gradient of the convex function $\tfrac12|y|^2+\sigma^2\log q(y)$, because its Jacobian is a covariance. And $\nabla^2\log q\succeq-I/\sigma^2$ always, with no assumption on $p$. An upper bound needs a bound on the posterior spread, which fails between well separated modes: there the denoiser changes abruptly and the score has a large Lipschitz constant.

## What the score does not see

The Fisher divergence weights errors by $p$, and scores are local. Take $p=wp_1+(1-w)p_2$ with well separated components. Near component 1 the score is $\nabla\log p_1$, whatever $w$ is. A model with badly wrong weights can therefore have tiny Fisher divergence while its KL is large. In the language of lesson 2, the bound $\mathrm{KL}\le I/(2\alpha)$ is useless when $\alpha$ is tiny.

Adding large noise merges the components, and then the score in the region between them does carry information about $w$. This motivates learning $\nabla\log q_\sigma$ at **many** noise levels, with a single network taking $\sigma$ as an input, and annealing from large to small (Song and Ermon, 2019). The next lesson turns that heuristic into a stochastic process.

```quiz
question: |-
  Why does denoising score matching at one small $\sigma$ not solve the mixture weight problem?
options:
  - |-
    The score of $q_\sigma$ between separated modes is still nearly unobserved, and elsewhere barely depends on $w$
  - |-
    The regression target is biased for the score of $q_\sigma$
  - |-
    Tweedie's formula requires unimodal priors
  - |-
    Gaussian noise changes the mixture weights
answer: 0
explain: |-
  The target is unbiased for any $p$, and convolution preserves the weights. The difficulty is information: with little noise there are almost no samples where the weights affect the score.
```

## Where the error can be measured

The population statements above concern an expectation under $q_\sigma$. They give no control where $q_\sigma$ puts negligible mass, and in high dimensions $q_\sigma$ is very concentrated. For a single data point, $|Y-x|$ is close to $\sigma\sqrt d$ with fluctuations of order $\sigma$, so the training inputs lie near a thin spherical shell. A network's values far from all such shells are determined by its architecture, not by the loss. This matters if a sampler wanders there.

It also helps to separate three quantities that are often blurred. The **training loss** is the denoising objective on the data, including the irreducible variance. The **excess risk** is the training loss at the population level minus its minimum, and equals the Fisher divergence to $q_\sigma$. The **sampling error** is the distance between the generated and target distributions. Only the excess risk is what a theorem such as those in lesson 5 consumes, and it is not directly observable: subtracting an unknown irreducible term from a noisy empirical loss is the difficulty. On a finite sample one can also drive the empirical loss below its population minimum by overfitting, which lesson 7 examines.

From a Bayesian viewpoint, denoising score matching is amortised inference. Rather than computing a posterior mean separately for each observed $y$, one fits a single function of $y$ by simulating pairs $(x,y)$ from prior and likelihood and regressing. The only unusual feature is that the prior is available solely through samples, which is all the simulation needs.

```card
title: Denoising is score estimation
body: |-
  $\mathbb E[X\mid Y=y]=y+\sigma^2\nabla\log q_\sigma(y)$. A formula from 1950s empirical Bayes is the engine inside modern image generators.
```
