---
title: "Diffusion models: noising and time reversal"
summary: "An Ornstein-Uhlenbeck process destroys the data, its time reversal needs only the score, and the discrete version is a latent variable model."
minutes: 16
---

## The forward process

Let $X_0\sim p_{\text{data}}$ on $\mathbb R^d$ and, for a positive schedule $\beta(t)$,

$$
dX_t=-\tfrac12\beta(t)X_t\,dt+\sqrt{\beta(t)}\,dW_t .
$$

This is a time-changed Ornstein-Uhlenbeck process, with transition

$$
\begin{aligned}
X_t\mid X_0&\sim\mathsf N(\alpha_tX_0,\ \sigma_t^2I),\\
\alpha_t&=e^{-\frac12\int_0^t\beta},\quad\sigma_t^2=1-\alpha_t^2 .
\end{aligned}
$$

With $\int_0^T\beta$ large, $p_T$ is close to $\mathsf N(0,I)$. Nothing is learnt here. By lesson 2 the forward process is the Wasserstein gradient flow of KL to the standard Gaussian, and since that target has $\alpha=1$ in the log-Sobolev sense, it converges fast **whatever the data look like**.

## Time reversal

**Theorem (Anderson, 1982).** Let $dX_t=f(X_t,t)\,dt+g(t)\,dW_t$ with marginals $p_t$. Under regularity conditions (made precise by Haussmann and Pardoux, 1986), $Y_s=X_{T-s}$ is a diffusion with

$$
\begin{aligned}
dY_s&=\big[-f+g^2\,\nabla\log p_{T-s}\big]ds\\
&\quad+g\,d\bar W_s,
\end{aligned}
$$

where $f,g$ are evaluated at time $T-s$ and $\bar W$ is a Brownian motion.

```derivation
title: Why the marginals match
---
Put $q_s=p_{T-s}$. Negating the forward Fokker-Planck equation,

$$
\partial_sq=\nabla\cdot(fq)-\tfrac12g^2\Delta q .
$$

This looks like a backward heat equation. But $\Delta q=\nabla\cdot(q\nabla\log q)$, so write $-\tfrac12\Delta q=\tfrac12\Delta q-\nabla\cdot(q\nabla\log q)$:

$$
\begin{aligned}
\partial_sq&=-\nabla\cdot\big(q\,[-f+g^2\nabla\log q]\big)\\
&\quad+\tfrac12g^2\Delta q .
\end{aligned}
$$

That is the Fokker-Planck equation of the reverse SDE. It shows equality of one-time marginals. Equality of the whole path law is the stronger content of the theorem.
```

For our process the reverse drift is $\beta\,(y/2+\nabla\log p_{T-s}(y))$. So to generate data, start from $\mathsf N(0,I)$ and integrate, replacing the unknown score by a network $s_\theta(x,t)$ trained by denoising score matching at all $t$:

$$
\int_0^T\!\lambda(t)\,\mathbb E\Big|s_\theta(X_t,t)+\frac{\varepsilon}{\sigma_t}\Big|^2dt,
$$

where $X_t=\alpha_tX_0+\sigma_t\varepsilon$ and $\lambda(t)>0$ is a weighting we choose. For images $s_\theta$ is typically a **U-Net** (convolutions at successively coarser then finer resolutions, with links between matching scales) or a **transformer** (layers in which patches of the image exchange information through learnt attention weights).

```quiz
question: |-
  Data are $\mathsf N(0,I)$. What does the reverse drift $\beta(y/2+\nabla\log p_{T-s}(y))$ equal?
options:
  - |-
    $0$, so the reverse process is pure Brownian motion
  - |-
    $\beta y/2$, which pushes points outwards
  - |-
    $-\beta y$
  - |-
    $-\beta y/2$, the same as the forward drift
answer: 3
explain: |-
  The process is stationary with $p_t=\mathsf N(0,I)$, so the score is $-y$ and the drift is $-\beta y/2$. A stationary reversible diffusion reversed in time is itself.
```

## Gaussian data: what gets learnt when

Let the data be $\mathsf N(0,\Sigma)$ with eigenpairs $(\lambda_j,u_j)$. The optimal denoiser is linear:

$$
\mathbb E[X_0|x_t]=\alpha_t\Sigma\,(\alpha_t^2\Sigma+\sigma_t^2I)^{-1}x_t .
$$

In direction $u_j$ it multiplies the observation, rescaled by $1/\alpha_t$, by the shrinkage factor

