---
title: "Conditioning, inverse problems and memorisation"
summary: "Guidance rarely samples the distribution it suggests, and the exact minimiser of the training loss can only reproduce the training data."
minutes: 17
---

## Bayes' rule on scores

Treat the diffusion model as a learnt prior $p_0(x)$ and let $y$ be an observation with likelihood $p(y|x_0)$: a blurred image, a class label, a text caption. Posterior sampling needs the noised posterior score,

$$
\begin{aligned}
\nabla\log p_t(x|y)&=\nabla\log p_t(x)\\
&\quad+\nabla\log p_t(y|x),
\end{aligned}
$$

gradients in $x$, with

$$
p_t(y|x)=\int p(y|x_0)\,p(x_0\mid X_t=x)\,dx_0 .
$$

The prior term we have. The likelihood term is an integral over the denoising posterior, which is as complicated as the prior itself. There are three routes: train a model of $p_t(y|x)$ (classifier guidance, Dhariwal and Nichol, 2021); train a conditional score network with $y$ as input; or approximate the integral.

## Classifier-free guidance

Ho and Salimans (2022) train one network to give both $s(x,t,y)$ and the unconditional $s(x,t)$, by randomly deleting $y$ during training. Then they sample using

$$
s_\gamma=\gamma\,s(x,t,y)+(1-\gamma)\,s(x,t),
$$

with $\gamma>1$ (in their notation $\gamma=1+w$). With exact scores,

$$
s_\gamma=\nabla\log\big[p_t(x)\,p_t(y|x)^\gamma\big].
$$

It is tempting to conclude that one samples the tempered posterior $\pi_\gamma(x_0)\propto p_0(x_0)\,p(y|x_0)^\gamma$. **This is false** for $\gamma\ne1$. Noising $\pi_\gamma$ gives $\int p(x_t|x_0)\,\pi_\gamma(x_0)\,dx_0$, which is not proportional to $p_t(x)p_t(y|x)^\gamma$: the power and the convolution do not commute. So $s_\gamma$ is not the score of any forward diffusion of $\pi_\gamma$, and neither the reverse SDE nor the probability flow is guaranteed to end there.

A Gaussian case makes it concrete. Let $p_0=\mathsf N(0,1)$ and $p_0(x|y)=\mathsf N(m,c)$ with $c<1$. The tempered target has variance $1/(\gamma/c+1-\gamma)$. The guided probability flow ODE, solved exactly, has output variance $c^{\gamma}$. With $c=0.5$ and $\gamma=4$ these are $0.2$ and $0.0625$. The means differ too.

```derivation
title: Solving the guided ODE
---
Use noise added without shrinkage, $x_\tau=x_0+\sqrt\tau\,\varepsilon$. The probability flow is $dx/d\tau=-\tfrac12s_\gamma$, that is

$$
\frac{dx}{d\tau}=\frac{\gamma\,(x-m)}{2(c+\tau)}
+\frac{(1-\gamma)\,x}{2(1+\tau)} .
$$

The homogeneous solution is proportional to

$$
\phi(\tau)=(c+\tau)^{\gamma/2}(1+\tau)^{(1-\gamma)/2}.
$$

Start from $\mathsf N(0,\tau_{\max})$ and integrate down to $\tau=0$. The random part is multiplied by $\phi(0)/\phi(\tau_{\max})$, and $\phi(\tau)\approx\sqrt\tau$ for large $\tau$, so the output variance tends to $\phi(0)^2=c^\gamma$.
```

Bradley and Nakkiran (2024) show further that the SDE and ODE versions of guidance produce different distributions, neither equal to $\pi_\gamma$, and relate guidance to a predictor-corrector scheme. Guidance is best regarded as a useful heuristic that trades diversity for agreement with $y$.

```quiz
question: |-
  In the Gaussian example, for which $\gamma$ does the guided ODE's variance $c^\gamma$ agree with $1/(\gamma/c+1-\gamma)$ for every $c\in(0,1)$?
options:
  - |-
    Only $\gamma=0$ and $\gamma=1$
  - |-
    Every $\gamma\ge0$
  - |-
    Only $\gamma=1$ and $\gamma=2$
  - |-
    No $\gamma$ at all
answer: 0
explain: |-
  $\gamma=0$ is the prior (variance 1) and $\gamma=1$ the true posterior (variance $c$). In both the field is a genuine diffused score. At $\gamma=2$, $c^2\ne c/(2-c)$.
```

## Inverse problems

Let $y=Ax_0+\eta$ with $\eta\sim\mathsf N(0,\sigma_y^2I)$ and $\hat x_0(x)=\mathbb E[x_0|x_t=x]$, available from Tweedie.

- **Diffusion posterior sampling** (Chung and co-authors, 2023) replaces $p_t(y|x)$ by $p(y\mid\hat x_0(x))$. It puts the mean inside the likelihood, ignoring posterior spread; by the Jensen gap this is exact only in degenerate cases, so it is overconfident at large $t$.
- A **Gaussian approximation** $p(x_0|x_t)\approx\mathsf N(\hat x_0,r_t^2I)$ (ΠGDM, Song and co-authors, 2023) gives $y\approx\mathsf N(A\hat x_0,\sigma_y^2I+r_t^2AA^\top)$. It is exact for a Gaussian prior with the right covariance in place of $r_t^2I$.
- **Sequential Monte Carlo** treats the reverse chain as a state space model and uses approximate guidance only as a proposal, with weights correcting it (for example Wu and co-authors, 2023). It is consistent as the number of particles grows, relative to the learnt model, though weight degeneracy can be severe.

