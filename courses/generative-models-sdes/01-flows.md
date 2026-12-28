---
title: "Normalising flows and continuous flows"
summary: "Build a density by pushing a simple one through an invertible map, then let the map become the flow of an ODE."
minutes: 14
---

## The problem

You have samples $x_1,\dots,x_n$ from an unknown density on $\mathbb R^d$, with $d$ perhaps in the thousands (an image is a vector of pixel values). You want both to evaluate a fitted density and to draw new samples. Classical choices strain here: kernel density estimates degrade exponentially in $d$, and a general unnormalised model $e^{-E_\theta(x)}/Z_\theta$ has an intractable $Z_\theta$.

This course studies one family of answers: represent the distribution as the image of a simple one, usually $\mathsf N(0,I)$, under a transformation learnt from data. "Learnt" means that the transformation is parameterised by a **neural network**: a composition of affine maps and fixed elementwise nonlinearities, whose matrices and offsets (the **weights**, $\theta$) are fitted by stochastic gradient methods. Fitting is called **training**, and the function being minimised is the **loss**. For most of the theory you may treat a network as a very flexible, differentiable regression function.

## Change of variables

Let $Z\sim p_Z$ and $X=T_\theta(Z)$ with $T_\theta:\mathbb R^d\to\mathbb R^d$ a $C^1$ diffeomorphism. Then

$$
\begin{aligned}
\log p_\theta(x)&=\log p_Z\big(T_\theta^{-1}x\big)\\
&\quad+\log\big|\det\nabla T_\theta^{-1}(x)\big|.
\end{aligned}
$$

This is a **normalising flow**. The likelihood is exact, so training is ordinary maximum likelihood, which in the population limit minimises $\mathrm{KL}(p_{\text{data}}\,\|\,p_\theta)$. No normalising constant appears because mass is conserved by construction.

The cost is in the constraints. $T_\theta$ must be invertible, and a general $d\times d$ determinant costs $O(d^3)$. The standard remedy is to compose simple maps with **triangular** Jacobians. A coupling layer splits $z=(z_a,z_b)$ and sets

$$
\begin{aligned}
x_a&=z_a,\\
x_b&=z_b\odot e^{s(z_a)}+m(z_a),
\end{aligned}
$$

where $s,m$ are arbitrary networks and $\odot$ is the elementwise product. The inverse is explicit and the log determinant is $\sum_j s_j(z_a)$. Neither $s$ nor $m$ ever needs inverting (Dinh and co-authors, NICE 2015 and Real NVP 2017).

Triangular maps are less restrictive than they look. The **Knothe-Rosenblatt** map sends $z_1$ to $x_1$ by matching CDFs, then $z_2$ to $x_2$ by matching conditional CDFs given what came before, and so on. For nicely behaved densities it transports any one to any other. The difficulty is approximation with finitely many layers, not existence.

```quiz
question: |-
  In the coupling layer, what goes wrong if $s$ and $m$ are allowed to depend on $z_b$ as well as $z_a$?
options:
  - |-
    The pushforward no longer integrates to one, even when the map is a diffeomorphism
  - |-
    The Jacobian block is no longer diagonal and the inverse is no longer explicit
  - |-
    The map stops being differentiable
  - |-
    Nothing, since the determinant of a block triangular matrix ignores all other blocks
answer: 1
explain: |-
  The block $\partial x_b/\partial z_b$ would acquire derivatives of $s$ and $m$, so its determinant is no longer a cheap product, and inverting requires solving a nonlinear equation in $z_b$. A diffeomorphism would still give a normalised density.
```

## A linear flow, to fix ideas

Take $T(z)=\mu+Lz$ with $L$ lower triangular and positive diagonal. Then $p_\theta=\mathsf N(\mu,LL^\top)$, the log determinant is $\sum_j\log L_{jj}$, and maximum likelihood returns the sample mean and the Cholesky factor of the sample covariance. A coupling layer is the nonlinear extension: location and scale of one block are arbitrary functions of the other.

