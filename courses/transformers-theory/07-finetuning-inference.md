---
title: Fine-tuning, sampling and hallucination
summary: Low-rank adaptation, temperature, speculative decoding and hallucination each have a clean statistical description.
minutes: 13
---

A pretrained model is an estimate of the corpus distribution. Deploying it involves three further operations: adjusting it (**fine-tuning**), sampling from it efficiently, and deciding how far to believe the samples.

## LoRA: a low-rank perturbation

Fine-tuning continues gradient training on a smaller, targeted dataset. **LoRA** (Hu et al., 2021) freezes every pretrained matrix $W_0$ and learns

$$
W = W_0 + BA,\qquad
B\in\mathbb R^{m\times r},\; A\in\mathbb R^{r\times p},
$$

with $r$ small (implementations include a fixed scalar multiplier). Trainable parameters drop from $mp$ to $r(m+p)$. The factorisation is not identifiable, since $(BG, G^{-1}A)$ gives the same product for any invertible $G$; the set of rank-$r$ matrices has dimension $r(m+p-r)$.

Why should a low-rank change suffice? This is an empirical finding, loosely supported by the observation that fine-tuning can succeed within a low-dimensional subspace of parameters (Aghajanyan et al., 2020). If you knew the ideal full update $\Delta$, Eckart-Young says the best rank-$r$ approximation in Frobenius norm is its truncated SVD, but LoRA optimises the task loss, not that distance.

There is a neat Bayesian wrinkle. Put independent Gaussian priors on the entries of $A$ and $B$, which is weight decay on the factors. The penalty on the product $M = BA$ is then

$$
\min_{BA = M}
\tfrac12\big(\|A\|_F^2 + \|B\|_F^2\big)
= \|M\|_*,
$$

the **nuclear norm** (sum of singular values), provided $r \ge \mathrm{rank}(M)$. So the MAP problem is a lasso on singular values, although both priors are Gaussian. The identity concerns the mode only: the posterior over $M$ is not concentrated on low rank. And in practice the usual "weight decay as Gaussian prior" reading is weak, because with adaptive optimisers and early stopping the procedure is not computing a MAP estimate.

## Temperature is tempering

At generation, logits $z_v$ are divided by a **temperature** $T$:

$$
p_T(v) \propto e^{z_v/T} \propto p(v)^{1/T}.
$$

This is a tempered distribution, familiar from parallel tempering, with inverse temperature $\lambda = 1/T$. It is a one-parameter exponential family with sufficient statistic $\log p(v)$, so its entropy $\mathcal H$ satisfies

$$
\frac{d\mathcal H}{d\lambda}
= -\lambda\, \mathrm{Var}_\lambda(\log p(V)) \le 0
$$

for $\lambda \ge 0$. As $T\to0$ one gets greedy decoding (with ties shared). Related heuristics truncate the tail first, such as nucleus or top-$p$ sampling (Holtzman et al., 2020).

Temperature also serves as a one-parameter recalibration. **Temperature scaling** (Guo et al., 2017) fits $T$ by log loss on held-out data with the network frozen; it is logistic calibration with no intercept. It cannot change which token ranks first, only how confident the model claims to be, and a single $T$ cannot repair miscalibration that differs between kinds of input.

Note that tempering each conditional is **not** tempering the distribution over sequences. Suppose the first token is a with probability 0.4, always followed by c, or b with probability 0.6, followed by c or d equally. The most probable sequence is ac (0.4), but greedy decoding starts with b and ends with probability 0.3.

## Speculative decoding

Sampling from a large model is serial, one token per pass. **Speculative decoding** (Leviathan et al., 2023; Chen et al., 2023) lets a small draft model $q$ propose tokens that the large target $p$ checks.

For one position: draw $x \sim q$; accept with probability $\min(1, p(x)/q(x))$; if rejected, draw instead from the residual

$$
r(v) = \frac{(p(v)-q(v))_+}{\sum_w (p(w)-q(w))_+}.
$$

**Theorem.** The emitted token has law exactly $p$, for any $q$.

*Proof.* The probability of emitting $v$ through acceptance is $\min(p(v), q(v))$. The total acceptance probability is $\alpha = \sum_v \min(p(v),q(v))$, and $\sum_w (p-q)_+ = 1-\alpha$. So

$$
\Pr(v) = \min(p,q)(v) + (1-\alpha)\, r(v) = p(v).
$$

