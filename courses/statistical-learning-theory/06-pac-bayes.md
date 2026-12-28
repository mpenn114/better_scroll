---
title: 'PAC-Bayes: priors in frequentist clothing'
summary: One change-of-measure identity yields bounds for randomised predictors, whose minimiser is a Gibbs posterior.
minutes: 13
---
Uniform bounds charge every predictor the same. PAC-Bayes lets you distribute your budget unevenly: choose a "prior" $\pi$ over predictors before seeing the data, and pay for how far your data-dependent "posterior" $\rho$ moves from it. The guarantee remains frequentist. The words prior and posterior are only partly Bayesian.

The object bounded is the average risk $\mathbb E_{f\sim\rho}R(f)$ of the **randomised predictor** that draws $f$ from $\rho$ for each use.

## The change of measure

**Donsker-Varadhan.** For measurable $h$ with $\mathbb E_\pi e^h<\infty$,

$$
\log\mathbb E_\pi e^{h}
= \sup_{\rho\ll\pi}
\{\mathbb E_\rho h - \mathrm{KL}(\rho\|\pi)\},
$$

with the supremum attained at $d\pi_h/d\pi\propto e^h$ (when $\mathbb E_{\pi_h}h$ is finite, as for bounded $h$).

```derivation
title: One line
---
By direct computation,

$$
\mathrm{KL}(\rho\|\pi_h)
= \mathrm{KL}(\rho\|\pi) - \mathbb E_\rho h
+ \log\mathbb E_\pi e^h.
$$

The left side is non-negative and vanishes when $\rho = \pi_h$.
```

This is the variational formula behind the ELBO: with $e^h$ a likelihood, the left side is the log evidence.

Why is this useful? We want to control $\mathbb E_\rho h$ for a $\rho$ that depends on the data in an arbitrary way. The identity rearranges to

$$
\mathbb E_\rho h
\le \mathrm{KL}(\rho\|\pi) + \log\mathbb E_\pi e^h,
$$

which separates the awkward object, $\rho$, from the random quantity, $\mathbb E_\pi e^h$, which involves only the fixed $\pi$. A single application of Markov's inequality then serves every $\rho$. Choosing $h$ is choosing which deviation to control: linear in the gap gives the first bound below, $n$ times the binary kl gives Maurer's, and a Bernstein-type exponent with a variance correction gives fast-rate versions.

Note which way round the divergence goes. It is $\mathrm{KL}(\rho\|\pi)$, the same direction as in variational Bayes, so $\rho$ is charged for putting mass where $\pi$ puts little, and is infinitely penalised for leaving the support of $\pi$. Conversely, $\rho$ may freely ignore regions that the prior favoured, at only a modest cost.

## The bounds

Let the loss lie in $[0,1]$, the data be i.i.d., $\pi$ independent of the data and $\lambda>0$ fixed in advance. With probability at least $1-\delta$, **simultaneously for all** $\rho$,

$$
\mathbb E_\rho R
\le \mathbb E_\rho\hat R_n
+ \frac{\lambda}{8n}
+ \frac{\mathrm{KL}(\rho\|\pi) + \log\frac1\delta}{\lambda}.
$$

```derivation
title: Proof
---
Set $h(f) = \lambda(R(f) - \hat R_n(f))$. For each fixed $f$, Hoeffding's lemma gives $\mathbb E_S e^{h(f)}\le e^{\lambda^2/(8n)}$. Because $\pi$ does not depend on the sample $S$, we may swap expectations:

$$
\mathbb E_S\,\mathbb E_\pi e^{h}
\le e^{\lambda^2/(8n)}.
$$

Markov's inequality: with probability at least $1-\delta$, $\mathbb E_\pi e^h\le e^{\lambda^2/(8n)}/\delta$. Donsker-Varadhan then gives, for every $\rho$,

$$
\mathbb E_\rho h
\le \mathrm{KL}(\rho\|\pi) + \frac{\lambda^2}{8n} + \log\frac1\delta.
$$

Divide by $\lambda$.
```

