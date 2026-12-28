---
title: Language modelling is conditional density estimation
summary: Autoregressive factorisation turns text modelling into prediction under log loss, which is the same thing as compression.
minutes: 11
---

A language model is a probability distribution over finite strings. Everything else (chat, code, reasoning) is obtained by conditioning that distribution and sampling from it. So the starting point is an old statistical problem: estimate a distribution on an enormous discrete space from samples.

## The factorisation

Fix a finite vocabulary $\mathcal V$ of **tokens** (the atomic symbols the model reads and writes) and let $x_{1:n}$ be a sequence of them. The chain rule of probability gives, with no assumptions at all,

$$
p(x_{1:n}) = \prod_{t=1}^{n} p(x_t \mid x_{1:t-1}).
$$

An **autoregressive** model specifies each factor by a parametric family $q_\theta(\cdot \mid x_{<t})$, a distribution on $\mathcal V$, with one set of parameters $\theta$ shared across all $t$. Sequence length is handled by an end-of-sequence token, which makes $q_\theta$ a distribution over strings of all lengths, provided the process stops almost surely.

In a neural language model the factor has the form

$$
q_\theta(v \mid x_{<t}) =
\frac{e^{u_v^\top h_t}}{\sum_{w} e^{u_w^\top h_t}} .
$$

Here $h_t \in \mathbb R^d$ is a vector computed from the context by a neural network, and $u_v$ is a learned vector for token $v$. The map $z \mapsto e^{z_v}/\sum_w e^{z_w}$ is called **softmax** and its inputs $z_v$ are **logits**. You would call this multinomial logistic regression on a learned feature map $h_t$.

The factorisation costs nothing in generality. The modelling assumption is all in the restriction that $h_t$ comes from a particular network with finitely many parameters. A full table would need a distribution for every possible context, which grows as $|\mathcal V|^{t}$.

## Why sharing is the whole problem

Before neural models, the standard estimator was the **$n$-gram** model: truncate the context to the last few tokens and estimate each conditional from counts, smoothed towards shorter contexts (Chen and Goodman compare the schemes; Kneser-Ney smoothing is the classic winner). It is a hierarchical shrinkage estimator, and it treats tokens as unrelated labels. Seeing "the cat sat" tells it nothing about "a dog sat".

A network shares strength differently. Contexts are mapped to vectors $h_t$, and contexts with nearby vectors get similar predictive distributions. The notion of "nearby" is learned along with everything else. Almost every context in held-out text is new, so this learned similarity, not the chain rule, is what does the statistical work.

## Log loss

Parameters are fitted by minimising the **log loss** (cross-entropy), the average of $-\log q_\theta(x_t \mid x_{<t})$ over a corpus. This is maximum likelihood. For true law $P$ and model $Q$ over sequences of length $n$,

$$
\begin{aligned}
\mathbb E_P[-\log Q(X_{1:n})]
&= H(P) \\
&\quad + \mathrm{KL}(P \,\|\, Q).
\end{aligned}
$$

The chain rule for KL splits the second term into a sum over $t$ of the expected KL divergence between the true and model conditionals, with the expectation over contexts drawn from $P$. Two consequences matter.

First, log loss is strictly proper: the unique minimiser is the true conditional, at every context of positive probability. A model is rewarded for reporting genuine uncertainty, not for picking the likeliest token.

Second, the expectation is over contexts from $P$. The objective says nothing about contexts that $P$ rarely produces. When a model generates text, it conditions on its own previous output, so errors can move it into regions where it was never well estimated.

Stochastic gradient descent on this loss is not quite maximum likelihood in the textbook sense. The model is heavily non-identifiable, optimisation stops far from a global optimum, and the implicit regularisation of the optimiser matters. Asymptotic normality of the MLE is not a useful guide here.

## Perplexity

Results are often reported as **perplexity**,

$$
\mathrm{PPL} = \exp\Big(-\frac1n \sum_{t=1}^n \log q(x_t\mid x_{<t})\Big),
$$

the reciprocal of the geometric mean probability assigned to the observed tokens. A uniform model has perplexity $|\mathcal V|$, so perplexity $k$ reads as "as uncertain as a uniform choice among $k$ tokens". It must be computed on held-out data, and it is **per token**. Two models with different vocabularies cut the same text into different numbers of pieces, so their perplexities are not comparable. Total bits divided by the number of bytes of raw text is comparable.

## The prequential and compression view

Dawid's **prequential** principle assesses a forecaster by the sequential predictions it actually made. Under log loss the cumulative score is

$$
\sum_{t=1}^n -\log q(x_t\mid x_{<t}) = -\log Q(x_{1:n}).
$$

