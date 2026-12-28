---
title: "Amortised inference and variational autoencoders"
summary: "A linear variational autoencoder can be solved exactly, which shows when latent variables are ignored for statistical rather than numerical reasons."
minutes: 14
---
Consider a latent variable model with one latent $z_i$ per observation: $z_i\sim p(z)$, $x_i\sim p_\theta(x\mid z_i)$. Classical variational inference fits a separate $q_i$ to each observation. **Amortised** inference instead learns a single map from $x$ to the parameters of $q_\phi(z\mid x)$.

## The model

A **neural network** is a composition of affine maps and fixed componentwise nonlinearities, with the affine coefficients (the **weights**) as free parameters. In a **variational autoencoder** (VAE; Kingma and Welling, 2014; Rezende, Mohamed and Wierstra, 2014) a network called the **decoder** maps $z$ to the parameters of $p_\theta(x\mid z)$, and a second, the **encoder**, maps $x$ to the mean and diagonal variance of a Gaussian $q_\phi(z\mid x)$. Both are fitted by maximising

$$
\begin{aligned}
\mathcal F(\theta,\phi;x)={}&E_{q_\phi}\log p_\theta(x\mid z)\\
&-\mathrm{KL}(q_\phi(z\mid x)\,\|\,p(z)),
\end{aligned}
$$

summed over data, using pathwise gradients. It is empirical Bayes for $\theta$ with an approximate E-step shared across observations.

The shortfall from the marginal likelihood splits in two (Cremer, Li and Duvenaud, 2018). Let $q^*(x)$ be the best member of the variational family for this $x$. The **approximation gap** is $\log p_\theta(x)-\mathcal F(q^*)$, due to the family. The **amortisation gap** is $\mathcal F(q^*)-\mathcal F(q_\phi)$, due to asking one network of limited capacity to find every $q^*(x)$. Both also affect the fitted $\theta$, which is drawn towards models whose posteriors are easy to approximate.

## Posterior collapse

Often some latent coordinates end training with $q_\phi(z_j\mid x)=p(z_j)$ for every $x$. They carry no information and the decoder ignores them. Is this an optimiser failing, or what the objective asks for?

## The linear case

Take $z\sim N(0,I_k)$ and $x\mid z\sim N(Wz+\mu,\sigma^2 I_d)$. Marginally $x\sim N(\mu,WW^T+\sigma^2I)$: probabilistic PCA (Tipping and Bishop, 1999). With $\lambda_1\ge\dots\ge\lambda_d$ the eigenvalues of the sample covariance and $U_k$ the top eigenvectors, the MLE is

$$
\hat W=U_k(\Lambda_k-\hat\sigma^2 I)^{1/2}R,
$$

with $R$ any orthogonal matrix and $\hat\sigma^2$ the mean of the discarded $d-k$ eigenvalues. The exact posterior is

$$
z\mid x\sim N\big(M^{-1}W^T(x-\mu),\ \sigma^2M^{-1}\big),
$$

where $M=W^TW+\sigma^2I$. A linear encoder with diagonal covariance can match this exactly when $M$ is diagonal, which one can arrange by taking $R=I$. So at the global maximum both gaps vanish.

Lucas, Tucker, Grosse and Norouzi (2019) show that the linear VAE objective introduces no spurious local maxima beyond those of the pPCA likelihood. For fixed $\sigma^2$, stationary points of that likelihood set each column (up to rotation) either to zero or to $u_j\sqrt{\lambda_j-\sigma^2}$ for some eigenvector with $\lambda_j>\sigma^2$. At the maximum, a direction with $\lambda_j\le\sigma^2$ gets a zero column. Collapse is then *correct*: the noise already explains that variance. Stationary points omitting a large eigenvalue while keeping a smaller one, or zero, are saddles.

