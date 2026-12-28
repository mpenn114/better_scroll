---
title: "Probability flow, samplers and error bounds"
summary: "A deterministic ODE shares the diffusion's marginals, and Girsanov's theorem converts score error into a bound on the sampled distribution."
minutes: 15
---

## The probability flow ODE

Take the forward SDE $dX=f\,dt+g\,dW$. Its Fokker-Planck equation can be written as a continuity equation:

$$
\partial_tp=-\nabla\cdot\Big(p\,\big[f-\tfrac12g^2\nabla\log p\big]\Big).
$$

Hence the ODE

$$
\frac{dx}{dt}=f(x,t)-\tfrac12g(t)^2\,\nabla\log p_t(x)
$$

has the same marginals $p_t$ (Song and co-authors, 2021). Run it backwards from $p_T$ to sample. With the learnt score it is a continuous normalising flow, so lesson 1 gives its density:

$$
\log p^{\text{ode}}_0(x_0)=\log p_T(x_T)+\int_0^T\nabla\cdot v_\theta\,dt .
$$

"Exact likelihood" means exact for the **ODE model**, up to solver and trace estimation error. When $s_\theta$ is not a true score, the ODE model and the reverse SDE model built from the same network are **different distributions**. Note too that we trained by regression and obtained a flow without ever solving an ODE during training.

A closed form example: with data $\mathsf N(0,s^2)$ in one dimension, $p_t=\mathsf N(0,v_t)$ with $v_t=\alpha_t^2s^2+\sigma_t^2$, and the ODE solution is $x_t=x_0\sqrt{v_t}/s$, a monotone rescaling. In one dimension a monotone map is optimal transport. In general the probability flow map is **not** the optimal transport map (Lavenant and Santambrogio, 2022).

```quiz
question: |-
  You replace the exact score by an imperfect $s_\theta$. Which statement is correct?
options:
  - |-
    The ODE and SDE samplers still share marginals, which differ from the data
  - |-
    Only the ODE sampler is affected, since noise averages errors out exactly
  - |-
    The two samplers generally have different output laws
  - |-
    The ODE likelihood formula is no longer valid for the ODE's own samples
answer: 2
explain: |-
  Equality of marginals used $s=\nabla\log p_t$ for the actual law $p_t$. With an arbitrary field the identity $\Delta p=\nabla\cdot(p\,s)$ fails. The change of variables formula holds for any smooth velocity field.
```

## Choosing between likelihoods

It helps to keep four objects apart: the data law; the reverse SDE model $q_0$; the ODE model $p_0^{\text{ode}}$; and the discretised sampler actually run. The ELBO of lesson 4 and the bound below concern $q_0$ or its discretisation. The likelihood formula above concerns $p_0^{\text{ode}}$. A small score matching loss controls the KL of $q_0$, as we shall see, but says much less about $p_0^{\text{ode}}$. So reporting an ODE likelihood for a model whose samples come from a stochastic sampler evaluates a different distribution from the one producing them.

## Samplers

Generation is numerical integration, and cost is counted in network evaluations. The drift has a stiff linear part known exactly and a nonlinear part from the network, which suggests **exponential integrators**: solve the linear part analytically and freeze the network output over each step. In noise-prediction form, with $\hat\varepsilon=\varepsilon_\theta(x_t,t)$, the step from $t$ to $u<t$ is

$$
\begin{aligned}
\hat x_0&=(x_t-\sigma_t\hat\varepsilon)/\alpha_t,\\
x_u&=\alpha_u\hat x_0+\sigma_u\hat\varepsilon .
\end{aligned}
$$

This is **DDIM** (Song, Meng and Ermon, 2021), a first order discretisation of the probability flow. Higher order versions (DPM-Solver, Lu and co-authors, 2022; Heun's method with a tuned schedule, Karras and co-authors, 2022) reach good samples in tens of steps. Stochastic samplers usually need more steps but forgive more score error, because the noise acts like Langevin correction.

The form of DDIM follows from the variation of constants formula. In the variable $z=x/\alpha_t$, with $\kappa=\sigma_t/\alpha_t$, the probability flow becomes simply

$$
\frac{dz}{d\kappa}=\varepsilon^*(x_t,t),
$$

where $\varepsilon^*=-\sigma_t\nabla\log p_t$ is the true noise predictor. DDIM is Euler's method in $(z,\kappa)$. Its error therefore depends on how fast the predicted noise changes along a trajectory, not on the stiffness of the linear drift. For a single data point $\varepsilon^*$ is constant along the flow and one step is exact.

## Error bound by Girsanov

Compare two reverse SDEs on path space: $P$ with the true score, and $Q$ with $s_\theta$. They share the diffusion coefficient $g$ and their drifts differ by $g^2(\nabla\log p-s_\theta)$. Girsanov's theorem (given an integrability condition such as Novikov's) gives

$$
\begin{aligned}
\mathrm{KL}(P\|Q)&=\mathrm{KL}(p_T\|\pi)\\
&\quad+\tfrac12\int_0^Tg^2\,\mathbb E_{p_t}|e_t|^2\,dt,
\end{aligned}
$$

where $e_t=s_\theta-\nabla\log p_t$ and $\pi$ is the initial law of $Q$. Since the endpoint is a function of the path, data processing yields

$$
\mathrm{KL}(p_0\|q_0)\le\mathrm{KL}(P\|Q).
$$

The right side is exactly the score matching loss with weighting $\lambda=g^2$. So with this "likelihood weighting", training minimises an upper bound on the KL of the SDE model (Song, Durkan, Murray and Ermon, 2021). The expectation is under the **true** marginals, which is where training data live.

