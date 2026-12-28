---
title: 'Infinite width: Gaussian processes and tangent kernels'
summary: Wide networks become Gaussian processes at initialisation and kernel machines in training, unless rescaled to learn features.
minutes: 15
---
## A prior on functions

Take one hidden layer in the scaling

$$
f(x)=\frac1{\sqrt m}\sum_{j=1}^ma_j\,\sigma(w_j^\top x),
$$

with $a_j\sim N(0,1)$ and $w_j$ independent from a fixed Gaussian, all independent, and $\mathbb E\,\sigma(w^\top x)^2<\infty$. The terms are i.i.d. with mean zero, so by the multivariate central limit theorem, as $m\to\infty$, any finite set of values of $f$ is jointly Gaussian with covariance

$$
K(x,x')=\mathbb E\big[\sigma(w^\top x)\,\sigma(w^\top x')\big].
$$

This is Neal's (1996) observation. For deep networks the same holds with a layer-by-layer recursion for $K$, exactly the variance and correlation maps of lesson 4 (Lee and others, 2018; Matthews and others, 2018). The limit is the **neural network Gaussian process** (NNGP). Exact Bayesian inference for the infinite network with Gaussian noise is then GP regression with kernel $K$.

Note the cost of the limit. Any single neuron contributes $O(m^{-1/2})$, and the GP prior does not adapt its features to data. The ordered-phase collapse of lesson 4 appears as a nearly constant, useless kernel at great depth.

## A kernel in closed form

For ReLU and $w\sim N(0,I_d)$, let $\vartheta$ be the angle between $x$ and $x'$. Then (Cho and Saul, 2009)

$$
\begin{aligned}
K(x,x')={}&\frac{\lVert x\rVert\,\lVert x'\rVert}{2\pi}\\
&\times\big[\sin\vartheta+(\pi-\vartheta)\cos\vartheta\big],
\end{aligned}
$$

