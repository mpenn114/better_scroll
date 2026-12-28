---
title: Initialisation and signal propagation
summary: Mean-field recursions for variances and correlations locate the boundary between order and chaos.
minutes: 15
---
## Why the starting point matters

Gradient-based training starts from random weights. If signals or gradients are scaled by a factor $c\neq1$ per layer, after $L$ layers they are scaled by $c^L$. So the random initialisation must be tuned. A large-width analysis (Poole and others, 2016; Schoenholz and others, 2017) shows how.

Consider layers of width $N$,

$$
z^\ell_i=\sum_jW^\ell_{ij}\,\phi(z^{\ell-1}_j)+b^\ell_i,
$$

with independent $W^\ell_{ij}\sim N(0,\sigma_w^2/N)$ and $b^\ell_i\sim N(0,\sigma_b^2)$, and $\phi$ the activation. The $1/N$ keeps the sum of order one.

## The variance map

Condition on layer $\ell-1$. Each $z^\ell_i$ is exactly Gaussian, being linear in Gaussian weights. Its variance is $\sigma_w^2$ times the empirical average of $\phi(z^{\ell-1}_j)^2$, plus $\sigma_b^2$. As $N\to\infty$ a law of large numbers replaces the average by an expectation:

$$
q^\ell=\sigma_w^2\,\mathbb E\big[\phi(\sqrt{q^{\ell-1}}Z)^2\big]+\sigma_b^2,
$$

with $Z\sim N(0,1)$. For $\phi=\tanh$ (a sigmoid shape from $-1$ to $1$), $q^\ell$ converges to a fixed point $q^*$, typically within a few layers.

## The correlation map