Uniformity over $\rho$ comes free, because the only random event concerns $\pi$. For a finite class, uniform $\pi$ and $\rho$ a point mass give $\mathrm{KL}=\log|\mathcal F|$: lesson 2 again.

The best $\lambda$ depends on the KL term, which depends on the data, so one may not simply plug it in; a union bound over a grid fixes this at logarithmic cost. **McAllester's** bound, in the form sharpened by Maurer (2004), handles it directly: for $n\ge8$,

$$
\mathbb E_\rho R\le\mathbb E_\rho\hat R_n
+ \sqrt{\frac{\mathrm{KL} + \log(2\sqrt n/\delta)}{2n}}.
$$

The same source gives a tighter version with $\mathrm{kl}(\mathbb E_\rho\hat R_n \,\|\, \mathbb E_\rho R) \le (\mathrm{KL} + \log(2\sqrt n/\delta))/n$, where $\mathrm{kl}(a\|b)$ is the KL divergence between Bernoulli laws. Pinsker recovers the square-root form. When the empirical risk is near zero, inverting $\mathrm{kl}$ gives a rate near $\mathrm{KL}/n$: a fast rate. **Catoni (2007)** gives, for fixed $C>0$,

$$
\mathbb E_\rho R\le
\frac{1-\exp(-C\,\mathbb E_\rho\hat R_n - \Delta)}{1-e^{-C}},
$$

with $\Delta = (\mathrm{KL}+\log\frac1\delta)/n$.

## The optimal posterior

Minimising the linear bound over $\rho$ means minimising $\lambda\,\mathbb E_\rho\hat R_n + \mathrm{KL}(\rho\|\pi)$. Donsker-Varadhan with $h=-\lambda\hat R_n$ gives the **Gibbs posterior**

$$
d\rho_\lambda \propto e^{-\lambda\hat R_n(f)}\,d\pi .
$$

If the loss is $-\log p_\theta(z)$ and $\lambda=\eta n$, then $\rho_\lambda\propto\pi(\theta)\prod_i p_\theta(z_i)^{\eta}$: a **tempered posterior**, with $\eta=1$ being Bayes. For other losses this is the **generalised Bayes** update of Bissiri, Holmes and Walker (2016), derived there from coherence of belief updating, a quite different justification.

Do not over-read this. The theorem above assumed a bounded loss, which log loss is not, so it does not literally cover Bayes. Even formally, $\lambda = n$ leaves a slack $\lambda/(8n) = 1/8$ that never vanishes; bounded-loss guarantees want $\lambda$ of order $\sqrt n$ unless a Bernstein condition holds. Versions for log loss need tail conditions, and under misspecification Grünwald and co-authors argue for learning $\eta<1$ (SafeBayes). Nor is $\rho_\lambda$ optimal for risk: it optimises an upper bound.

## A Gaussian example

Let $\pi = N(0,\tau^2I_p)$ and $\rho = N(\hat w, s^2I_p)$. Then $\mathrm{KL}(\rho\|\pi)$ is

$$
\frac{\|\hat w\|^2}{2\tau^2}
+ \frac p2\Big(\frac{s^2}{\tau^2} - 1
- \log\frac{s^2}{\tau^2}\Big).
$$

The first term is the weight-decay penalty. The second is an Occam factor: it charges for how precisely the weights must be specified. If the empirical risk barely changes under large perturbations, one can take $s$ near $\tau$ and the second term is small. This is the precise sense in which "flat minima" (broad regions of low loss) can help. It is only suggestive as an explanation, since flatness depends on the parametrisation: rescaling layers can change it without changing the function.

Compare this with the Bayesian decision rule. Given a correct prior and likelihood, one would average predictions under the posterior and need no bound to justify doing so. PAC-Bayes instead holds when $\pi$ is badly chosen: the guarantee stays true and merely becomes weak, because good predictors are then far from $\pi$ in KL. A poor prior costs tightness, never validity. That robustness is what one buys by giving up coherence.

