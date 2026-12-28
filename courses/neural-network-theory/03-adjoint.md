---
title: Backpropagation is the adjoint method
summary: Reverse-mode differentiation computes a full gradient for a constant multiple of the cost of one evaluation.
minutes: 13
---
## The computational problem

Training needs $\nabla_\theta\ell$ for a scalar loss $\ell$ and $\theta$ with perhaps billions of components. Finite differences would cost one evaluation per component. **Backpropagation** costs about as much as a few evaluations in total. It is the adjoint method, which you may have met in optimal control or PDE-constrained optimisation, applied to a discrete recursion.

## Derivation by Lagrange multipliers

Write a network as a recursion of **layers**

$$
h_\ell=\phi_\ell(h_{\ell-1},\theta_\ell),\quad \ell=1,\dots,L,
$$

with $h_0=x$ and loss $\ell(h_L)$. The vectors $h_\ell$ are called **activations**. Treat the recursion as a set of constraints:

$$
\begin{aligned}
\mathcal L={}&\ell(h_L)\\
&+\sum_{\ell=1}^L\lambda_\ell^\top\big[\phi_\ell(h_{\ell-1},\theta_\ell)-h_\ell\big].
\end{aligned}
$$

On the constraint surface $\mathcal L$ equals the loss for any multipliers. So choose them to make $\mathcal L$ stationary in every $h_\ell$, and then we may ignore how $h_\ell$ depends on $\theta$. Differentiating in $h_L$ gives $\lambda_L=\nabla\ell(h_L)$. Differentiating in $h_\ell$ for $\ell<L$ gives

$$
\lambda_\ell=\Big(\frac{\partial\phi_{\ell+1}}{\partial h_\ell}\Big)^{\!\top}\lambda_{\ell+1}.
$$

Then the gradient in the parameters is

$$
\nabla_{\theta_\ell}\ell=\Big(\frac{\partial\phi_\ell}{\partial\theta_\ell}\Big)^{\!\top}\lambda_\ell .
$$

So: a **forward pass** computes and stores every $h_\ell$; a **backward pass** runs a linear recursion for the adjoints from the output to the input.

## The MLP case

Take $z_\ell=W_\ell h_{\ell-1}+b_\ell$ and $h_\ell=\varphi(z_\ell)$, with $\varphi$ applied componentwise. Put $\delta_\ell=\partial\ell/\partial z_\ell$. Then

$$
\begin{aligned}
\delta_\ell&=\varphi'(z_\ell)\odot\big(W_{\ell+1}^\top\delta_{\ell+1}\big),\\
\nabla_{W_\ell}\ell&=\delta_\ell\,h_{\ell-1}^\top,\qquad\nabla_{b_\ell}\ell=\delta_\ell,
\end{aligned}
$$

where $\odot$ is the componentwise product. The weight gradient is an outer product of what arrived from below (activation) and what came back from above (error signal).

For classification one usually ends with the **softmax** map $p_k\propto e^{z_k}$ and the **cross-entropy** loss $-\sum_k y_k\log p_k$, which is just the multinomial GLM log-likelihood with canonical link. The last adjoint is then $\delta_L=p-y$, the score residual you would expect. Backpropagation carries that residual through the chain rule.

For ReLU, $\varphi'$ does not exist at zero. Software picks a value such as 0. This is harmless in practice for generic parameters, though on non-smooth compositions automatic differentiation can return something that is not a subgradient at exceptional points.

## Counting the cost

For one dense layer with $n_{\rm in}$ inputs and $n_{\rm out}$ outputs, the forward pass needs about $n_{\rm in}n_{\rm out}$ multiply-adds. The backward pass needs the same again to form $W^\top\delta$, and the same again for the outer product $\delta h^\top$. So a gradient costs about three forward passes. On a mini-batch of $B$ observations the activations form an $n_{\rm in}\times B$ matrix and the same operations become matrix products, which is why the computation suits parallel hardware.

Automatic differentiation is neither symbolic differentiation nor finite differencing. It applies the chain rule to the numerical values flowing through a program, and is exact up to rounding.

## Why the order matters

The derivative of the loss is a product of Jacobian matrices,

$$
\nabla_x\ell^\top=\nabla\ell(h_L)^\top J_L J_{L-1}\cdots J_1 .
$$

Matrix multiplication is associative, but the costs differ. Starting from the left, every operation is a **vector-Jacobian product**. This is **reverse mode**: one sweep per scalar output, giving derivatives with respect to all inputs and parameters. Starting from the right is **forward mode**: Jacobian-vector products, one sweep per input direction. For $f:\mathbb R^p\to\mathbb R^q$, forward mode needs $p$ sweeps for the Jacobian and reverse mode needs $q$. Training has $q=1$.

**Theorem** (Baur and Strassen, 1983, for arithmetic circuits). If a rational function can be evaluated with $T$ operations, the function together with its whole gradient can be evaluated with at most a small constant times $T$ (5 in their counting), independently of the number of variables.

The price is memory: the backward pass needs the forward activations. **Checkpointing** stores only some of them and recomputes the rest. Keeping every $\sqrt L$th layer reduces activation memory to order $\sqrt L$ layers at the cost of roughly one extra forward pass.

```derivation
title: Hessian-vector products at gradient cost
---
For a direction $v$, define the scalar $s(\theta)=v^\top\nabla\ell(\theta)$. Then $\nabla s=H v$, where $H$ is the Hessian.

The gradient is itself a computation of cost $O(T)$, so $s$ costs $O(T)$, and by the Baur and Strassen result so does $\nabla s$. Hence $Hv$ costs $O(T)$ without ever forming the $p\times p$ matrix (Pearlmutter, 1994).

Combined with Lanczos iteration this is how the largest Hessian eigenvalues of large networks are estimated, which matters for lesson 5.
```

