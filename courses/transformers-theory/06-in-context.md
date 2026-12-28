---
title: In-context learning and the Bayesian reading
summary: A network trained on datasets drawn from a prior targets the posterior predictive, and linear attention can run gradient descent, but language models are not coherent Bayesians.
minutes: 13
---

A trained model can be shown a few input-output examples in its prompt and then handle a new input, with no change to its parameters. This is **in-context learning**: the adaptation happens in the forward computation.

## The population-optimal answer is Bayesian

Generate training sequences hierarchically: draw a task $\theta\sim\pi$, then data $D_n = (x_i,y_i)_{i\le n}$ and a test pair $(x,y)$ from $p_\theta$. Train $q(y\mid x, D_n)$ by log loss, averaged over everything.

**Proposition.** The minimiser over all conditional distributions is the posterior predictive

$$
p(y\mid x, D_n) =
\int p(y\mid x,\theta)\,\pi(\theta\mid x, D_n)\,d\theta .
$$

*Proof.* The risk is $\mathbb E[-\log q(y\mid x,D_n)]$ under the joint law with $\theta$ integrated out. Condition on $(x,D_n)$ and apply propriety of log loss. $\square$

(If $x$ is independent of $\theta$, the weight is the ordinary posterior given $D_n$.) Nothing about transformers was used. The content is that an ordinary supervised loss, over many tasks, has Bayes as its target. The network is an **amortised** posterior predictive: the cost of inference is paid in training, and prediction is one forward pass.

**Prior-fitted networks** (Müller et al., 2022) exploit this deliberately. Choose a prior you can simulate from, train a transformer on synthetic datasets, then feed it a real dataset. No likelihood evaluations and no MCMC are needed. TabPFN (Hollmann et al.) applies the idea to small tabular problems. It is simulation-based inference aimed at the predictive, and it inherits the usual weakness: results are only as good as the simulator.

## A worked case

Let $\theta$ be a regression weight vector with prior $N(0,\tau^2 I)$, inputs independent of $\theta$, and $y\sim N(\theta^\top x, \sigma^2)$. The ideal network must output

$$
y \mid x, D_n \sim N\big(x^\top m_n,\;
\sigma^2 + x^\top S_n x\big),
$$

with $S_n = (X^\top X/\sigma^2 + I/\tau^2)^{-1}$ and $m_n = S_n X^\top y/\sigma^2$. To achieve this it must implement ridge regression **and** report a variance that depends on how $x$ sits relative to the context inputs. A network trained only with squared error would learn the mean alone; log loss with a flexible output distribution is what forces the uncertainty. Such closed-form cases are the natural unit test: compare the network's predictive with the exact one across $n$, and then move $\theta$ or $x$ away from the training distribution.

## Exchangeability

By de Finetti, an infinite exchangeable sequence is a mixture of i.i.d. sequences, so coherent sequential prediction on exchangeable data is prediction under **some** prior. Attention without positional encodings is permutation invariant over the context (lesson 2), a natural choice for such networks.

But symmetry in the conditioning set is weaker than exchangeability of the predictive. A rule $p_n(y\mid D_n)$ may ignore the order of $D_n$ and still assign

$$
p_n(a)\, p_{n+1}(b\mid a)
\neq p_n(b)\, p_{n+1}(a\mid b).
$$

Coherence requires symmetry across **future** observations too, which implies that the predictive is a martingale: averaging tomorrow's predictive over today's predictive returns today's. A learned network has no reason to satisfy this exactly. It gives a testable diagnostic; Falck et al. (2024) applied it to large language models and reported violations.

For language models, Xie et al. (2022) proposed that pretraining text is a mixture over latent "concepts", and that a prompt of examples concentrates the posterior on one of them. They prove this in a stylised hidden Markov setting. It is a useful explanatory model, not an established description of real models.

Exactness also has an asymptotic face. A genuine posterior predictive converges almost surely as $n$ grows, for data drawn from the prior, by martingale convergence. A learned predictor carries no such guarantee, and performance over very long contexts must be measured rather than assumed.

## A mechanism: attention can do gradient descent

Is there an algorithm inside? For linear regression one can be written down (von Oswald et al., 2023). Use **linear** attention, with no softmax, so that weights are raw inner products. Each context token stores $(x_i, u_i)$ with $u_i = y_i$ initially; the query token stores $(x_q, u_q=0)$. One head, attending to context tokens only, updates the second slot of every token:

$$
u_j \leftarrow u_j - \eta \sum_{i=1}^n (x_i^\top x_j)\, u_i .
$$

Key and query read the $x$ slot, the value is $-\eta u_i$, and the residual connection does the addition.

