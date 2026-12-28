---
title: "Bayesian neural networks"
summary: "Placing priors on network weights gives a posterior that is strange in weight space and only interpretable through the functions it induces."
minutes: 14
---
A feed-forward **network** with one **hidden layer** of $H$ **units** is

$$
f_\theta(x)=\sum_{h=1}^{H} v_h\,\psi(w_h^Tx+b_h),
$$

where $\psi$ is a fixed **activation**, commonly $\tanh$ or the rectifier (**ReLU**) $\psi(a)=\max(a,0)$. Deep networks iterate the construction. A Bayesian neural network puts a prior on $\theta=(v,w,b)$ and predicts with $p(y^*\mid x^*,D)=\int p(y^*\mid f_\theta(x^*))\,p(\theta\mid D)\,d\theta$. It is nonlinear regression, but with $p$ often far exceeding $n$ and with no meaning attached to any single coordinate.

## Priors on functions

The prior that matters is the one induced on $f$. Give $(w_h,b_h)$ iid priors and $v_h\sim N(0,\sigma_v^2/H)$ independently. Then $f(x)$ is a normalised sum of iid terms, and if $\psi$ has finite second moment under the prior, the multivariate CLT gives convergence of finite-dimensional distributions to a Gaussian process with covariance

$$
k(x,x')=\sigma_v^2\,E\big[\psi(w^Tx+b)\,\psi(w^Tx'+b)\big].
$$

This is Neal's (1996) observation, since extended to deep architectures. The limit is illuminating and also a warning: in it the hidden features are fixed in law and do not adapt to data, so it is kernel regression. Whatever makes finite networks learn representations is lost.

**Weight decay**, adding $\frac{\gamma}{2}\|\theta\|^2$ to the training loss, gives the MAP estimate under a $N(0,\gamma^{-1}I)$ prior when the loss is the summed negative log-likelihood. The analogy has limits. MAP is a mode of a density and moves under reparameterisation. Some optimisers apply decay as a shrinkage step separate from the gradient update, which is then no longer the minimiser of that penalised loss. And an isotropic prior on weights says something complicated, and architecture-dependent, about functions.

## Symmetries

Permuting hidden units leaves $f_\theta$ unchanged, giving $H!$ copies per layer. For $\tanh$, flipping the signs of $(w_h,b_h,v_h)$ does the same. For ReLU there is a continuous symmetry, since for any $c>0$

$$
c^{-1}v\,\psi(c\,(w^Tx+b))=v\,\psi(w^Tx+b).
$$

The likelihood is exactly constant along these orbits; only the prior discriminates within them. With an exchangeable prior, the posterior is invariant under permutations, so every hidden unit in a layer has the *same* marginal posterior. A posterior mean of $w_1$ is meaningless, convergence diagnostics on weights report failure even when predictive draws mix well, and a mean-field Gaussian selects one labelling while also ignoring the strong dependence along scaling ridges. Inference about $\theta$ is usually the wrong target; inference about $f$ is what one wants.

## Laplace with generalised Gauss-Newton

Expand the log posterior about a mode $\hat\theta$ to get $N(\hat\theta,H^{-1})$. Write $J_i=\partial f_\theta(x_i)/\partial\theta$ and $\Lambda_i=-\nabla_f^2\log p(y_i\mid f)$, both at $\hat\theta$, with prior precision $\gamma I$. The exact Hessian of the negative log posterior is

$$
\begin{aligned}
H_{\rm exact}={}&\textstyle\sum_i J_i^T\Lambda_iJ_i+\gamma I\\
&+\textstyle\sum_{i,c} r_{ic}\,\nabla_\theta^2 f_c(x_i),
\end{aligned}
$$

with $r_{ic}=-\partial\log p(y_i\mid f)/\partial f_c$. The **generalised Gauss-Newton** (GGN) matrix drops the last sum. It is positive definite when the log-likelihood is concave in $f$, and equals the Fisher information plus prior precision for exponential families in their natural parameter.

There is a cleaner interpretation. Linearise the network,

$$
f_{\rm lin}(x)=f_{\hat\theta}(x)+J(x)(\theta-\hat\theta).
$$

This is a generalised linear model with features $J(x)$, and the GGN matrix is the precision of its Laplace approximation at $\hat\theta$. It is therefore coherent to predict with the linearised model, giving $f(x^*)\sim N(f_{\hat\theta}(x^*),J_*H^{-1}J_*^T)$, rather than pushing Gaussian weight samples through the nonlinear network, which can leave the region where the approximation holds (Immer, Korzepa and Bauer, 2021). For large $p$ one uses block Kronecker-factored approximations to $H$ (Ritter, Botev and Barber, 2018) or treats only the last layer as random.

## Deep ensembles

Train $M$ networks from independent random initialisations and average their predictive distributions (Lakshminarayanan, Pritzel and Blundell, 2017). Empirically this is a strong baseline for predictive accuracy and calibration. It is not, as stated, a posterior approximation: each mode receives weight $1/M$ according to how often the optimiser finds it, not according to its posterior mass, and within-mode spread is absent. Wilson and Izmailov (2020) argue it is nevertheless a reasonable approximation to the model average, since diverse modes matter more for the integral than local spread.

In the linear Gaussian model there is an exact version. Perturbing both the data and the prior mean before optimising yields exact posterior draws.