Stacking layers, alternating which block is held fixed, gives $T=T_K\circ\cdots\circ T_1$. Log determinants add, by the chain rule. An **autoregressive** flow takes the splitting to its limit: coordinate $j$ is shifted and scaled by functions of coordinates $1,\dots,j-1$. One direction of the map can then be evaluated for all coordinates in parallel, while the other must be computed one coordinate at a time. So one chooses in advance whether density evaluation (used in training) or sampling should be fast.

Two practical ML terms matter here. The **architecture** is the choice of which functions the composition can express: number of layers, their sizes, how they are wired. **Overfitting** is assigning high density to the training points at the expense of new ones, and it is diagnosed, as in any predictive model, by the log likelihood of held-out data. An exact likelihood makes that diagnostic available, which many other generative models lack. It is not, however, a reliable guide to sample quality in high dimensions: a model can score well on average log density and still draw poor samples.

## Continuous flows

Instead of composing finitely many layers, let a velocity field $v_\theta(x,t)$ define

$$
\frac{dx_t}{dt}=v_\theta(x_t,t),\qquad x_0\sim p_0 .
$$

Assume $v$ is continuous in $t$ and globally Lipschitz in $x$, uniformly in $t\in[0,1]$. Picard-Lindelöf then gives a unique flow map $\phi_t$ which is invertible, its inverse being the ODE run backwards. Invertibility is free: the network $v_\theta$ can have any architecture that is suitably smooth.

**Continuity equation.** The law $p_t$ of $x_t$ satisfies, weakly,

$$
\partial_t p_t+\nabla\cdot(p_t v_t)=0 .
$$

To see it, take a smooth compactly supported $\varphi$:

$$
\begin{aligned}
\frac{d}{dt}\mathbb E\,\varphi(x_t)
&=\mathbb E\,[\nabla\varphi(x_t)\cdot v_t(x_t)]\\
&=\int \nabla\varphi\cdot v_t\,p_t\,dx\\
&=-\int\varphi\,\nabla\cdot(p_tv_t)\,dx,
\end{aligned}
$$

and the left side is $\int\varphi\,\partial_tp_t\,dx$. This three-line argument recurs in every later lesson: to identify the law of a process, differentiate the expectation of a test function.

**Instantaneous change of variables.** Along a trajectory, for smooth positive $p_t$,

$$
\begin{aligned}
\frac{d}{dt}\log p_t(x_t)
&=\partial_t\log p_t+v_t\cdot\nabla\log p_t\\
&=-\nabla\cdot v_t(x_t).
\end{aligned}
$$

The second line follows by expanding the continuity equation: $\partial_tp=-v\cdot\nabla p-p\,\nabla\cdot v$. So the log determinant has become the time integral of a **trace**.

```derivation
title: The same identity from Jacobi's formula
---
Let $J_t=\nabla\phi_t(x_0)$. Differentiating the ODE in $x_0$ gives

$$
\dot J_t=\nabla v_t(x_t)\,J_t,\qquad J_0=I.
$$

Jacobi's formula, $\frac d{dt}\log\det J_t=\mathrm{tr}(J_t^{-1}\dot J_t)$, gives $\mathrm{tr}\,\nabla v_t(x_t)=\nabla\cdot v_t(x_t)$. This also shows $\det J_t>0$ for all $t$: flows preserve orientation. Then $\log p_t(x_t)=\log p_0(x_0)-\log\det J_t$. This version needs only $v\in C^1$ in $x$ and no smoothness of $p_t$ beyond that of $p_0$.
```

This is the **continuous normalising flow** of Chen, Rubanova, Bettencourt and Duvenaud (2018). The divergence of a network still costs about $d$ derivative passes, but Hutchinson's identity

$$
\mathrm{tr}\,A=\mathbb E\,[\varepsilon^\top A\,\varepsilon],
\qquad \mathbb E\,\varepsilon\varepsilon^\top=I
$$

gives an unbiased estimate with one vector-Jacobian product per draw (Grathwohl and co-authors, FFJORD, 2019). Because $\log p$ is linear in the trace, the log likelihood estimate is unbiased too; $\hat p=\exp(\widehat{\log p})$ is not.

