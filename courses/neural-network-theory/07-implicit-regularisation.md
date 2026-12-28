---
title: Implicit regularisation
summary: With many solutions fitting the data, the optimiser chooses one, and in linear models we can say which.
minutes: 14
---
## The selection problem

With more parameters than observations, the loss has a whole manifold of minimisers. They agree on the training data and differ elsewhere. No penalty term says which to prefer, yet the algorithm returns a particular one. This preference is called **implicit regularisation**. It acts like a prior that nobody wrote down, and in simple models it can be computed exactly.

## Least squares: minimum norm

Let $X\in\mathbb R^{n\times p}$ have full row rank with $p>n$, and run gradient descent on $\tfrac12\lVert y-X\theta\rVert^2$ from $\theta_0=0$:

$$
\theta_{k+1}=\theta_k+\eta X^\top(y-X\theta_k).
$$

**Proposition.** If $0<\eta<2/\lambda_{\max}(X^\top X)$, then $\theta_k$ converges to the interpolator of smallest Euclidean norm, $X^\top(XX^\top)^{-1}y$.

Proof. Every increment lies in the row space of $X$, so all iterates do. The residual $r_k=y-X\theta_k$ satisfies $r_{k+1}=(I-\eta XX^\top)r_k\to0$. There is exactly one solution of $X\theta=y$ in the row space, and any other solution adds an orthogonal null-space component, which only increases the norm.

Started from $\theta_0\neq0$, the limit is instead the interpolator closest to $\theta_0$. The initialisation plays the role of a prior mean. Change the algorithm (for instance precondition by a general matrix, as adaptive optimisers do) and the iterates can leave the row space, so the selected solution changes.

## Early stopping and ridge

Stop before convergence. Under gradient flow $\dot\theta=X^\top(y-X\theta)$ from zero, use the singular value decomposition $X=\sum_i s_iu_iv_i^\top$.

```derivation
title: Both estimators as spectral filters
---
Projecting on $v_i$, the coefficient $a_i=v_i^\top\theta$ obeys

$$
\dot a_i=s_i\,(u_i^\top y)-s_i^2a_i,\qquad a_i(0)=0,
$$

so

$$
a_i(t)=\big(1-e^{-s_i^2t}\big)\frac{u_i^\top y}{s_i}.
$$

Ridge regression with penalty $\tfrac\lambda2\lVert\theta\rVert^2$ solves $(X^\top X+\lambda I)\theta=X^\top y$, giving

$$
a_i^{\rm ridge}=\frac{s_i^2}{s_i^2+\lambda}\,\frac{u_i^\top y}{s_i}.
$$
```

Both shrink small singular directions most. The filters are $1-e^{-s^2t}$ and $s^2/(s^2+\lambda)$, which correspond roughly when $\lambda=1/t$. They agree to first order for small $s^2t$ and both tend to one for large, but they are not identical. Ali, Kolter and Tibshirani (2019) showed that in the well-specified linear model, averaged over an isotropic prior on the true coefficient, the risk of gradient flow at time $t$ is at most about $1.69$ times that of ridge with $\lambda=1/t$.

Since ridge is the posterior mean under $\theta\sim N(0,\sigma^2\lambda^{-1}I)$ with noise variance $\sigma^2$, running longer is like widening the prior, and the minimum-norm solution is the flat limit $\lambda\downarrow0$. The analogy stops at the point estimate: a single trajectory carries no posterior uncertainty.

## Logistic regression on separable data

Now let labels be $y_i\in\{-1,1\}$ and suppose some $w$ has $y_iw^\top x_i>0$ for all $i$: the data are **linearly separable**. The logistic maximum likelihood estimate does not exist; the likelihood increases as $\lVert\theta\rVert\to\infty$ along separating directions. So what does GD do?

**Theorem** (Soudry, Hoffer, Nacson, Gunasekar and Srebro, 2018). For separable data, logistic loss and a small enough step size, from any starting point

$$
\theta_k=\hat w\log k+\rho_k,
$$

where $\hat w$ is the **hard-margin support vector machine** solution,

$$
\hat w=\arg\min_w\lVert w\rVert^2\ \ \text{s.t.}\ y_iw^\top x_i\ge1,
$$

and $\rho_k$ grows at most like $\log\log k$ (and is bounded for almost all datasets).

Hence $\theta_k/\lVert\theta_k\rVert\to\hat w/\lVert\hat w\rVert$. This is the direction maximising the **margin**, the smallest signed distance from a data point to the separating hyperplane.

```derivation
title: Heuristic reason, with exponential loss
---
For large margins logistic loss behaves like $e^{-z}$. Gradient flow is then

$$
\dot\theta=\sum_iy_ix_i\,e^{-y_ix_i^\top\theta}.
$$

Try $\theta\approx w\log t+c$. The term for point $i$ is of order $t^{-y_iw^\top x_i}$, while the left side is $w/t$. The sum is dominated by the points with the smallest $y_iw^\top x_i$, so that smallest value must equal 1. Then $w$ is a non-negative combination of $y_ix_i$ over exactly those points.

These are the Karush-Kuhn-Tucker conditions of the margin problem. The points attaining the minimum are the **support vectors**.
```