```derivation
title: One dimension, including the encoder and a KL weight
---
Let the data have mean zero and variance $\lambda$, with $x\mid z\sim N(wz,\sigma^2)$ and $q=N(vx,s)$. Multiply the KL term by $\beta>0$. Up to constants the averaged objective is

$$
\begin{aligned}
J={}&-\frac{\lambda(1-wv)^2+w^2s}{2\sigma^2}\\
&-\frac\beta2\big(v^2\lambda+s-\log s\big).
\end{aligned}
$$

Setting derivatives in $v$ and $s$ to zero gives

$$
v=\frac{w}{w^2+\beta\sigma^2},
\quad
s=\frac{\beta\sigma^2}{w^2+\beta\sigma^2}.
$$

Note $1-wv=s$. The derivative in $w$ is then proportional to $s(\lambda v-w)$, so

$$
w\Big(\frac{\lambda}{w^2+\beta\sigma^2}-1\Big)=0 .
$$

Hence $w=0$ or $w^2=\lambda-\beta\sigma^2$. The second exists and is the maximiser iff $\lambda>\beta\sigma^2$.
```

The result is a sharp threshold:

$$
w^2=\max(\lambda-\beta\sigma^2,\,0).
$$

At $w=0$ the encoder is $N(0,1)$, the prior. With $\beta=1$ this is maximum likelihood. With $\beta>1$, the "$\beta$-VAE", the threshold rises and more directions collapse. Too large an assumed $\sigma^2$ does the same thing. The behaviour is analogous to ridge-type shrinkage, except that here components are switched off exactly, by a bifurcation.

In nonlinear VAEs there are further causes. If the decoder is expressive enough to model $x$ without $z$ (for example autoregressively, predicting each component from earlier ones), the likelihood can be maximal with zero information in $z$: the ELBO does not determine the rate $E\,\mathrm{KL}(q\|p)$ (Alemi et al., 2018). Optimisation can also trap the fit early, when an uninformative encoder gives the decoder no reason to use $z$.

## The information accounting

Collapse is easier to see after averaging over the data distribution $p_D(x)$. Define the **distortion** $D=-E_{p_D}E_q\log p_\theta(x\mid z)$ and the **rate** $R=E_{p_D}\mathrm{KL}(q_\phi(z\mid x)\,\|\,p(z))$, so the averaged ELBO is $-(D+R)$. Let $q(z)=\int q_\phi(z\mid x)\,p_D(x)\,dx$ be the **aggregate posterior** and $I_q(x;z)$ the mutual information under $p_D\,q_\phi$. Then

$$
R=I_q(x;z)+\mathrm{KL}(q(z)\,\|\,p(z)).
$$

```derivation
title: Splitting the rate
---
Inside the expectation over $p_D\,q_\phi$, write

$$
\log\frac{q_\phi(z\mid x)}{p(z)}
=\log\frac{q_\phi(z\mid x)}{q(z)}+\log\frac{q(z)}{p(z)} .
$$

The first term averages to the mutual information. The second depends on $z$ only, so it averages under $q(z)$ to the KL divergence.
```

The KL penalty is thus a penalty on information transmitted, plus a penalty on the mismatch between the aggregate posterior and the prior (Hoffman and Johnson, 2016). A collapsed model sits at $R=0$. It is preferred whenever spending a nat of rate buys less than a nat of distortion, or less than $\beta$ nats with a weighted KL. In the linear case this trade can be computed: an active direction has $s=\beta\sigma^2/\lambda$, so its rate is $\tfrac12\log(\lambda/\beta\sigma^2)$, which falls continuously to zero at the threshold. The formula is the Gaussian rate-distortion function of information theory, including its "reverse water-filling" cut-off.

It also follows that a good ELBO does not imply a good generative model in the sense of sampling from the prior: if $q(z)$ is far from $p(z)$, prior draws land where the decoder was never trained.

## Importance-weighted bounds

Draw $z_1,\dots,z_K$ from $q_\phi$, set $w_k=p_\theta(x,z_k)/q_\phi(z_k\mid x)$ and define (Burda, Grosse and Salakhutdinov, 2016)

$$
\mathcal F_K=E\log\hat Z_K,
\quad
\hat Z_K=\frac1K\sum_{k=1}^K w_k .
$$