**Proposition.** After $k$ layers, $u_i = y_i - w_k^\top x_i$ and $u_q = -w_k^\top x_q$, where $w_k$ is the $k$th gradient descent iterate for $\frac12\sum_i (y_i - w^\top x_i)^2$ from $w_0=0$ with step $\eta$.

```derivation
title: Induction on layers
---
Gradient descent gives $w_{k+1} = w_k + \eta\sum_i x_i r_i$ with residuals $r_i = y_i - w_k^\top x_i$. Assume $u_i = r_i$ and $u_q = -w_k^\top x_q$. Then for a context token,

$$
u_j^{\text{new}} = r_j - \eta \sum_i (x_j^\top x_i)\, r_i
= y_j - w_{k+1}^\top x_j ,
$$

and for the query,

$$
u_q^{\text{new}} = -w_k^\top x_q - \eta\sum_i (x_q^\top x_i)\, r_i
= -w_{k+1}^\top x_q .
$$
```

With $0<\eta<2/\lambda_{\max}(X^\top X)$, $w_k$ tends to the minimum-norm least-squares solution. Stopped early, it behaves like a shrinkage estimator. In the eigenbasis of $X^\top X$, with eigenvalue $\lambda$, gradient descent applies the filter $(1-(1-\eta\lambda)^k)/\lambda$ to $X^\top y$, while ridge applies $1/(\lambda+\rho)$. These are similar regularisers but not equal in general. The exact posterior mean under $w\sim N(0,\tau^2I)$ and noise variance $\sigma^2$ is ridge with $\rho=\sigma^2/\tau^2$; adding shrinkage (weight decay) to each step makes the iteration converge to it.

Zhang, Frei and Bartlett (2024) show that gradient flow training of a single linear attention layer on Gaussian linear tasks does converge to a solution that performs a preconditioned step of this kind, and that it is not robust to shifts in the covariate distribution. For real models with softmax, depth and MLPs, "it runs gradient descent" is a hypothesis with partial support, not a theorem.

## Where the Bayesian account fails

- **The optimum is not attained.** The proposition concerns the minimiser over all functions, on the training distribution. A finite network with finite training is an approximation, typically poor for $n$ or $x$ outside the training range.
- **The prior is implicit.** For a language model it is whatever mixture of tasks the corpus happens to contain. It cannot be inspected, and later fine-tuning changes the behaviour without any Bayesian update interpretation.
- **Order matters.** Permuting examples in a prompt can change accuracy substantially (Lu et al., 2022). Position could be informative for text, so this alone is not incoherence, but it is not inference from an exchangeable sample either.
- **Coherence fails**, as the martingale tests indicate.
- **Some behaviour is not learning.** Min et al. (2022) found that on several classification tasks, randomising the labels of demonstrations hurt surprisingly little: examples partly serve to specify format and input distribution. Other studies find labels matter more in larger models, so this depends on model and task.

A fair summary: Bayes describes the **target** of multi-task prediction training, exactly. Whether a particular network is near the target is an empirical question to be checked, as you would check any approximate inference scheme.

```card
title: Gradient descent without any weights changing
body: 'A stack of linear attention layers can run $k$ steps of gradient descent on the examples in its prompt, one step per layer, entirely within the forward pass.'
```

```quiz
question: |-
  A prior-fitted network is trained with tasks drawn from a Gaussian prior on regression weights. At test time the true weights are far in the tail. What should you expect from a perfectly trained network?
options:
  - 'It returns the least-squares fit, ignoring the prior'
  - 'It shrinks towards zero as the exact posterior under the training prior would, with the data dominating as n grows'
  - 'It refuses, since the task was never seen'
answer: 1
explain: |-
  The ideal network computes the posterior predictive under the training prior. An imperfect real network may additionally fail to extrapolate.
```

```quiz
question: |-
  A predictor for binary data always outputs $(s + 2)/(n + 3)$ for the probability of a one, where $s$ counts ones in $n$ observations. Is it coherent?
options:
  - 'Yes, it is the posterior predictive under a Beta(2, 1) prior'
  - 'No, because it is not symmetric between zeros and ones'
  - 'No, because the prior depends on n'
answer: 0
explain: |-
  Beta($a$, $b$) gives $(s+a)/(n+a+b)$. Asymmetry between outcomes is a prior opinion, not incoherence.
```

```quiz
question: |-
  In the gradient descent construction, what goes wrong if the query token is also attended to as a key, with its current $u_q$ as part of the value sum?
options:
  - 'Nothing, since $u_q$ is always zero'
  - 'The softmax becomes undefined'
  - 'The query is treated like a training example, so the updates no longer follow gradient descent on the context data'
answer: 2
explain: |-
  After the first layer $u_q$ is nonzero, and it would enter the gradient as a spurious residual.
```