## The continuous-time version

If layers have the **residual** form $h_{\ell}=h_{\ell-1}+\epsilon f(h_{\ell-1},\theta_\ell)$, the depth limit $\epsilon\to0$ is an ODE $\dot h=f(h,\theta(t))$ on $[0,T]$: a "neural ODE" (Chen, Rubanova, Bettencourt and Duvenaud, 2018). The adjoint recursion becomes

$$
\dot a=-\Big(\frac{\partial f}{\partial h}\Big)^{\!\top}a,\qquad a(T)=\nabla\ell(h(T)),
$$

integrated backwards, and the functional derivative of the loss is

$$
\frac{\delta\ell}{\delta\theta(t)}=\Big(\frac{\partial f}{\partial\theta}\Big)^{\!\top}a(t).
$$

This is Pontryagin's costate equation. Two cautions. To save memory one can re-solve $h$ backwards alongside $a$, but reversing a contracting flow is unstable, so the reconstruction can drift badly. And differentiating the discretised solver (discretise then optimise) need not agree with discretising the adjoint ODE (optimise then discretise). Only the former is the exact gradient of the number you computed.

## Implicit layers

Suppose an output is defined by a fixed point, $h=\phi(h,\theta)$, with $J=\partial\phi/\partial h$ and $I-J$ invertible there. Implicit differentiation gives

$$
\begin{aligned}
(I-J^\top)\lambda&=\nabla\ell(h),\\
\nabla_\theta\ell&=\Big(\frac{\partial\phi}{\partial\theta}\Big)^{\!\top}\lambda .
\end{aligned}
$$

One linear solve replaces the backward recursion, and its cost does not depend on how many iterations found $h$. This is the same adjoint trick used for steady-state PDE constraints, and for differentiating a maximum likelihood estimate with respect to a hyperparameter. It underlies "deep equilibrium" models (Bai, Kolter and Koltun, 2019) and many bilevel optimisation problems.

## A statistical cousin

In a hidden Markov model, differentiate the log of the forward algorithm's likelihood by reverse mode. The adjoint recursion is, up to scaling, the backward algorithm, and the derivatives with respect to the log emission terms are the posterior state probabilities (Eisner, 2016, makes this point for inside-outside and forward-backward). Smoothing and backpropagation are the same linear-adjoint idea.

## Shared weights and structured layers

Nothing above requires each layer to have its own parameters. If the same $\theta$ appears at every step, the chain rule simply adds the contributions:

$$
\nabla_\theta\ell=\sum_{\ell=1}^L\Big(\frac{\partial\phi_\ell}{\partial\theta}\Big)^{\!\top}\lambda_\ell .
$$

This covers **recurrent** networks, which apply one map repeatedly along a sequence (there the method is called backpropagation through time), and **convolutional** layers, where one small filter is applied at every position of an image. Sharing is a hard equality constraint on the weights, the analogue of assuming stationarity in a time-series or spatial model: it cuts the parameter count and builds in a symmetry.

The recursion also never assumes a chain. Any directed acyclic graph of operations works: visit nodes in reverse topological order and, where a value feeds several later operations, add their adjoints. Software records this graph as the forward pass runs. That is all an automatic differentiation library fundamentally does, plus a table of vector-Jacobian products for the primitive operations. Each primitive needs only its own local rule, never an explicit Jacobian matrix, which for a layer of modest size would already be far too large to store.

## The warning hidden in the product

The adjoint satisfies $\delta_1=D_1W_2^\top D_2\cdots W_L^\top\delta_L$ with $D_\ell=\mathrm{diag}\,\varphi'(z_\ell)$. A long product of matrices typically grows or shrinks exponentially in $L$: the **exploding** and **vanishing gradient** problems. Computing the gradient exactly is easy; making it informative at depth is a question about random matrix products, taken up next.

```quiz
question: |-
  You want the full Jacobian of $f:\mathbb R^{3}\to\mathbb R^{10000}$. Which mode is cheaper in sweeps?
options:
  - Reverse mode, since it is always cheaper
  - Forward mode, needing 3 sweeps
  - They cost the same by associativity
  - Forward mode, needing 10000 sweeps
answer: 1
explain: |-
  Forward mode costs one sweep per input direction. Reverse mode would need one per output. Associativity guarantees equal answers, not equal cost.
```

```quiz
question: |-
  In the Lagrangian derivation, why may we ignore the dependence of $h_\ell$ on $\theta$ when differentiating $\mathcal L$?
options:
  - The activations do not depend on the parameters
  - The multipliers are all zero at the optimum
  - The multipliers were chosen so that $\partial\mathcal L/\partial h_\ell=0$
  - The layers are assumed to be linear
answer: 2
explain: |-
  The total derivative is the partial in $\theta$ plus $\partial\mathcal L/\partial h$ times $\partial h/\partial\theta$, and the latter term is killed by the choice of $\lambda$.
```

```quiz
question: |-
  One scalar chain has $h_\ell=w\,h_{\ell-1}$ with $L=50$ and $w=1.2$. Roughly how large is $\partial h_L/\partial h_0$?
options:
  - About 60
  - About 1.2
  - About 61
  - About 9100
answer: 3
explain: |-
  It is $1.2^{50}=e^{50\log1.2}\approx e^{9.12}\approx 9100$. A modest per-layer gain compounds geometrically.
```

```card
title: A gradient for the price of a few function calls
body: |-
  Reverse-mode differentiation computes all partial derivatives of a scalar for a small constant times the cost of evaluating it, however many variables there are. In an HMM it rediscovers the backward algorithm.
```