$$
\frac{\alpha_t^2\lambda_j}{\alpha_t^2\lambda_j+\sigma_t^2}.
$$

This is ridge regression, or a Wiener filter. A direction is resolved when the signal to noise ratio $\alpha_t^2\lambda_j/\sigma_t^2$ passes through one. Running backwards in $t$, that happens first for large $\lambda_j$. Natural images have variance concentrated at low spatial frequencies, so generation proceeds roughly from coarse layout to fine texture. The argument is exact only for Gaussian data, and a useful heuristic otherwise.

It also explains the choice of regression target. Predicting $\varepsilon$, predicting $x_0$, or predicting the combination $v=\alpha_t\varepsilon-\sigma_tx_0$ are linear reparameterisations of one another given $x_t$. They differ in the implicit weighting of noise levels and in numerical conditioning. At large noise, recovering $x_0$ from a predicted $\varepsilon$ divides by a small $\alpha_t$, amplifying error. At small noise, recovering $\varepsilon$ from a predicted $x_0$ divides by a small $\sigma_t$. Kingma and co-authors (2021) showed that the continuous-time ELBO depends on the schedule only through its endpoint signal to noise ratios, so the schedule's shape matters through optimisation and discretisation rather than through the bound.

## DDPM: the discrete latent variable model

Historically (Sohl-Dickstein and co-authors, 2015; Ho, Jain and Abbeel, 2020) the construction was discrete. For $k=1,\dots,K$,

$$
x_k=\sqrt{1-\beta_k}\,x_{k-1}+\sqrt{\beta_k}\,\varepsilon_k .
$$

Set $\alpha_k=1-\beta_k$ and $\bar\alpha_k=\prod_{j\le k}\alpha_j$. (Note that $\bar\alpha_k$ corresponds to the *square* of the continuous $\alpha_t$.) The generative model runs backwards:

$$
p_\theta(x_{0:K})=p(x_K)\prod_{k=1}^Kp_\theta(x_{k-1}|x_k),
$$

with $p(x_K)=\mathsf N(0,I)$ and $p_\theta(x_{k-1}|x_k)=\mathsf N(\mu_\theta(x_k,k),\tau_k^2I)$. Then $x_{1:K}$ are latent variables and the forward chain $q(x_{1:K}|x_0)$ is a **fixed** variational posterior. Contrast a variational autoencoder, which also learns the approximate posterior (its "encoder") with a second network.

The evidence lower bound (ELBO) is the usual $\mathbb E_q\log[p_\theta(x_{0:K})/q(x_{1:K}|x_0)]\le\log p_\theta(x_0)$. Rearranged, it is

$$
\begin{aligned}
&\mathbb E_q\log p_\theta(x_0|x_1)\\
&-\textstyle\sum_{k=2}^K\mathbb E_q\,\mathrm{KL}_k\\
&-\mathrm{KL}\big(q(x_K|x_0)\,\|\,p(x_K)\big),
\end{aligned}
$$

where $\mathrm{KL}_k$ compares $q(x_{k-1}|x_k,x_0)$ with $p_\theta(x_{k-1}|x_k)$. The former is Gaussian by conjugacy, with

$$
\begin{aligned}
\tilde\mu_k&=\frac{\sqrt{\bar\alpha_{k-1}}\,\beta_k\,x_0}{1-\bar\alpha_k}\\
&\quad+\frac{\sqrt{\alpha_k}\,(1-\bar\alpha_{k-1})\,x_k}{1-\bar\alpha_k},\\
\tilde\beta_k&=\frac{1-\bar\alpha_{k-1}}{1-\bar\alpha_k}\,\beta_k .
\end{aligned}
$$

Now write $x_k=\sqrt{\bar\alpha_k}\,x_0+\sqrt{1-\bar\alpha_k}\,\varepsilon$, eliminate $x_0$, and obtain

$$
\tilde\mu_k=\frac1{\sqrt{\alpha_k}}\Big(x_k-\frac{\beta_k\,\varepsilon}{\sqrt{1-\bar\alpha_k}}\Big).
$$

Choosing $\mu_\theta$ of the same form with a network $\varepsilon_\theta$, each KL term becomes, up to a constant,

$$
\frac{\beta_k^2}{2\tau_k^2\,\alpha_k(1-\bar\alpha_k)}\,|\varepsilon-\varepsilon_\theta(x_k,k)|^2 .
$$