and $\mathbb E[\sigma'(w^\top x)\sigma'(w^\top x')]=(\pi-\vartheta)/2\pi$, the probability that both neurons are active. These are the arc-cosine kernels. The first is the correlation map of lesson 4 again. Because $\sigma$ is positively homogeneous and there are no biases, $K$ factorises into radius times a function of angle, so draws from this prior are homogeneous of degree one.

With depth $L$ the recursion composes this map $L$ times. All that survives of the architecture is one function of the angle, a few hyperparameters and the depth.

## Training instead of conditioning

Now train by **gradient flow**, the small-step limit $\dot\theta=-\nabla_\theta L$, on $L=\tfrac12\sum_i(f(x_i)-y_i)^2$. By the chain rule the fitted function evolves as

$$
\begin{aligned}
\dot f_t(x)={}&-\sum_i\Theta_t(x,x_i)\\
&\qquad\times\big(f_t(x_i)-y_i\big),
\end{aligned}
$$

where the **neural tangent kernel** (NTK) is

$$
\Theta_t(x,x')=\nabla_\theta f_t(x)^\top\nabla_\theta f_t(x').
$$

This is exact at any width. The difficulty is that $\Theta_t$ moves. For our network,

$$
\begin{aligned}
\Theta_m(x,x')=\frac1m\sum_j\big[&\sigma(w_j^\top x)\sigma(w_j^\top x')\\
+a_j^2\,&\sigma'(w_j^\top x)\sigma'(w_j^\top x')\,x^\top x'\big].
\end{aligned}
$$

At initialisation the law of large numbers gives the deterministic limit

$$
\begin{aligned}
\Theta={}&K(x,x')\\
&+x^\top x'\,\mathbb E\big[\sigma'(w^\top x)\,\sigma'(w^\top x')\big].
\end{aligned}
$$

**Theorem** (Jacot, Gabriel and Hongler, 2018, and later refinements). For fixed depth, smooth enough activation and this "NTK parametrisation", as the widths tend to infinity $\Theta_t\to\Theta$, a deterministic kernel constant over training times in $[0,T]$. Extensions to ReLU and to discrete steps exist under further conditions, including a minimum eigenvalue for $\Theta$ on the data.

Heuristically: to change the output by order one, $m$ terms of size $m^{-1/2}$ need each parameter to move only $O(m^{-1/2})$. So the gradients, which define the features, hardly change. The network behaves like its linearisation in $\theta$ about initialisation (Lee and others, 2019).

## Solving the linear dynamics

With constant $\Theta$, write $\Theta$ also for the $n\times n$ Gram matrix, assumed invertible, and $\Theta_{xX}$ for the row $\Theta(x,x_i)$.

```derivation
title: The trained network in closed form
---
On the training points,

$$
\dot f_t(X)=-\Theta\,(f_t(X)-y),
$$

so

$$
f_t(X)-y=e^{-\Theta t}(f_0(X)-y).
$$

At a general point, $\dot f_t(x)=-\Theta_{xX}(f_t(X)-y)$. Substituting and integrating from 0 to $t$,

$$
\begin{aligned}
f_t(x)={}&f_0(x)+\Theta_{xX}\Theta^{-1}\\
&\times(I-e^{-\Theta t})\,(y-f_0(X)).
\end{aligned}
$$
```

As $t\to\infty$,

$$
\begin{aligned}
f_\infty(x)={}&f_0(x)\\
&+\Theta_{xX}\Theta^{-1}\big(y-f_0(X)\big).
\end{aligned}
$$

Averaged over initialisations the mean is $\Theta_{xX}\Theta^{-1}y$: kernel "ridgeless" regression with the NTK.

## Is the ensemble a posterior?

Train **only the output weights** $a$. Then $\Theta=K$, and the formula reads $f_0(x)+K_{xX}K^{-1}(y-f_0(X))$ with $f_0$ a draw from the GP prior. That is Matheron's rule: an **exact sample** from the GP posterior given noise-free observations. Random initialisation plus training is posterior sampling.

Train **all layers** and the update uses $\Theta$ while the prior draw has covariance $K$. The mean is not the NNGP posterior mean, and the variance is not the posterior variance. So a "deep ensemble" of wide networks is not, in general, a Bayesian posterior for the corresponding prior.

## Early stopping as a spectral filter

Diagonalise $\Theta=\sum_k\lambda_kv_kv_k^\top$. The formula $f_t(X)-y=e^{-\Theta t}(f_0(X)-y)$ says each component of the residual decays independently at rate $\lambda_k$. For typical kernels and data, large eigenvalues go with slowly varying functions, so those are learned first and fine detail much later. Stopping at time $t$ keeps roughly the components with $\lambda_k\gg1/t$. This is the same filter as in lesson 7, and $1/t$ again plays the part of a ridge penalty.

It also shows why conditioning matters. Fitting everything takes time of order $1/\lambda_{\min}$, and the global convergence proofs for wide networks are essentially the statement that, with enough width, $\lambda_{\min}(\Theta_t)$ stays bounded away from zero along the whole trajectory, which gives the Polyak-Łojasiewicz inequality of lesson 5.

## What kernels cannot do

A lazy network is a kernel method with a kernel chosen before seeing data. In high dimensions this is restrictive. For inputs uniform on a sphere in $\mathbb R^d$ and rotationally invariant kernels, with $d^{\ell+\delta}\le n\le d^{\ell+1-\delta}$, kernel ridge regression essentially learns only the projection of the target onto polynomials of degree at most $\ell$ (Ghorbani, Mei, Misiakiewicz and Montanari, 2021).

So a target $g(u^\top x)$ with one unknown direction $u$, where $g$ is a cubic with a non-zero third Hermite component, needs $n$ of order $d^3$ for a kernel to capture that component. A method that first estimates $u$ can do much better. How much better for gradient methods depends on $g$: for online SGD on a single neuron, Ben Arous, Gheissari and Jagannath (2021) showed that the sample size is governed by the **information exponent** $k$, the degree of the first non-zero Hermite coefficient of $g$, scaling roughly as $d^{\max(1,k-1)}$ up to logarithms.

## The other limit

Replace $m^{-1/2}$ by $m^{-1}$ (the **mean-field** scaling) and speed up time accordingly. Now each neuron must move $O(1)$, so features change. The network is described by the empirical distribution $\rho_t$ of neuron parameters, which in the limit solves a continuity equation

$$
\partial_t\rho=\nabla\cdot\big(\rho\,\nabla\Psi[\rho]\big),
$$

where $\Psi[\rho](\theta)$ is the first variation of the loss in $\rho$: a Wasserstein gradient flow (Mei, Montanari and Nguyen, 2018; Chizat and Bach, 2018). The loss is convex in $\rho$ for convex data losses, though non-convex in the individual neurons.

Chizat, Oyallon and Bach (2019) identified laziness as a matter of **output scale**: multiply a centred model by a large factor $\alpha$, rescale time, and parameters barely move, at any width. Yang and Hu (2021) classified width scalings and gave a "maximal update" parametrisation in which deep networks keep learning features as width grows.

## Verdict

The NTK limit is a rigorous, solvable model that explains why very wide networks can reach zero training error. It is not a full account of practice: trained networks often outperform their own tangent kernels, and their internal representations visibly change.

```quiz
question: |-
  Why does $\Theta_t$ stay nearly constant in the NTK parametrisation?
options:
  - The loss gradient is zero at initialisation
  - Each parameter moves only $O(m^{-1/2})$ to change the output by $O(1)$
  - The activation function is linearised by assumption
  - Only the output layer is trained
answer: 1
explain: |-
  Many tiny coordinated changes add up to an order-one change in output while leaving each neuron's features almost unaltered. All layers are trained.
```

```quiz
question: |-
  In which case does "random initialisation, then gradient flow to convergence" give exact GP posterior samples (infinite width, noise-free data)?
options:
  - Training all layers
  - Training only the input weights
  - Training only the output weights
  - Mean-field scaling, all layers
answer: 2
explain: |-
  Only then is the training kernel equal to the prior covariance, so the update is Matheron's rule.
```

```quiz
question: |-
  With constant kernel, along an eigenvector of $\Theta$ with eigenvalue $\lambda$, how fast does the training residual decay?
options:
  - As $1/(\lambda t)$
  - As $e^{-t/\lambda}$
  - As $\lambda/t$
  - As $e^{-\lambda t}$
answer: 3
explain: |-
  The residual solves $\dot r=-\Theta r$. Large-eigenvalue (usually smooth) directions are fitted first, so early stopping acts as a spectral filter.
```

```card
title: Training can equal conditioning
body: |-
  In an infinitely wide network, training just the last layer by gradient flow turns each random initialisation into an exact sample from the Gaussian-process posterior. Training all layers breaks the identity.
```