By the Kraft inequality, code lengths and probability distributions are interchangeable, and arithmetic coding turns any sequential model $Q$ into a lossless code of length at most $\lceil -\log_2 Q(x_{1:n})\rceil + 1$ bits. So a language model is a compressor, and training loss is (up to two bits) the length of the compressed file.

This is the basis of the **minimum description length** principle. For a Bayesian mixture $M(x) = \int p_\theta(x)\,\pi(\theta)\,d\theta$, the quantity $-\log M(x_{1:n})$ is both the negative log marginal likelihood and the prequential loss of the posterior predictive. In a regular $d$-dimensional i.i.d. model, Clarke and Barron (1990) showed that the expected excess over the true code length is

$$
\frac d2 \log\frac{n}{2\pi e}
+ \log\frac{\sqrt{\det I(\theta_0)}}{\pi(\theta_0)}
+ o(1).
$$

The familiar BIC penalty is the leading term. This asymptotic does **not** apply to a large neural network: the model is singular and $d$ may exceed $n$. The identity between sequential log loss and code length still holds exactly. A network therefore describes data well if it learns to predict early, after seeing little, not merely if it fits well at the end.

One caution. A model trained for several passes and then scored on its training data is not scoring prequentially: each prediction has already seen the target. Honest compression must charge for the parameters, or score only data not yet seen.

## Tokenisation

Text arrives as bytes, not tokens. A common scheme, **byte pair encoding** (Sennrich, Haddow and Birch, 2016), starts from characters or bytes and repeatedly merges the most frequent adjacent pair into a new symbol, until the vocabulary has a chosen size. Common words become single tokens and rare words split into pieces.

Statistically this is a deterministic recoding of the data. An encoder $e$ maps each string $s$ to one canonical token sequence, and a decoder maps token sequences back to strings. Several token sequences can decode to the same string, so the model assigns

$$
Q(s) = \sum_{z:\,\mathrm{dec}(z)=s} Q(z) \;\ge\; Q(e(s)).
$$

The loss on canonical tokens is thus an upper bound on the code length of the string. The gap is usually negligible, because the model learns that non-canonical sequences do not occur.

Tokenisation shortens sequences, which saves compute, but it changes the model class in practice. A model that receives a whole word as one symbol has no direct access to its letters; it must learn the spelling of each token from indirect evidence. This is one plausible source of errors in character-counting tasks.

## What the framing leaves out

Density estimation says what the optimum is, not whether a given network approaches it, how much data that takes, or whether the learned conditionals behave sensibly off-distribution. Nor is the pretraining distribution the one a user wants to sample from: later training deliberately tilts it. The remaining lessons take these gaps in turn.

```card
title: A language model is a zip file
body: 'Any sequential predictor $q$ can be turned by arithmetic coding into a lossless compressor of length about $-\sum_t \log_2 q(x_t \mid x_{<t})$ bits. Training on log loss is training to compress.'
```

```quiz
question: |-
  Model A has perplexity 8 with a 50,000-token vocabulary. Model B has perplexity 6 with a 1,000-token vocabulary on the same test text. Which is the better model of the text?
options:
  - 'B, since a lower perplexity means a higher likelihood'
  - 'A, since it achieved its score over a much larger vocabulary'
  - 'Cannot tell without the number of tokens each used'
answer: 2
explain: |-
  Total code length is (number of tokens) times log perplexity. B will usually split the text into many more tokens. If A uses 100 tokens and B uses 160, A needs $100\ln 8 \approx 208$ nats and B needs $160 \ln 6 \approx 287$.
```

```quiz
question: |-
  A model is trained for many epochs until it assigns probability close to 1 to every training token. Why does this not show the corpus compresses to almost nothing?
options:
  - 'Arithmetic coding fails when probabilities approach 1'
  - 'The predictions were not sequential: each target had already been seen, and the parameters are part of the message'
  - 'Log loss stops being a proper scoring rule on training data'
  - 'Perplexity is only defined for stationary sources'
answer: 1
explain: |-
  A decoder does not have the fitted parameters. Either they are transmitted too, or each symbol must be predicted using only earlier symbols.
```

```quiz
question: |-
  The true conditional at some context is 0.6 for token a and 0.4 for token b. Which prediction minimises expected log loss at that context?
options:
  - '(1, 0), the most likely token'
  - '(0.5, 0.5), which hedges maximally'
  - '(0.6, 0.4)'
answer: 2
explain: |-
  Strict propriety. Reporting (1, 0) gives infinite expected loss, since b occurs with probability 0.4.
```