So the ELBO **is** weighted denoising score matching, with $s_\theta=-\varepsilon_\theta/\sqrt{1-\bar\alpha_k}$. Ho and co-authors found that dropping the weight (setting it to 1) gave better looking samples. That objective is no longer the ELBO: it de-emphasises small noise levels, which carry much of the likelihood but little visible structure.

```quiz
question: |-
  Suppose one network has unlimited capacity and fits each $k$ independently. How does changing positive per-step weights affect the population minimiser $\varepsilon_\theta$?
options:
  - |-
    Not at all: each step's minimiser is $\mathbb E[\varepsilon\mid x_k]$
  - |-
    Heavily weighted steps move towards $x_0$ prediction
  - |-
    The minimiser becomes a weighted average across all $k$
  - |-
    It changes unless the weights equal the ELBO weights
answer: 0
explain: |-
  Separate least squares problems are unaffected by positive rescaling. Weights matter because a real network shares parameters across $k$ and has finite capacity, so it must trade steps off.
```

## Reading the ELBO

Three terms deserve separate attention. The final KL compares $q(x_K|x_0)=\mathsf N(\sqrt{\bar\alpha_K}x_0,(1-\bar\alpha_K)I)$ with $\mathsf N(0,I)$. It contains no parameters and is small when $\bar\alpha_K$ is. The middle sum is where training happens. The first term is a reconstruction density for the last, smallest step, and needs care for discrete data such as integer pixel values, where one integrates the Gaussian over bins.

The conditioning on $x_0$ is the crucial device. The true $q(x_{k-1}|x_k)$ is intractable, but $q(x_{k-1}|x_k,x_0)$ is elementary, and the expectation over $x_0$ takes care of the difference. This is the same move as in denoising score matching: regress on a conditional quantity whose conditional mean is the object wanted. In the variance, common choices are $\tau_k^2=\beta_k$ or $\tilde\beta_k$, which are optimal for standard Gaussian and point mass data respectively.

## Limits

The Gaussian form of $p_\theta(x_{k-1}|x_k)$ is an approximation: the true reverse transition is a mixture over $x_0$, close to Gaussian only when $\beta_k$ is small relative to the scale of structure in $p_{k-1}$. Hence many steps, each a full network evaluation. Also, $p_T$ is never exactly Gaussian, and the score of singular data blows up as $t\to0$, so one stops at a small time $\delta>0$.

```quiz
question: |-
  Why can a few very large reverse steps with Gaussian kernels not reproduce strongly bimodal data, even with a perfect network mean and variance?
options:
  - |-
    The forward process is then no longer Markov
  - |-
    The true reverse transition over a large step is itself multimodal
  - |-
    The ELBO ceases to be a lower bound
  - |-
    Conjugacy fails for large $\beta_k$
answer: 1
explain: |-
  The forward chain is Markov and the conditional given $x_0$ stays Gaussian for any $\beta_k$, and the ELBO remains a valid bound. But marginalising $x_0$ out leaves a mixture that one Gaussian cannot match.
```

## What has and has not been assumed

The forward process is a choice. Replacing the Ornstein-Uhlenbeck drift with zero and letting the variance grow gives the **variance exploding** family, $x_t=x_0+\sigma_t\varepsilon$, used in the score-based work of Song and Ermon. The two are related by rescaling $x$ and reparameterising time, so the underlying denoising problem at a given signal to noise ratio is the same. Discretised samplers and network inputs are not invariant, which is why the choice still affects practice.

Gaussian noise is also a choice, but a convenient one for three reasons. The marginal at any time can be sampled in one step, without simulating the chain. The conditional score is explicit and linear in the noise. And the reverse of a diffusion with small steps is again approximately Gaussian, so a model only needs to supply a mean.

Finally, the ELBO bounds the likelihood of the generative model, and the slack is $\mathrm{KL}(q(x_{1:K}|x_0)\,\|\,p_\theta(x_{1:K}|x_0))$. With a fixed forward process we cannot tighten the bound by improving the approximate posterior separately: model and bound improve together, or not at all. In exchange, training never suffers the collapse, familiar from variational autoencoders, in which a learnt encoder ignores the data and the latent variables carry no information. The latents here have the same dimension as the data and are not a compressed representation of it. Running diffusion inside the lower dimensional code of a separate autoencoder, known as latent diffusion, is the usual way to get compression.

```card
title: Reversing noise needs one unknown
body: |-
  Time reversal of a diffusion changes the drift by $g^2\nabla\log p_t$ and nothing else unknown. Learn that one vector field and you can run heat flow backwards, stochastically.
```
