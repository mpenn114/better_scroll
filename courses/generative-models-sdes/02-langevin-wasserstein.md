---
title: "Langevin dynamics as gradient flow"
summary: "The Fokker-Planck equation is steepest descent of KL in Wasserstein space, and a log-Sobolev inequality gives the rate."
minutes: 15
---

## Sampling from a known score

Let $\pi(x)\propto e^{-V(x)}$ on $\mathbb R^d$. The overdamped Langevin diffusion is

$$
dX_t=-\nabla V(X_t)\,dt+\sqrt2\,dW_t .
$$

It uses only $\nabla\log\pi=-\nabla V$, the **score**, so the normalising constant is irrelevant. (This is the score with respect to $x$, not Fisher's score in a parameter.) You know this as the basis of MALA. Here we want the law $p_t$ of $X_t$ as an object in its own right.

Assume $\nabla V$ is Lipschitz and $\int e^{-V}<\infty$. Itô's formula applied to a test function, followed by integration by parts as in lesson 1, gives the Fokker-Planck equation

$$
\begin{aligned}
\partial_tp&=\nabla\cdot(p\nabla V)+\Delta p\\
&=\nabla\cdot\Big(p\,\nabla\log\frac{p}{\pi}\Big).
\end{aligned}
$$

The second form uses $\Delta p=\nabla\cdot(p\nabla\log p)$. It is a continuity equation with velocity

$$
v_t=-\nabla\log\frac{p_t}{\pi}.
$$

So the random diffusion and the deterministic ODE $\dot x=v_t(x)$ have the **same one-time marginals**, though utterly different paths. The ODE velocity depends on the unknown law $p_t$, so it is not directly simulable; lesson 5 returns to this.

## Dissipation of KL

Write $\mathrm{KL}_t=\mathrm{KL}(p_t\|\pi)$. Differentiating, using $\int\partial_tp=0$ and integrating by parts (assume enough decay),

$$
\frac{d}{dt}\mathrm{KL}_t=-I(p_t\|\pi),
$$

where $I(\rho\|\pi)=\int\rho\,\big|\nabla\log(\rho/\pi)\big|^2$ is the **relative Fisher information**. KL never increases, and is stationary only at $\pi$ (on a connected domain).

To get a rate we need to bound $I$ below by KL. Say $\pi$ satisfies a **log-Sobolev inequality** with constant $\alpha>0$, written LSI($\alpha$), if for all suitably regular $\rho$

$$
\mathrm{KL}(\rho\|\pi)\le\frac1{2\alpha}\,I(\rho\|\pi).
$$

Grönwall then gives immediately

$$
\mathrm{KL}(p_t\|\pi)\le e^{-2\alpha t}\,\mathrm{KL}(p_0\|\pi).
$$

Conventions for $\alpha$ differ by factors of two across the literature; this one gives $\alpha=1$ for the standard Gaussian.

When does LSI hold?

- **Bakry-Émery.** If $\nabla^2V\succeq\alpha I$ then LSI($\alpha$) holds.
- **Holley-Stroock.** If $\pi$ satisfies LSI($\alpha$) and we perturb $V$ by a bounded $U$, the new measure satisfies LSI with constant at least $\alpha\,e^{-(\sup U-\inf U)}$.
- **Mixtures.** For two well separated modes, the best $\alpha$ is typically exponentially small in the barrier height, the Arrhenius behaviour you see as a chain stuck in one mode.

```quiz
question: |-
  $\pi=\mathsf N(0,\Sigma)$ with $\Sigma$ having eigenvalues $1$ and $100$. What is the best LSI constant $\alpha$?
options:
  - |-
    $1$
  - |-
    $1/100$
  - |-
    $100$
  - |-
    $2/101$, from the average variance
answer: 1
explain: |-
  $\nabla^2V=\Sigma^{-1}$ has smallest eigenvalue $1/100$, and a shift of the mean along the wide direction attains equality. The slowest direction, the one of largest variance, sets the rate.
```

## Why strong convexity gives LSI

**Sketch of Bakry-Émery.** Let $\rho_t=\log(p_t/\pi)$, so $I_t=\int p_t|\nabla\rho_t|^2$. Differentiating once more along the flow and integrating by parts gives

$$
\begin{aligned}
\frac{dI_t}{dt}&=-2\int p_t\,\big\|\nabla^2\rho_t\big\|_F^2\\
&\quad-2\int p_t\,\nabla\rho_t^\top\nabla^2V\,\nabla\rho_t .
\end{aligned}
$$

The first term is never positive. If $\nabla^2V\succeq\alpha I$ then $dI/dt\le-2\alpha I$, so $I_t\le e^{-2\alpha t}I_0$. Since $\mathrm{KL}_t\to0$ and $d\,\mathrm{KL}_t/dt=-I_t$,

$$
\mathrm{KL}_0=\int_0^\infty I_t\,dt\le\frac{I_0}{2\alpha},
$$

which is LSI($\alpha$) for the arbitrary starting law $p_0$. The idea is to differentiate the dissipation itself. The sketch omits the regularity and decay needed to justify the integrations by parts.

The inequality has consequences beyond convergence. Linearising LSI about $\pi$, with $\rho=(1+\epsilon g)\pi$, gives the **Poincaré inequality** $\mathrm{Var}_\pi g\le\alpha^{-1}\int|\nabla g|^2\pi$. LSI also implies sub-Gaussian concentration of Lipschitz functions (Herbst's argument). Hence a heavy-tailed target, such as a Student $t$ posterior, cannot satisfy it for any $\alpha>0$.

For a regular Bayesian posterior with $n$ observations, $V$ has Hessian of order $n$ times the Fisher information near the mode, so locally $\alpha$ is of order $n$ and the condition number is that of the information matrix. Bernstein-von Mises does not by itself give a global constant: remote regions of the likelihood surface still matter.

## The Wasserstein picture

The 2-Wasserstein distance is

$$
W_2^2(\mu,\nu)=\inf_{\gamma}\int|x-y|^2\,d\gamma(x,y),
$$

over couplings $\gamma$ of $\mu$ and $\nu$. Benamou and Brenier showed that it has a dynamic form: the least "kinetic energy" $\int_0^1\!\int|v_t|^2p_t$ over all pairs solving the continuity equation from $\mu$ to $\nu$. This suggests a formal Riemannian geometry (Otto) on densities: a tangent vector $\partial_tp$ is represented by the gradient field $\nabla\psi$ with $\partial_tp=-\nabla\cdot(p\nabla\psi)$, and has squared length $\int p|\nabla\psi|^2$.

In this metric the steepest descent direction of a functional $F$ has velocity

$$
v=-\nabla\frac{\delta F}{\delta p}.
$$

For $F=\mathrm{KL}(\cdot\|\pi)$ the first variation is $\log(p/\pi)+1$, giving exactly the Fokker-Planck velocity. And $dF/dt=-\int p|v|^2=-I$, as found above.

The rigorous version is due to Jordan, Kinderlehrer and Otto (1998). The implicit Euler scheme

$$
p_{k+1}=\arg\min_p\Big\{F(p)+\frac{W_2^2(p,p_k)}{2h}\Big\}
$$

converges, as $h\to0$, to the solution of Fokker-Planck under mild conditions on $V$. It is a proximal point method in the space of measures.

The analogy with finite-dimensional optimisation is precise. Strong convexity of $V$ makes KL **geodesically** $\alpha$-convex in $W_2$. LSI is then the Polyak-Łojasiewicz inequality (squared gradient bounds the suboptimality), which is weaker than convexity but still gives linear convergence. LSI also implies Talagrand's transport inequality (Otto and Villani, 2000),

$$
W_2^2(\rho,\pi)\le\frac2\alpha\,\mathrm{KL}(\rho\|\pi),
$$

so convergence in KL gives convergence in $W_2$.

```derivation
title: The Ornstein-Uhlenbeck case in closed form
---
Take $V=x^2/2$ in one dimension and $p_0=\mathsf N(m,s^2)$. Then $p_t=\mathsf N(m_t,s_t^2)$ with

$$
\begin{aligned}
m_t&=me^{-t},\\
s_t^2&=1+(s^2-1)e^{-2t},
\end{aligned}
$$

and

$$
\mathrm{KL}_t=\tfrac12\big(m_t^2+s_t^2-1-\log s_t^2\big).
$$

The mean term decays exactly as $e^{-2t}$, saturating the bound with $\alpha=1$. The variance term, for $s_t^2$ near 1, behaves like $(s_t^2-1)^2/4$ and decays as $e^{-4t}$.
```

## What the geometry buys

Three remarks connect this to what follows. First, the velocity $-\nabla\log(p_t/\pi)$ splits into a pull towards high density under $\pi$, $\nabla\log\pi$, and a push away from crowding, $-\nabla\log p_t$. In the ODE picture the second term does the work that noise does in the SDE picture. A particle method that estimates $\nabla\log p_t$ from a cloud of particles is therefore a legitimate sampler, with accuracy limited by that estimate.

Second, a different metric on densities gives a different sampler. Preconditioning Langevin by a constant positive definite matrix $M$, with drift $M\nabla\log\pi$ and noise covariance $2M$, keeps $\pi$ invariant and changes which norm measures the gradient. For Gaussian $\pi=\mathsf N(0,\Sigma)$ the choice $M=\Sigma$ makes every direction relax at rate one. The discrete step is then limited by no particular direction.

Third, the choice of KL as the functional is what yields a linear equation. The same Wasserstein recipe applied to $F=\int p\log p$ alone gives the heat equation, and applied to $F=\int Vp$ alone gives the noiseless gradient flow $\dot x=-\nabla V$, which collapses all mass onto minima. Langevin dynamics is exactly the balance of the two, and the balance is at $p\propto e^{-V}$.

## Discretisation and limits

The unadjusted Langevin algorithm is Euler-Maruyama with step $h$. It does not leave $\pi$ invariant. For $\pi=\mathsf N(0,1)$,

$$
x_{k+1}=(1-h)x_k+\sqrt{2h}\,\xi_k
$$

has stationary variance $1/(1-h/2)$. A Metropolis correction removes the bias but needs density ratios, which a learnt score does not directly provide.

```quiz
question: |-
  For the recursion above with $h=0.5$, what is the stationary variance?
options:
  - |-
    $4/3$
  - |-
    $1$
  - |-
    $3/4$
  - |-
    $2$
answer: 0
explain: |-
  Solve $\sigma^2=(1-h)^2\sigma^2+2h$, so $\sigma^2=2h/(2h-h^2)=1/(1-h/2)=4/3$. Discretisation inflates the variance.
```

The lesson for generative modelling is double edged. A learnt score would let us sample by Langevin dynamics, but multimodal data have a terrible LSI constant: the dynamics find modes near where they start and equilibrate their relative weights extremely slowly. Diffusion models avoid relying on mixing at all, by following a *time-dependent* family of distributions from an easy one to the target.

```quiz
question: |-
  Why does the entropy decay proof not apply if $\pi$ is supported on two disjoint intervals, with reflection at the ends?
options:
  - |-
    KL to $\pi$ can increase under reflected diffusion
  - |-
    The Fokker-Planck equation ceases to be linear
  - |-
    Zero Fisher information no longer forces $\rho=\pi$, so no LSI can hold
  - |-
    The score is not defined inside either interval
answer: 2
explain: |-
  Any $\rho$ proportional to $\pi$ on each interval, with the wrong total masses, has $I=0$ but positive KL. So no finite constant satisfies the inequality, and mass never moves between the pieces.
```

## Summary of the logical chain

It is worth separating what needs which assumption. The Fokker-Planck equation needs only enough regularity for the SDE to be well posed. The identity $d\,\mathrm{KL}_t/dt=-I_t$ adds integrability and decay. A rate needs a functional inequality about $\pi$ alone, not about the starting law or the path. Convexity of $V$ is one sufficient condition for that inequality, convenient and far from necessary: a bounded ripple added to a quadratic potential destroys convexity but keeps a finite, if worse, constant. And nothing in the continuous time theory accounts for the step size, whose analysis needs smoothness of $\nabla V$ as well. In particular, a rate in $t$ is not yet a computational cost, which is the rate divided into the number of gradient evaluations the chosen discretisation can afford per unit time.

```card
title: Fokker-Planck is gradient descent
body: |-
  Langevin dynamics is steepest descent of $\mathrm{KL}(p\|\pi)$ in the Wasserstein metric. A log-Sobolev inequality plays the role of the Polyak-Łojasiewicz condition, giving $\mathrm{KL}_t\le e^{-2\alpha t}\mathrm{KL}_0$.
```
