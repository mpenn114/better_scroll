---
title: "Singular learning theory"
summary: "When Fisher information degenerates, the effective dimension in the marginal likelihood is an algebraic-geometric invariant rather than half the parameter count."
minutes: 15
---
Laplace's method, BIC and asymptotic normality assume an identifiable optimum with non-degenerate Fisher information. Mixtures with a redundant component, reduced-rank regression, hidden Markov models and neural networks all violate this on sets containing the truth. If $v=0$ in $v\tanh(wx)$, then $w$ is free. Watanabe's **singular learning theory** gives the correct asymptotics.

## Setting

Data are iid from $q$, the model is $p(x\mid w)$ with $w$ in compact $W\subset\mathbb R^d$, and $\varphi$ is the prior. Let

$$
K(w)=\mathrm{KL}(q\,\|\,p(\cdot\mid w)),
\quad
W_0=\{K=0\}.
$$

Assume **realisability** ($W_0$ non-empty), analyticity of the log density ratio in $w$ in a suitable function-space sense, $W$ cut out by analytic inequalities, and a prior that is smooth and positive near the relevant points. A model is **regular** if $W_0$ is a single point with positive definite Fisher information, and **singular** otherwise. In singular models $W_0$ can be a variety with crossings and cusps, and no quadratic approximation exists.

## The learning coefficient

Define the zeta function

$$
\zeta(z)=\int_W K(w)^z\,\varphi(w)\,dw .
$$

It is holomorphic for $\mathrm{Re}\,z>0$ and extends meromorphically with negative rational poles. This follows from Hironaka's resolution of singularities: there is a change of variables $w=g(u)$ after which, locally, $K$ is a monomial $u^{2k}$ and the Jacobian times prior is a monomial times a positive factor. The integral then factorises into one-dimensional ones.

Let $-\lambda$ be the largest pole and $m$ its order. $\lambda$ is the **real log canonical threshold** (RLCT), $m$ its multiplicity. Equivalently, the prior volume of near-optimal parameters satisfies

$$
\varphi\{K<\epsilon\}\sim c\,\epsilon^{\lambda}(-\log\epsilon)^{m-1}.
$$

So $2\lambda$ behaves like a dimension: how fast volume shrinks as one demands better fit. In a regular model the set is an ellipsoid of radius $\sqrt\epsilon$, giving $\lambda=d/2$, $m=1$. In realisable models with prior positive at a true parameter, $\lambda\le d/2$.

## Free energy

Let $F_n=-\log\int\prod_i p(x_i\mid w)\,\varphi(w)\,dw$ and $L_n(w)=-\frac1n\sum_i\log p(x_i\mid w)$.

**Theorem (Watanabe).** Under the conditions above, for $w_0\in W_0$,

$$
\begin{aligned}
F_n={}&nL_n(w_0)+\lambda\log n\\
&-(m-1)\log\log n+O_p(1).
\end{aligned}
$$

BIC is the regular special case $\lambda=d/2$. In singular models BIC, evaluated at the maximised likelihood, penalises $\frac d2\log n$ and so typically penalises too heavily; it is not an approximation to the marginal likelihood there. The $O_p(1)$ term is a non-degenerate random variable, so it does not vanish.

## Reading $\lambda$ off a normal form

Suppose that in local coordinates on the positive orthant, after resolution,

$$
K=\prod_j u_j^{2k_j},
\quad
\text{weight}\ \propto\prod_j u_j^{h_j},
$$

where the weight is the prior times the Jacobian. The local zeta integral is a product of terms $\int_0^1u^{2k_jz+h_j}du=(2k_jz+h_j+1)^{-1}$. Hence

$$
\lambda=\min_j\frac{h_j+1}{2k_j},
$$

and $m$ is the number of indices attaining the minimum. Globally one takes the smallest $\lambda$ over all charts, and the largest $m$ among those achieving it. The integral is dominated by the worst singularity, the place with most prior volume at fine resolution. Indices with $k_j=0$ do not enter.

A change of coordinates alone can reveal structure. For $K=a^2+b^4$ near the origin, separate the variables: the volume with $a^2+b^4<\epsilon$ is of order $\epsilon^{1/2}\cdot\epsilon^{1/4}$, so $\lambda=3/4$, $m=1$. A flat quartic direction counts for half a quadratic one.

## A worked example

Let $y=abx+\text{noise}$, standard normal noise, $E x^2=1$, truth $y=$ noise, with $a,b$ uniform on $[-1,1]$. Then

$$
K(a,b)=\tfrac12 a^2b^2 .
$$

The zero set is the union of the two axes, crossing at the origin. The Fisher information is

$$
I(a,b)=\begin{pmatrix}b^2&ab\\ab&a^2\end{pmatrix},
$$

of rank at most one everywhere and zero at the origin. Directly,

$$
\zeta(z)=\frac{2^{-z}}{(2z+1)^2}.
$$

There is a double pole at $z=-\tfrac12$, so $\lambda=\tfrac12$ and $m=2$:

$$
F_n=nL_n(w_0)+\tfrac12\log n-\log\log n+O_p(1).
$$

BIC would charge $\log n$.

```derivation
title: Checking the rate without algebraic geometry
---
For $a,b$ uniform on $[-1,1]$, $u=ab$ has density $-\tfrac12\log|u|$ on $(-1,1)$. Replace the log-likelihood ratio by its mean $-nu^2/2$:

$$
Z_n=\int_0^1 e^{-nu^2/2}(-\log u)\,du .
$$

Put $t=\sqrt n\,u$:

$$
Z_n\approx\frac1{\sqrt n}\int_0^\infty e^{-t^2/2}\Big(\tfrac12\log n-\log t\Big)dt,
$$

so $Z_n\sim\sqrt{\pi/8}\;n^{-1/2}\log n$. Taking $-\log$ gives $\tfrac12\log n-\log\log n+O(1)$. The random term $\sqrt n\,u\,\xi_n$, with $\xi_n$ asymptotically standard normal, affects only the $O_p(1)$ part.
```