For scientific uncertainty quantification the distinction matters. A plausible looking reconstruction is not evidence that the spread of samples is calibrated.

## Gaussian check of the plug-in approximation

Take a scalar prior $\mathsf N(0,1)$, $y=x_0+\eta$, and the variance preserving noising. Then $x_0|x_t\sim\mathsf N(\alpha_tx_t,\sigma_t^2)$, so exactly

$$
p_t(y|x_t)=\mathsf N(y;\,\alpha_tx_t,\ \sigma_t^2+\sigma_y^2),
$$

while plug-in uses variance $\sigma_y^2$ only. The plug-in guidance term is therefore too large by the factor $(\sigma_t^2+\sigma_y^2)/\sigma_y^2$, which is enormous when observations are precise and noise is high. Published implementations of posterior sampling typically rescale the step by an empirical factor, so the algorithm run is not literally the formula derived. Treat its output as a reconstruction method until calibrated.

Calibration can be tested with tools you already trust. Draw $x_0$ from the model, simulate $y$, sample the approximate posterior, and check that the rank of $x_0$ among the draws is uniform. This is simulation-based calibration. It isolates the error of the conditional sampler from the error of the prior. It says nothing about whether the learnt prior resembles reality, which is a separate and harder question, and in an ill-posed inverse problem the prior determines everything in the null space of $A$.

## Memorisation

Training replaces $p_{\text{data}}$ by $\hat p=\frac1n\sum\delta_{x_i}$. The exact minimiser of the denoising loss over all functions is then the score of a Gaussian mixture:

$$
\begin{aligned}
s^*(x,t)&=\sum_iw_i(x)\,\frac{\alpha_tx_i-x}{\sigma_t^2},\\
w_i&\propto\exp\Big(-\frac{|x-\alpha_tx_i|^2}{2\sigma_t^2}\Big).
\end{aligned}
$$

Its exact reverse process started from the matching marginal ends at $\hat p$: it outputs **training points and nothing else**. Stopping early gives a kernel density estimate with Gaussian kernel, which in high dimensions is little better. So a model that generalises does so precisely because it **fails** to minimise its training objective exactly.

```quiz
question: |-
  Which change would by itself prevent the exact empirical minimiser from reproducing training points as $t\to0$?
options:
  - |-
    Using more noise levels in the loss
  - |-
    Changing the positive weighting $\lambda(t)$
  - |-
    Replacing the reverse SDE by the probability flow ODE
  - |-
    None of these
answer: 3
explain: |-
  With unrestricted functions each $t$ is fitted separately, so weights and grid do not move the minimiser, and both exact samplers have the same marginals, which tend to $\hat p$.
```

Where the generalisation comes from is not settled. Candidates, with their status:

- **Limited capacity and smoothness.** Networks cannot represent the sharp softmax weights at small $t$ for large $n$. Empirically, small $n$ relative to model size gives near copies, and copying fades as $n$ grows (Gu and co-authors, 2023). Carlini and co-authors (2023) extracted training images from large deployed models.
- **Inductive bias of the architecture.** Kadkhodaie, Guth, Simoncelli and Mallat (2024) found that networks trained on disjoint image sets of sufficient size learn nearly the same denoiser. Kamb and Ganguli (2024) show that imposing locality and translation equivariance on the ideal score yields novel patch mosaics that predict much of the behaviour of small convolutional models. These are empirical and model-based findings, not a general theorem.
- **Optimisation.** Noisy regression targets and finite training time act as implicit regularisation.

On the theory side, if the score class is chosen well and the data density is smooth in a Besov sense, diffusion estimators attain nearly minimax rates (Oko, Akiyama and Suzuki, 2023). That is classical nonparametrics: rates come from restricting the class. It does not explain why the networks and optimisers used in practice pick the restriction that they do. Here the weight-decay-as-prior analogy gives little help, since the relevant prior on score functions is implicit and unknown.

```quiz
question: |-
  Two large models trained on disjoint halves of a dataset give nearly identical outputs from the same initial noise under the ODE sampler. What does this most directly suggest?
options:
  - |-
    Both have memorised the data
  - |-
    Both approximate a common function, so neither depends strongly on its particular training points
  - |-
    The ODE map is the optimal transport map
  - |-
    Their likelihoods must equal the true data likelihood
answer: 1
explain: |-
  Memorisation would tie each model to its own disjoint set. Agreement indicates low variance in the statistical sense. It does not rule out a shared bias, and says nothing about optimal transport.
```

## How one would detect copying

Because held-out likelihood is often unavailable or poorly behaved, memorisation is commonly probed by nearest neighbours: compare the distance from a generated sample to its closest training point with the distance to its second closest, or with the corresponding distances for held-out data. A sample much nearer to one training point than anything genuine would be is suspect. Such tests are only as good as the metric, and pixel distance misses copies that have been shifted or recoloured. Absence of detected copies is therefore weak evidence.

The issue is not only statistical. If a model can reproduce individual records, releasing it can release the data, which matters for medical images or personal text. Formal protection, such as differentially private training, bounds the influence of any one record, at a cost in quality. The empirical tendency to generalise is not a guarantee of this kind: it is an average behaviour, and rare or duplicated examples are exactly those most likely to be reproduced.

```card
title: The perfect fit cannot create
body: |-
  The exact minimiser of a diffusion model's training loss on $n$ images can only regenerate those $n$ images. Every novel sample is a consequence of what the network fails to fit.
```