Since $E\hat Z_K=p_\theta(x)$, Jensen gives $\mathcal F_K\le\log p_\theta(x)$, and $\mathcal F_1$ is the ELBO. It is non-decreasing in $K$: $\hat Z_{K+1}$ is the average of its $K+1$ leave-one-out means, so apply Jensen again. With bounded weights it converges to $\log p_\theta(x)$, and under moment conditions

$$
\mathcal F_K\approx\log p_\theta(x)-\frac{\mathrm{Var}(w)}{2K\,p_\theta(x)^2}.
$$

A tighter bound sounds strictly better. For the encoder it is not. Rainforth et al. (2018) show that for the reparameterised gradient, with $M$ outer samples, the signal-to-noise ratio (mean over standard deviation) behaves as

$$
\mathrm{SNR}_\theta=O(\sqrt{MK}),
\quad
\mathrm{SNR}_\phi=O(\sqrt{M/K}).
$$

Sketch: the only dependence of $\mathcal F_K$ on $\phi$ at leading order is through the $O(1/K)$ variance term, so the true $\phi$-gradient is $O(1/K)$. The fluctuation of one gradient sample is that of $\nabla_\phi\log\hat Z_K$, which is $O(K^{-1/2})$. The ratio is $O(K^{-1/2})$. As the bound tightens, $q_\phi$ stops mattering to it, so the signal for learning $q_\phi$ fades faster than the noise. The doubly reparameterised estimator (Tucker et al., 2019) removes the offending score terms and largely repairs this.

## Reading a fitted model

Two consequences matter statistically. First, latent coordinates are not identified without further structure: with an isotropic Gaussian prior the linear model is invariant under rotation of $z$, and the diagonal encoder covariance breaks the tie only when the singular values differ. Nonlinear decoders allow far larger classes of equivalent representations, so interpreting an individual latent coordinate as a real factor requires an argument from outside the likelihood. Second, the ELBO reported for a model is a lower bound of unknown slack. Comparing two decoders by their ELBOs confounds fit with variational error; an importance-weighted estimate with large $K$ at evaluation time, using a fixed encoder, narrows the slack without affecting training. Its own reliability depends on the tail of the weights.

```card
title: Tighter bound, worse encoder
body: In importance-weighted autoencoders, raising the number of samples $K$ tightens the evidence bound but drives the standard reparameterised encoder gradient's signal-to-noise ratio to zero like $K^{-1/2}$.
```

```quiz
question: |-
  In the one-dimensional linear VAE with $\beta=1$, data variance $\lambda=0.5$ and fixed $\sigma^2=1$, what is the global optimum?
options:
  - |-
    $w^2=0.5$, encoder variance $0.5$
  - |-
    $w=0$, encoder equal to the prior
  - |-
    $w^2=1.5$, encoder variance $0.4$
  - No maximum exists
answer: 1
explain: |-
  $\lambda<\sigma^2$, so the threshold formula gives $w=0$. The model cannot have marginal variance below $\sigma^2$, and collapse is the maximum likelihood answer.
```

```quiz
question: |-
  You enlarge the encoder network until it can represent any map from $x$ to diagonal Gaussian parameters, and train to the optimum. Which gap must vanish?
options:
  - The approximation gap
  - Both gaps
  - Neither gap
  - The amortisation gap
answer: 3
explain: |-
  Unlimited capacity lets the encoder output the best $q^*(x)$ for each $x$. The diagonal Gaussian family may still not contain the true posterior.
```

```quiz
question: |-
  Which fact makes $\mathcal F_{K}\le\mathcal F_{K+1}$?
options:
  - $\hat Z_{K+1}$ is the mean of its leave-one-out averages
  - The variance of $w$ decreases with $K$
  - $\hat Z_K$ is biased upward for small $K$
  - The KL term vanishes for $K>1$
answer: 0
explain: |-
  Concavity of the logarithm applied to that identity gives the result. $\mathrm{Var}(w)$ is a property of one weight and does not depend on $K$.
```