For algorithms, discretisation must be added. Chen, Chewi, Li, Li, Salim and Zhang (2023) assume: each $\nabla\log p_t$ is $L$-Lipschitz; the data have finite second moment $m_2^2$; and the score error is at most $\epsilon$ in $L^2(p_t)$ at the grid times. For the OU process $dX=-X\,dt+\sqrt2\,dW$, $T\ge1$, $L\ge1$, step $h\lesssim1/L$, and an exponential integrator started from $\gamma=\mathsf N(0,I)$, the total variation error is, up to constants,

$$
\begin{aligned}
\mathrm{TV}&\lesssim e^{-T}\sqrt{\mathrm{KL}(p_0\|\gamma)}\\
&\quad+\big(L\sqrt{dh}+Lm_2h\big)\sqrt T\\
&\quad+\epsilon\sqrt T .
\end{aligned}
$$

No log-concavity and no log-Sobolev constant appear. Multimodality costs nothing here: all the statistical hardness has been moved into the assumption that the score is accurate. That is what the paper's title, "Sampling is as easy as learning the score", means, and the converse caveat is that learning it may be very hard.

```quiz
question: |-
  The data are supported on a curve in $\mathbb R^3$. Which part of the theorem as stated fails first?
options:
  - |-
    The second moment is infinite
  - |-
    The forward process is undefined
  - |-
    The reverse process needs a log-Sobolev inequality
  - |-
    The scores are not uniformly Lipschitz as $t\to0$, and $\mathrm{KL}(p_0\|\gamma)=\infty$
answer: 3
explain: |-
  Near the curve the score scales like $-(\text{normal offset})/\sigma_t^2$, so the Lipschitz constant blows up. The remedy is early stopping: target $p_\delta$, which is smooth and close to $p_0$ in $W_2$.
```

**Sketch of the Girsanov step.** For two SDEs with common diffusion $g$ and drifts differing by $g^2\delta$, the log density ratio along a path drawn from $P$ is

$$
\log\frac{dP}{dQ}=\int g\,\delta\cdot dB+\tfrac12\int g^2|\delta|^2ds,
$$

plus the ratio of initial densities, with $B$ a $P$-Brownian motion. The stochastic integral has mean zero, leaving half the integrated squared drift difference in units of the noise. The analogy is the KL between two Gaussians with equal variance, summed over infinitesimal time steps. Novikov's condition is awkward to verify for a learnt score, and Chen and co-authors use a localisation argument to avoid assuming it.

**Early stopping.** Without smoothness at $t=0$, apply the theorem to the run from $T$ down to $\delta$. The price of stopping early is bounded by the coupling $(X_0,X_\delta)$, which for the variance preserving process gives

$$
W_2^2(p_0,p_\delta)\le(1-\alpha_\delta)^2m_2^2+d\,\sigma_\delta^2 .
$$

The guarantee then mixes metrics: KL or total variation to $p_\delta$, and Wasserstein from $p_\delta$ to the data. That is the right kind of statement for singular data, where total variation between the model and $p_0$ can equal one even when samples lie very close to the support.

## Why the ODE is harder to analyse

For two flows with velocities $v,w$ and densities $p,q$,

$$
\frac{d}{dt}\mathrm{KL}(p\|q)=\mathbb E_p\big[(v-w)\cdot\nabla\log\tfrac pq\big].
$$

The right side involves derivatives of the unknown $q$, so a small $L^2(p)$ velocity error does not by itself control KL. Adding diffusion $\tfrac12g^2\Delta$ to both equations contributes $-\tfrac12g^2I(p\|q)$, which absorbs the cross term by Young's inequality. That absorption is the PDE shadow of the Girsanov argument. Guarantees for the ODE need extra smoothness of the learnt field, or added correction steps.

```quiz
question: |-
  In the Girsanov bound, why is it important that $\mathrm{KL}(P\|Q)$ rather than $\mathrm{KL}(Q\|P)$ is used?
options:
  - |-
    The score error is then averaged over the true noised marginals, where training controls it
  - |-
    Girsanov's theorem only applies in one direction
  - |-
    The reverse direction would not satisfy data processing
  - |-
    Total variation is asymmetric
answer: 0
explain: |-
  Girsanov and data processing work both ways, but $\mathrm{KL}(Q\|P)$ averages the error along the model's own paths, where nothing in the training loss constrains it.
```

## Reading the three error terms

The bound decomposes like a familiar Monte Carlo error budget. The first term is initialisation: it falls exponentially in $T$, at the rate the log-Sobolev constant of the Gaussian guarantees, so $T$ need only be logarithmic in the required accuracy. The second is discretisation: it vanishes with $h$, and the number of steps needed grows polynomially, roughly linearly, in the dimension. The third is statistical and optimisation error, carried by $\epsilon$, which no amount of computing at sampling time removes. It grows with $\sqrt T$, so taking $T$ very large is not free.

Note what kind of statement this is. It is uniform over data laws satisfying the assumptions and is an upper bound, so it says that sampling cannot be the bottleneck. It does not say that observed errors are this large, or that $\epsilon$ can be achieved with a given $n$. Minimax theory for density estimation still applies to the learning step, with its usual dependence on smoothness and dimension. Later analyses weaken the Lipschitz assumption considerably, at the price of early stopping.

```card
title: Noise makes the error analysis easy
body: |-
  For diffusion SDE samplers, KL error is at most the initial mismatch plus half the $g^2$-weighted score error. The deterministic ODE with the same marginals has no such bound from $L^2$ error alone.
```