The convergence is very slow: the directional error decays like $1/\log k$ (up to $\log\log$ factors), even though the training loss falls like $1/k$. Classification error stops changing long before the parameter settles. The fitted probabilities, however, are pushed towards 0 and 1 without limit, so calibration deteriorates the longer you train.

A Bayesian parallel: with prior $N(0,\tau^2I)$, the direction of the posterior **mode** also tends to the max-margin direction as $\tau\to\infty$ (compare Rosset, Zhu and Hastie, 2004). The posterior itself does not concentrate on that one direction. It spreads over the separating cone and beyond.

## Why this matters statistically

These results change what counts as part of the model. The estimator is defined by the loss **and** the algorithm, its initialisation, parametrisation and stopping time. Two analysts with the same likelihood can report different predictors, both with zero training loss. Stopping time is a smoothing parameter and can be chosen by held-out data like any other. Conversely, a solver swapped for numerical convenience may silently change the estimator.

Matrix problems show how hard the general characterisation is. For recovering a low-rank matrix parametrised as a product $UV^\top$, Gunasekar and others (2017) conjectured that small initialisation and small steps lead to the minimum nuclear norm solution, proving it in a special commuting case. Arora, Cohen, Hu and Luo (2019) then gave evidence that for deeper factorisations the bias is towards low rank in a way that no single norm seems to capture. The implicit penalty need not be a penalty at all: it may only be describable through the dynamics.

## What the margin buys

Why should a large margin be good? Classical theory gives bounds for linear classifiers that depend on the margin and the radius of the data rather than on the dimension. Roughly, if $\lVert x\rVert\le\rho$ and the data are separated with margin $\gamma_m$ by a unit vector, the complexity term in the misclassification bound scales as

$$
\sqrt{\frac{\rho^2}{\gamma_m^2\,n}} .
$$

This can be small even when $p$ is far larger than $n$. It can also be vacuous: in some high-dimensional regimes every dataset, including one with random labels, is separable, and then separability and its margin say little. The theorem on gradient descent tells you **which** separator you get. Whether that separator predicts well is a separate statistical question about the data-generating distribution.

Note also that the max-margin solution is not invariant to rescaling the columns of $X$, just as ridge and lasso are not. Preprocessing is part of the implicit prior.

## Beyond linear models

For **homogeneous** networks, where scaling all parameters by $c>0$ scales the output by $c^\alpha$ (ReLU MLPs without biases, for instance), Lyu and Li (2020) showed that once the training data are correctly classified, gradient descent with exponential-type losses has directional limit points satisfying the KKT conditions of a margin problem in **parameter** space, under smoothness and step-size conditions. KKT is not global optimality.

Parametrisation changes the bias even when the function class does not. Write a linear model as $\theta=u\odot u-v\odot v$ and train $u,v$. For underdetermined least squares, Woodworth and others (2020) showed that with small initialisation the limit is close to a minimum $\ell^1$ norm interpolator, and with large initialisation to the minimum $\ell^2$ one. Depth and initial scale are thus implicit hyperparameters: the same linear predictor class, a lasso-like or a ridge-like preference.

For general deep networks no such characterisation is known. Claims that "SGD finds simple functions" or "prefers flat minima, which generalise" are heuristics. Flatness measured by the Hessian is not even invariant to reparametrisations that leave the function unchanged (Dinh and others, 2017).

```quiz
question: |-
  Two observations in the plane, both labelled $+1$, at $x_1=(1,0)$ and $x_2=(2,5)$, with no intercept. What direction does logistic-regression GD converge to?
options:
  - $(1,0)$
  - The direction of $x_1+x_2$
  - $(0,1)$
  - The direction of $x_2$
answer: 0
explain: |-
  Minimise $\lVert w\rVert^2$ with $w_1\ge1$ and $2w_1+5w_2\ge1$. The solution $w=(1,0)$ satisfies the second constraint with slack, so only $x_1$ is a support vector.
```

```quiz
question: |-
  Gradient descent for underdetermined least squares starts at $\theta_0\neq0$. Which solution does it reach (suitable step size)?
options:
  - The minimum-norm interpolator
  - The interpolator closest to $\theta_0$
  - The ridge estimator with $\lambda=1/\eta$
  - Whichever interpolator has the fewest non-zeros
answer: 1
explain: |-
  Updates stay in the row space, so the null-space component of $\theta_0$ is never altered.
```

```quiz
question: |-
  Why is $\lambda=1/t$ only an approximate dictionary between ridge and gradient flow?
options:
  - Gradient flow does not shrink small singular directions
  - Ridge is not a linear function of $y$
  - Their spectral filters are different functions of $s^2$
  - Gradient flow leaves the row space of $X$
answer: 2
explain: |-
  One is $1-e^{-s^2t}$, the other $s^2t/(1+s^2t)$. Both are linear in $y$ and both act within the row space.
```

```card
title: Logistic regression finds an SVM
body: |-
  On separable data the maximum likelihood estimate does not exist, yet gradient descent still has a destination: its direction converges, at rate $1/\log k$, to the hard-margin support vector machine.
```