Since $\min(p,q) + (p-q)_+ = p$, we are done. (If $\alpha = 1$ there are no rejections.) $\square$

This is a **maximal coupling** of $p$ and $q$: the output equals the draft with probability $\alpha = 1 - \mathrm{TV}(p,q)$, the largest possible. It resembles rejection sampling, but needs no bound on $p/q$ and never loops.

In practice, draft $\gamma$ tokens, then evaluate the target once on all of them, which the causal mask allows in parallel. Accept left to right. At the first rejection, emit the residual draw and discard the rest; if all are accepted, emit one extra token from the target. Exactness extends: at every position, conditional on all earlier tokens **and accept decisions**, the procedure generating the next token yields $p(\cdot\mid \text{prefix})$, so the chain rule gives the right joint law. If each draft is accepted with probability $\alpha<1$, independently, the expected tokens per target pass are

$$
\frac{1-\alpha^{\gamma+1}}{1-\alpha}.
$$

The gain is real only if drafting is cheap and $q$ is close to $p$.

Note what exactness does and does not promise. The speculative sampler has the same output **distribution** as ordinary sampling from $p$; it does not reproduce the same string for the same random seed. To apply temperature or truncation, transform $p$ first and then run the test against that transformed distribution. Greedy decoding is the degenerate case where a draft is accepted only if it equals the target's argmax.

## Calibration and hallucination

A predictor is **calibrated** if, among statements given probability $c$, a fraction $c$ are true. The population minimiser of log loss is calibrated; a particular fitted network need not be. Kadavath et al. (2022) found large models reasonably calibrated on suitably formatted multiple-choice questions. Fine-tuning towards preferred answers optimises something else and can damage this.

Calibration does not prevent **hallucination** (fluent false statements). Consider facts with no pattern, such as the birthday of an obscure person. If it never appears in training, the honest predictive spreads over many dates, and any sampled date is probably wrong. Kalai and Vempala (2024) make this quantitative: for arbitrary facts, a calibrated model must hallucinate at a rate of at least roughly the fraction of facts seen exactly **once** in training, minus error terms including its miscalibration. That fraction is the Good-Turing estimate of the unseen mass. The theorem does not apply to facts that follow rules, such as arithmetic, or to systems that can look things up.

Incentives matter too. Score a correct answer 1, abstention 0 and a wrong answer $-c/(1-c)$. Answering has positive expected score exactly when your probability of being right exceeds $c$. Under plain accuracy, $c=0$, so guessing always pays. Kalai et al. (2025) argue that such evaluation encourages confident guessing.

Statistically, then, a confidence read from a language model needs the same validation as any other forecast: a held-out set from the population you care about, a proper score, and a reliability diagram. Fluency is not evidence, since the model is fluent by construction wherever it puts its mass.

## Closing the course

The thread throughout: a transformer is a flexible conditional density estimator. Its guarantees are those of the loss (propriety, code length, the Bayes target); its failures lie in the gap between that ideal and a particular finite, optimised network.

```card
title: Exact samples from a big model, drafted by a small one
body: 'Accept a draft token with probability $\min(1,p/q)$, else sample from $(p-q)_+$ renormalised. The output has law exactly $p$, however bad $q$ is.'
```

```quiz
question: |-
  In speculative decoding, a rejected token is replaced by a fresh draw from $p$ itself rather than from the residual. What is the output law?
options:
  - 'Still exactly $p$'
  - 'Exactly $q$'
  - 'A distribution that over-weights tokens to which $q$ gives at least as much mass as $p$'
answer: 2
explain: |-
  The law becomes $\min(p,q) + (1-\alpha)p$, which differs from $p$ unless $\min(p,q) = \alpha p$, for instance when $p = q$.
```

```quiz
question: |-
  $p = (0.5, 0.5)$ and $q = (0.9, 0.1)$. What is the probability that the draft is accepted?
options:
  - '0.6'
  - '0.5'
  - '0.9'
  - '0.4'
answer: 0
explain: |-
  $\sum_v \min(p,q) = 0.5 + 0.1 = 0.6$.
```

```quiz
question: |-
  A wrong answer scores -3, a right one +1, abstaining 0. A calibrated model is 70% sure. What maximises expected score?
options:
  - 'Answer, since it is more likely right than not'
  - 'Abstain, since the expected score of answering is negative'
  - 'Either, since the expected scores are equal'
answer: 1
explain: |-
  $0.7 - 3\times0.3 = -0.2$. The threshold here is $c = 0.75$.
```