Feed in two inputs $x,x'$ and track the correlation $c^\ell$ of $z^\ell_i(x)$ and $z^\ell_i(x')$. With the variances settled at $q^*>0$, let $(u,u')$ be bivariate Gaussian with variances $q^*$ and correlation $c^\ell$. Then

$$
c^{\ell+1}=\frac{\sigma_w^2\,\mathbb E[\phi(u)\phi(u')]+\sigma_b^2}{q^*}.
$$

Clearly $c=1$ is a fixed point: identical inputs stay identical. Its stability is governed by the slope

$$
\chi=\sigma_w^2\,\mathbb E\big[\phi'(\sqrt{q^*}Z)^2\big].
$$

```derivation
title: The slope of the correlation map
---
For a centred bivariate Gaussian with covariance $\kappa=\mathrm{Cov}(u,u')$, Price's theorem (integration by parts, or the heat-equation property of the Gaussian density) gives

$$
\frac{\partial}{\partial\kappa}\mathbb E[\phi(u)\phi(u')]=\mathbb E[\phi'(u)\phi'(u')].
$$

Here $\kappa=q^*c$, so

$$
\frac{dc^{\ell+1}}{dc^\ell}=\sigma_w^2\,\mathbb E[\phi'(u)\phi'(u')].
$$

At $c^\ell=1$ we have $u=u'$, which gives $\chi$.
```

- $\chi<1$, the **ordered** phase: $c=1$ attracts. Distinct inputs become indistinguishable with depth.
- $\chi>1$, the **chaotic** phase: $c=1$ repels. Nearby inputs decorrelate; the network map is wildly sensitive.
- $\chi=1$, the **edge of chaos**: the boundary.

The same $\chi$ governs the backward pass. With the adjoints $\delta^\ell$ of lesson 3, and the additional assumption that the weights used backwards are independent of the forward activations,

$$
\mathbb E\lVert\delta^\ell\rVert^2\approx\chi\,\mathbb E\lVert\delta^{\ell+1}\rVert^2
$$

for equal widths. So ordered means vanishing gradients and chaotic means exploding gradients. Away from criticality, information decays on a depth scale $\xi=1/|\log\chi|$ in the ordered phase, with an analogous finite scale in the chaotic one. Schoenholz and others found empirically that trainable depth tracks this scale.

## ReLU: critical, but not perfect

For $\phi(t)=\max(t,0)$, $\mathbb E\phi(\sqrt qZ)^2=q/2$, so

$$
q^\ell=\tfrac12\sigma_w^2q^{\ell-1}+\sigma_b^2,\qquad\chi=\tfrac12\sigma_w^2 .
$$

The critical choice $\sigma_w^2=2$, $\sigma_b^2=0$ preserves $q$ exactly in the limit. This is "He initialisation" (He, Zhang, Ren and Sun, 2015). The correlation map is then explicit:

$$
c'=\frac{\sqrt{1-c^2}+c\,(\pi-\arccos c)}{\pi}.
$$

```derivation
title: Algebraic collapse of correlations at the edge
---
Put $c=\cos\theta$. Then

$$
c'=\cos\theta+\frac{\sin\theta-\theta\cos\theta}{\pi}.
$$

For small $\theta$ the numerator is $\theta^3/3+O(\theta^5)$. With $\epsilon=1-c\approx\theta^2/2$,

$$
\epsilon'\approx\epsilon-\frac{2\sqrt2}{3\pi}\,\epsilon^{3/2}.
$$

The continuum approximation $d\epsilon/d\ell=-a\epsilon^{3/2}$ has $\epsilon^{-1/2}\approx a\ell/2$, hence

$$
\epsilon_\ell\sim\frac{9\pi^2}{2\ell^2}.
$$
```

So even at criticality $c^\ell\to1$, only polynomially: deep plain ReLU networks still slowly forget which input they were given. Also, $\chi=1$ fixes only the **mean** squared singular value of a layer Jacobian. Orthogonal weight matrices with a near-linear activation can keep the whole spectrum near one, "dynamical isometry" (Saxe, McClelland and Ganguli, 2014; Pennington, Schoenholz and Ganguli, 2017).

Finite width matters too. For critical ReLU layers, $\lVert h_\ell\rVert^2/\lVert h_{\ell-1}\rVert^2$ has mean 1 and variance $5/N$. A product of $L$ such factors has log-variance about $5L/N$: depth over width is the relevant parameter (compare Hanin and Rolnick, 2018).

## The same fact seen as a prior

From a Bayesian viewpoint $\sigma_w^2$ and $\sigma_b^2$ are prior variances, and the recursions describe the prior over functions they induce. In the ordered phase, $c^\ell\to1$ means $f(x)$ and $f(x')$ are almost perfectly correlated for any two inputs: a very deep prior concentrates on nearly constant functions. In the chaotic phase distinct inputs tend to a correlation below one that hardly depends on how close they were, so draws look almost like noise around a common level. Duvenaud and others (2014) described related pathologies of deep Gaussian processes.

For tanh with $\sigma_b^2>0$ the condition $\chi=1$, with $q^*$ solving its fixed-point equation, traces a curve in the $(\sigma_w,\sigma_b)$ plane. At $\sigma_b=0$ and $\sigma_w\le1$ one has $q^*=0$, and the edge is at $\sigma_w=1$.

Note what is **not** claimed. These results describe the network at initialisation. Training moves the weights, and nothing here says the variances stay critical. They explain why some starting points give usable gradients, not where training ends up.

## Residual connections

A **residual network** (He and others, 2016) learns increments:

$$
h^\ell=h^{\ell-1}+\alpha\big[W^\ell\phi(h^{\ell-1})+b^\ell\big].
$$

The Jacobian is the identity plus a perturbation, so products no longer collapse in the same way. Since the fresh weights have mean zero, variances add:

$$
\begin{aligned}
q^\ell={}&q^{\ell-1}\\
&+\alpha^2\big(\sigma_w^2\,\mathbb E\phi(\sqrt{q^{\ell-1}}Z)^2+\sigma_b^2\big).
\end{aligned}
$$

For ReLU with $\sigma_b=0$ this gives $q^L=(1+\alpha^2\sigma_w^2/2)^Lq^0$. With $\alpha=1$ it explodes. With $\alpha=1/\sqrt L$ it tends to $e^{\sigma_w^2/2}q^0$, bounded at any depth.

The scaling $1/\sqrt L$ has a familiar ring: $L$ independent mean-zero increments of size $L^{-1/2}$ are the Euler scheme of a diffusion. With fresh random weights the depth limit of this network is a stochastic differential equation, not the neural ODE of lesson 3. An ODE limit needs increments of size $1/L$ and weights that vary smoothly with depth, which training might produce but independent initialisation does not. With $\alpha=1/L$ and independent weights the random part averages out and, since the activation branch here sits after the weights, the hidden state barely moves at all.

The residual form also changes the backward picture. The expected squared adjoint norm is multiplied by $1+\alpha^2\sigma_w^2/2$ per layer for ReLU, under the same independence assumption as before. That factor is never below one, so gradients cannot vanish on average, and with $\alpha=1/\sqrt L$ they stay bounded. There is no knife edge to tune to. This robustness is a large part of why residual architectures made networks with hundreds of layers trainable.

## Normalisation

**Layer normalisation** (Ba, Kiros and Hinton, 2016) standardises the components of a hidden vector for each input, then applies a learned scale and shift. **Batch normalisation** (Ioffe and Szegedy, 2015) standardises each component across the **mini-batch**, the subset of data used for one training step, so predictions during training depend on the other points in the batch.

One clean consequence: if the output is invariant to rescaling a weight vector $w$, then $w^\top\nabla_w\ell=0$, and a gradient step gives

$$
\lVert w_{t+1}\rVert^2=\lVert w_t\rVert^2+\eta^2\lVert g_t\rVert^2,
$$

with $\eta$ the step size and $g_t$ the gradient. The norm only grows, and since $g$ scales as $1/\lVert w\rVert$, the effective step on the direction of $w$ is about $\eta/\lVert w\rVert^2$. Normalisation therefore brings an automatic step-size schedule.

Why normalisation helps optimisation is less settled. The original "internal covariate shift" explanation has been challenged (Santurkar and others, 2018). Mean-field analysis shows batch normalisation without residual connections actually produces exploding gradients at depth (Yang and others, 2019).

```quiz
question: |-
  A ReLU network has $\sigma_w^2=1.5$, $\sigma_b^2=0$. What happens to $q^\ell$?
options:
  - It multiplies by $0.75$ per layer
  - It multiplies by $1.5$ per layer
  - It is preserved exactly
  - It converges to a positive fixed point
answer: 0
explain: |-
  $q^\ell=(\sigma_w^2/2)q^{\ell-1}=0.75\,q^{\ell-1}$. The signal vanishes geometrically; with $\sigma_b^2=0$ the only fixed point is zero.
```

```quiz
question: |-
  In the chaotic phase $\chi>1$, which pair of behaviours occurs?
options:
  - Inputs collapse together and gradients vanish
  - Nearby inputs decorrelate and gradients explode
  - Nearby inputs decorrelate and gradients vanish
  - Inputs collapse together and gradients explode
answer: 1
explain: |-
  One number controls both the local stretching of input separations and the growth of adjoints going backwards.
```

```quiz
question: |-
  Which assumption is needed for the backward recursion $\mathbb E\lVert\delta^\ell\rVert^2\approx\chi\,\mathbb E\lVert\delta^{\ell+1}\rVert^2$ but not for the forward variance map?
options:
  - Gaussian initialisation
  - Large width
  - Independence of backward weights from forward activations
  - Zero biases
answer: 2
explain: |-
  Forwards, each layer uses fresh weights. Backwards, $W^\top$ already helped to compute the activations, so independence is an extra (asymptotically justifiable, but real) assumption.
```

```card
title: The edge of chaos
body: |-
  A single number, $\chi=\sigma_w^2\,\mathbb E[\phi'(\sqrt{q^*}Z)^2]$, decides whether a wide random network squashes all inputs together or scrambles them, and whether its gradients vanish or explode.
```