If instead the truth is $ab=c\ne0$, then $W_0$ is a branch pair of the hyperbola $ab=c$ (provided $|c|<1$). Transverse to it $K$ is quadratic and along it nothing changes, so $\lambda=\tfrac12$, $m=1$. The complexity of a singular model depends on the truth, not only on the model.

The same holds for the one-unit network $y=v\tanh(wx)+$ noise with zero truth, for a non-degenerate bounded covariate, since $E\tanh^2(wx)$ is comparable to $w^2$ on a compact range. So $K$ is comparable to $v^2w^2$, giving $\lambda=\tfrac12$, $m=2$.

This has a consequence for how posteriors move. Split $W$ into regions $W_\alpha$, with best loss $L_\alpha$ and learning coefficient $\lambda_\alpha$. Heuristically each has free energy $nL_\alpha+\lambda_\alpha\log n$, and posterior mass concentrates on the smallest. A simple, slightly inaccurate region can dominate at small $n$ and lose to a complex, accurate one later: a Bayesian phase transition, driven by the accuracy and complexity trade-off.

## Prediction and WAIC

Let $G_n=\mathrm{KL}(q\,\|\,p(\cdot\mid D_n))$ be the loss of the Bayes predictive distribution. In the realisable case, to leading order,

$$
E\,G_n\approx\lambda/n .
$$

A regular model gives the familiar $d/(2n)$. To estimate predictive loss without knowing $q$, Watanabe (2010) defines

$$
\mathrm{WAIC}=T_n+\frac1n\sum_{i=1}^n\mathrm{Var}_{w}\big[\log p(x_i\mid w)\big],
$$

where the variance is over the posterior and $T_n=-\frac1n\sum_i\log E_w p(x_i\mid w)$ is the training loss. With $S$ the entropy of $q$, $E[\mathrm{WAIC}]-S$ matches $E\,G_n$ to $o(1/n)$, for singular and even unrealisable models under suitable conditions. It is asymptotically equivalent to leave-one-out cross-validation for iid data.

WAIC and free energy answer different questions: predictive accuracy against evidence. For the latter, WBIC (Watanabe, 2013) averages $nL_n$ over the posterior with likelihood raised to the power $1/\log n$, recovering $F_n$ to leading order. Drton and Plummer (2017) give a singular BIC that uses known $\lambda$ values for candidate submodels.

## Scope and limits

RLCTs are known exactly for some classes, including reduced-rank regression (Aoyagi and Watanabe, 2005), but not for general deep networks. For those, recent work estimates a *local* learning coefficient by sampling near a trained solution (Lau et al., 2023). That inherits every sampling difficulty of the previous lessons, and ReLU networks are not analytic, so the theorem's hypotheses do not directly apply. The theory is also asymptotic with the model fixed, whereas modern networks often have $d$ far above $n$. It tells us precisely why counting parameters is wrong, which is not yet the same as explaining why deep learning generalises.

## Why this matters for computation

Singularity also affects the samplers of the earlier lectures. The posterior concentrates along thin, curved neighbourhoods of $W_0$, anisotropic in a way no single Gaussian captures: in the example it is a cross along the two axes. Mean-field variational Bayes picks out one arm or a product-shaped blob, and its free energy can have a different $\log n$ coefficient from the true one. Laplace at the origin is undefined, because the Hessian of $K$ vanishes there. Random-walk and Langevin chains move along the arms slowly and must pass through the crossing to change arm. Good mixing diagnostics on a predictive quantity therefore do not imply that the parameter space has been explored, and poor diagnostics on $a$ or $b$ need not imply that predictions are wrong.

```card
title: Counting parameters gets the evidence wrong
body: For $y=abx+$ noise with zero true effect, the log marginal likelihood penalty is $\tfrac12\log n-\log\log n$, not the $\log n$ that BIC charges for two parameters.
```

```quiz
question: |-
  In the model $y=abx+$ noise, the truth changes from $ab=0$ to $ab=0.3$. What happens to $(\lambda,m)$?
options:
  - |-
    From $(1/2,2)$ to $(1,1)$
  - |-
    From $(1/2,2)$ to $(1/2,1)$
  - It is unchanged, being a property of the model
  - |-
    From $(1,1)$ to $(1/2,2)$
answer: 1
explain: |-
  The zero set becomes a smooth curve with quadratic growth of $K$ in one transverse direction. The crossing, responsible for the log factor, has gone.
```

```quiz
question: |-
  A regular model has $d=6$ and realisability holds. What is the leading-order expected predictive KL loss?
options:
  - $6/n$
  - $3\log n$
  - $3/n$
  - $6/(2\log n)$
answer: 2
explain: |-
  $\lambda=d/2=3$ and $E\,G_n\approx\lambda/n$. The $3\log n$ term belongs to the free energy, not the predictive loss.
```

```quiz
question: |-
  Why does a smaller $\lambda$ give a region of parameter space more posterior mass at large $n$, at equal best fit?
options:
  - Its prior density is necessarily higher
  - Its likelihood at the optimum is higher
  - Its near-optimal prior volume shrinks more slowly
  - Its Fisher information determinant is larger
answer: 2
explain: |-
  Volume with $K<\epsilon$ scales like $\epsilon^\lambda$, up to logs. Smaller $\lambda$ means more volume remains at the resolution $\epsilon\sim1/n$.
```