```derivation
title: Randomise-then-optimise is exact for linear regression
---
Let $y=X\theta+e$ with $e\sim N(0,\sigma^2I)$ and prior $\theta\sim N(0,\tau^2I)$. Draw $\eta\sim N(0,\sigma^2I)$, $\theta_0\sim N(0,\tau^2I)$ and minimise

$$
\frac{\|y+\eta-X\theta\|^2}{\sigma^2}+\frac{\|\theta-\theta_0\|^2}{\tau^2}.
$$

With $P=X^TX/\sigma^2+I/\tau^2$ the solution is $P^{-1}\big(X^T(y+\eta)/\sigma^2+\theta_0/\tau^2\big)$. Its mean is the posterior mean and its covariance is $P^{-1}PP^{-1}=P^{-1}$.
```

Without the perturbations, every member of a linear ensemble with a strictly convex loss is identical. Ensemble diversity in deep learning comes from non-convexity, and from non-identified directions that optimisation never moves.

## Uncertainty away from the data

One reason to want a posterior is that predictions should become uncertain far from observed inputs. Whether they do is a property of the prior and the approximation, not of Bayes as such. A ReLU network is piecewise linear, so along a generic ray it is eventually affine, and a plug-in classifier built on it becomes arbitrarily confident as $\|x\|$ grows (Hein, Andriushchenko and Bitterwolf, 2019). In the linearised Laplace model the variance $J_*H^{-1}J_*^T$ also grows with $\|x\|$, which competes with the growth of the mean, so confidence stays away from one instead of saturating (Kristiadi, Hein and Hennig, 2020). A stationary GP, by contrast, reverts to the prior. Network kernels are generally not stationary, and "far from the data" in input space has no automatic meaning for them.

The same Gaussian approximation yields an evidence estimate (MacKay, 1992),

$$
\begin{aligned}
\log p(D)\approx{}&\log p(D\mid\hat\theta)+\log p(\hat\theta)\\
&+\tfrac p2\log2\pi-\tfrac12\log\det H,
\end{aligned}
$$

used to tune $\gamma$ and noise levels without held-out data. It is type-II maximum likelihood applied to the linearised model. Treat it with care: the regularity behind Laplace's method does not hold in these networks, a theme of the final lecture.

## The cold posterior effect

Define $p_T(\theta\mid D)\propto\exp(-U(\theta)/T)$ with $U=-\log p(D\mid\theta)-\log p(\theta)$. Bayes is $T=1$. Wenzel et al. (2020) reported that in several deep learning settings predictive performance improved markedly for $T<1$. This is an empirical finding, not a theorem, and its causes are mixed:

- **Data augmentation** (training on randomly transformed copies) yields an objective that is not a genuine likelihood. Izmailov et al. (2021), using expensive full-batch HMC, found no cold posterior effect without it.
- **Curation**: benchmark labels kept only when annotators agree are less noisy than the usual categorical likelihood assumes (Aitchison, 2021).
- **Prior misspecification**: isotropic Gaussian priors may be poor (Fortuin et al., 2022).

More generally, under misspecification the Bayesian posterior need not be predictively optimal. Grünwald and van Ommen (2017) exhibit linear regression with misspecified noise where standard Bayes behaves badly and raising the likelihood to a power $\eta<1$ repairs it. Note the direction: that is *warming*. Misspecification alone does not say which way to temper. Cooling helps when the assumed model is less certain than the data warrant.

## What to compare

No method here comes with a guarantee of approximating the exact posterior in a realistic network, and the exact posterior is itself only as good as the prior and likelihood. It is therefore sensible to judge the predictive distribution directly: held-out log score, calibration, and behaviour on inputs drawn from a shifted distribution. Good performance on these does not show that the approximation is close to the posterior, and closeness to the posterior does not ensure good performance. The two questions should be kept apart.

```card
title: Every hidden unit has the same posterior
body: With an exchangeable prior, permutation symmetry forces all hidden units in a layer to share one marginal posterior, so posterior means of individual weights tell you nothing.
```

```quiz
question: |-
  Under a $N(0,I)$ prior on all parameters of a one-hidden-layer $\tanh$ network, what is the posterior mean of an output weight $v_1$?
options:
  - The MAP value of $v_1$
  - Zero
  - It depends on the initialisation of the optimiser
  - The least-squares coefficient of unit 1
answer: 1
explain: |-
  The sign flip preserves both likelihood and prior and maps $v_1$ to $-v_1$, so the marginal is symmetric about zero. It may still be strongly bimodal.
```

```quiz
question: |-
  When is dropping the second-order term in the Hessian exact at a given $\hat\theta$?
options:
  - Whenever the prior is Gaussian
  - Whenever the likelihood is in an exponential family
  - When $n$ exceeds the number of parameters
  - When the network output is linear in $\theta$
answer: 3
explain: |-
  Then $\nabla^2_\theta f=0$ identically. Vanishing residuals would also do it, but the other conditions listed do not.
```

```quiz
question: |-
  In the infinite-width Gaussian process limit with the scaling above, what happens to learned features?
options:
  - Hidden features are effectively fixed, giving kernel regression
  - They become sparse, giving a lasso-type prior
  - They become identifiable, removing all symmetry
  - They adapt without limit, giving zero training error for any prior
answer: 0
explain: |-
  Each unit has vanishing influence, so the data do not shift the law of its features. The posterior is that of GP regression with a fixed kernel.
```