A check by hand: in one dimension take $v=ax$ and $p_0=\mathsf N(0,1)$. Then $x_t=e^{at}x_0$, $p_t=\mathsf N(0,e^{2at})$, and $\log p_t(x_t)=\log p_0(x_0)-at$, as the formula says.

```quiz
question: |-
  A velocity field on $\mathbb R^d$ has $\nabla\cdot v=0$ everywhere. Starting from $\mathsf N(0,I)$, which statement must hold?
options:
  - |-
    The density at each fixed point $x$ never changes
  - |-
    The law remains $\mathsf N(0,I)$ because no probability is created
  - |-
    The density carried along each trajectory is constant, though the law may change shape
  - |-
    The flow must be a rigid rotation
answer: 2
explain: |-
  $d\log p_t(x_t)/dt=0$ is a statement along trajectories. A shear $v=(x_2,0)$ is divergence free, preserves volume, and turns an isotropic Gaussian into a correlated one. It is not a rotation, and densities at fixed points change.
```

## Training a continuous flow

For each data point $x$, maximum likelihood integrates backwards from $t=1$ to $t=0$, jointly for the position and the accumulated divergence:

$$
\log p_1(x)=\log p_0(x_0)-\int_0^1\nabla\cdot v_\theta(x_t,t)\,dt .
$$

The gradient in $\theta$ can be obtained from a second, adjoint ODE, the continuous form of the chain rule, which is Pontryagin's costate equation from optimal control. This avoids storing the intermediate states, at the price of numerical error when the reversed trajectory drifts from the forward one. The alternative is to differentiate through the solver's own steps, which is exact for the discretised model but uses more memory.

Nothing in the likelihood penalises a velocity field that is hard to integrate. As training proceeds the solver typically needs more and more function evaluations, so the cost of the model is not fixed by its architecture. Penalties on $\int\mathbb E|v|^2$ push towards transport-like paths and reduce this.

## Interpretation and limits

Think of $v_\theta$ as a nonparametric reparameterisation of the data. Weight decay (penalising $\|\theta\|^2$) is formally a Gaussian prior on the weights, but be careful: $\theta\mapsto p_\theta$ is massively non-identifiable, the induced prior on densities depends on the architecture and is hard to describe, and the fitted model is usually a single point from a non-convex optimisation, not a posterior summary.

Three limitations motivate the rest of the course.

1. **Cost.** Maximum likelihood requires solving an ODE for every data point at every gradient step. Lessons 3 to 6 replace this with regression losses that need no simulation.
2. **Non-uniqueness.** Infinitely many velocity fields produce the same path $p_t$: add any $w$ with $\nabla\cdot(p_tw)=0$. Likelihood does not choose among them, although numerical cost very much depends on the choice. Optimal transport supplies one principled choice.
3. **Topology.** A diffeomorphism cannot turn a connected support into a disconnected one. It can only approximate this by stretching a thin bridge very hard, which forces a large Lipschitz constant and a stiff ODE. Noise, introduced next, gets round this.

```quiz
question: |-
  A smooth invertible $T:\mathbb R\to\mathbb R$ pushes $\mathsf N(0,1)$ to an equal mixture of $\mathsf N(\pm\mu,1)$. As $\mu\to\infty$, what happens to $\max_z T'(z)$?
options:
  - It stays bounded, since each component has unit variance
  - It tends to zero, since mass concentrates at two points
  - It is unaffected, since $T$ is monotone
  - It grows without bound, since a small region near $z=0$ must span the gap
answer: 3
explain: |-
  Monotonicity gives $T'(z)=p_Z(z)/p_X(T(z))$. At $z=0$ we have $T(0)=0$ by symmetry, where $p_X$ is of order $e^{-\mu^2/2}$, so $T'(0)$ is of order $e^{\mu^2/2}$.
```

```card
title: A determinant becomes a divergence
body: |-
  Along the flow of $\dot x=v(x,t)$, the log density obeys $d\log p_t(x_t)/dt=-\nabla\cdot v$. A $d\times d$ log determinant turns into an integral of a trace, which one random probe vector estimates without bias.
```