It also covers averaged predictors. For a convex loss, Jensen's inequality says the loss of the $\rho$-mean prediction is at most the $\rho$-average loss, so the same bound applies to the aggregate. For 0-1 classification, a majority vote has risk at most twice that of the randomised classifier, a factor which is often loose.

## Non-vacuous bounds

A bound on 0-1 risk above $1$ says nothing: it is **vacuous**. Classical bounds for neural networks (compositions of linear maps and fixed nonlinearities, with many weights) are vacuous by many orders of magnitude. Dziugaite and Roy (2017) took $\rho$ to be a Gaussian over the weights and *optimised the PAC-Bayes bound itself* by gradient descent. They obtained non-vacuous certificates on a binary version of the MNIST digit images, well below chance though several times the observed test error.

The key lever is the prior. KL is small if $\pi$ already sits near good solutions. One may learn $\pi$ on part of the data and evaluate the bound on the rest; this is valid because $\pi$ is independent of the evaluation sample. Pérez-Ortiz and co-authors (2021) obtain certificates of a few per cent on MNIST this way.

A numerical feel: with $n=10^4$, $\delta=0.05$, $\mathrm{KL}=5000$ and empirical risk $0.03$, the square-root bound gives about $0.53$, while inverting the kl form gives about $0.47$. The KL term, measured in natural units, must be well below $n$ for the certificate to be interesting. Compare the Gaussian formula: with millions of weights, even a small cost per weight is ruinous unless most posterior variances stay at their prior values.

## Limitations

The certificate is for the stochastic predictor, not the deterministic network at the mean. With data-dependent priors much of the work is done by ordinary held-out evaluation, so compare with a simple test-set bound. And a small bound certifies an outcome without explaining why training found such a region.

```card
title: Bayes' rule falls out of a risk bound
body: 'Minimise a PAC-Bayes bound over all distributions on predictors and you get $\rho\propto e^{-\lambda\hat R_n}\pi$. With log loss and $\lambda=n$, that is exactly the posterior.'
```

```quiz
question: 'Why must $\pi$ not depend on the sample used in $\hat R_n$?'
options:
  - 'Otherwise $\mathrm{KL}(\rho\|\pi)$ is undefined'
  - 'Otherwise the Donsker-Varadhan identity fails, since it requires a reference measure fixed independently of $h$'
  - 'Otherwise the loss is no longer bounded'
  - 'Otherwise the expectations over the sample and over $\pi$ cannot be exchanged to apply Hoeffding per fixed $f$'
answer: 3
explain: 'Donsker-Varadhan is a deterministic identity, true for any $\pi$. The probabilistic step bounds $\mathbb E_S e^{h(f)}$ for fixed $f$ and then averages over a sample-independent $\pi$.'
```

```quiz
question: 'In the linear bound, $\lambda$ is fixed at $\sqrt n$. With bounded KL and fixed $\delta$, how does the slack above $\mathbb E_\rho\hat R_n$ scale?'
options:
  - '$n^{-1}$'
  - '$n^{-1/2}$'
  - 'It does not vanish'
  - '$n^{-1/4}$'
answer: 1
explain: 'Both $\lambda/(8n) = 1/(8\sqrt n)$ and $(\mathrm{KL}+\log(1/\delta))/\lambda$ are of order $n^{-1/2}$.'
```

```quiz
question: 'A deterministic network has a continuous weight vector, $\pi$ is Gaussian and $\rho$ is a point mass at the trained weights. What does the bound give?'
options:
  - 'An infinite KL, so nothing'
  - 'The same as the finite-class bound'
  - 'A tight certificate, since $\rho$ is concentrated'
  - 'A bound depending only on the squared norm of the weights'
answer: 0
explain: 'A point mass is not absolutely continuous with respect to a Gaussian. One must spread $\rho$ over a neighbourhood; the squared norm then appears, along with a volume term.'
```
