---
title: The full transformer, its positions and its price
summary: A transformer alternates attention and tokenwise networks on a residual stream; its causality, positional code and cost can be derived exactly.
minutes: 13
---

A **transformer** (Vaswani et al., 2017) is a stack of $L$ identical-shaped blocks. The language-model variant maps $n$ tokens to $n$ predictive distributions, one for each next token.

## The residual stream

Each position carries a vector $h_t \in \mathbb R^d$, starting as the token embedding. A block in the common "pre-norm" arrangement updates it twice:

$$
\begin{aligned}
h &\leftarrow h + \mathrm{Attn}(\mathrm{LN}(h)),\\
h &\leftarrow h + \mathrm{MLP}(\mathrm{LN}(h)).
\end{aligned}
$$

The additive form is called a **residual connection**. The running vector is the **residual stream**: each sublayer reads from it and adds a correction to it. Unrolled, the final state is the embedding plus a sum of all sublayer outputs, which makes it meaningful to ask how much a given attention head contributed to a logit.

The form resembles an Euler step for $\dot h = f_\ell(h)$, and it helps optimisation for a related reason. The Jacobian of a block is $I + Df$, so backpropagated gradients (the chain rule applied from output to input) have a direct identity path and do not have to survive a product of $L$ arbitrary matrices. The ODE analogy is loose: $L$ is modest, the updates are not small, and each layer has its own parameters.

At the end, a final normalisation and a linear map $W_U \in \mathbb R^{|\mathcal V|\times d}$ give the logits.

## MLP and layer norm

An **MLP** (multilayer perceptron) acts on each position separately:

$$
\mathrm{MLP}(x) = W_2\,\sigma(W_1 x + b_1) + b_2 ,
$$

where $\sigma$ is a fixed scalar nonlinearity applied coordinatewise (for instance $\max(0,z)$, called ReLU), and the inner width is typically about $4d$. Attention moves information **between** positions; the MLP processes it **within** a position. Think of it as an adaptive basis expansion whose basis functions are learned.

**Layer normalisation** standardises one position's vector across its $d$ coordinates:

$$
\mathrm{LN}(x) = \gamma \odot
\frac{x - \bar x\,\mathbf 1}{\mathrm{sd}(x)} + \beta ,
$$

with learned $\gamma, \beta$ and $\odot$ the coordinatewise product. In exact arithmetic $\mathrm{LN}(ax + b\mathbf 1) = \mathrm{LN}(x)$ for $a>0$ (implementations add a small $\epsilon$ to the variance, which breaks this slightly). It keeps the input scale of every sublayer fixed however large the stream grows. Despite the name "standardise", the statistics are taken over features of one token, not over a sample. Many current models use RMSNorm, which skips the centring.

## Reading the logits

Because the final state is a sum of contributions and the map to logits is linear (ignoring the last normalisation),

$$
z = W_U h_{\mathrm{emb}} + \sum_{\text{sublayers } c} W_U\, \delta_c ,
$$

where $\delta_c$ is what sublayer $c$ added. Each component has an additive effect on log-odds, just as each term does in a generalised linear model. The difference is that the $\delta_c$ are not separate covariates: later ones are computed from earlier ones, so removing one changes others. Decomposing the sum is bookkeeping; a causal claim about a component needs an intervention.

## Causal masking

To train all $n$ predictions in one pass, the output at $t$ must not see $x_{t+1:n}$. Set the attention scores $s_{ti} = -\infty$ for $i>t$ before the softmax, so $a_{ti} = 0$.

**Proposition.** With this mask, every state at position $t$, in every layer, is a function of $x_{1:t}$ and positions only.

*Proof.* Induction on sublayers. True for embeddings. MLP and LN act on one position. Masked attention at $t$ takes as inputs only states at positions $i \le t$, which by hypothesis depend on $x_{1:i}$. $\square$

The loss $-\sum_t \log q(x_{t+1}\mid x_{1:t})$ is therefore a legitimate sequential likelihood, computed in parallel.

## Positions, and deriving RoPE

The previous lesson showed attention ignores order. The original remedy adds a position-dependent vector to each embedding. The widely used **rotary position embedding**, RoPE (Su et al., 2021), instead transforms queries and keys, and can be derived from a requirement.

We want position-dependent linear maps $U_m$, preserving norms, such that the score between a query at position $m$ and a key at position $n$ depends on positions only through $n - m$:

$$
(U_m q)^\top (U_n k) = g(q, k, n-m).
$$

Take $U_m$ orthogonal and $U_0 = I$. Setting $m=0$ shows $g(q,k,r) = q^\top U_r k$, so $U_m^\top U_n = U_{n-m}$. With $n = m+1$ this reads $U_{m+1} = U_m U_1$, hence $U_m = U_1^{\,m}$. An orthogonal matrix with determinant $+1$ in even dimension is, in a suitable orthonormal basis, block diagonal with $2\times2$ rotations. The change of basis can be absorbed into $W_Q$ and $W_K$. So without loss of generality (given those choices), split the coordinates into pairs and rotate pair $j$ by angle $m\theta_j$.

Writing each pair as a complex number, the score becomes

$$
\mathrm{Re}\sum_{j}
q_j\, \overline{k_j}\, e^{i(m-n)\theta_j}.
$$

Shifting every position by the same constant leaves all scores unchanged. Values are not rotated, so the attention layer as a whole depends only on relative offsets. The usual frequencies are geometric, $\theta_j = 10000^{-2j/d_k}$ for $j = 0,\dots,d_k/2-1$: fast rotations resolve neighbouring positions and slow ones encode long range. As a function of the offset the score is a trigonometric sum whose amplitudes depend on content, rather like a spectral representation of a kernel, except that it need not be even in the offset.

## Counting parameters

Ignore biases. Per block, the maps $W_Q, W_K, W_V, W_O$ total $4d^2$. An MLP of width $4d$ has $8d^2$. The norms contribute only $O(d)$. So

$$
N \approx 12\,L d^2 + |\mathcal V|\, d,
$$

where the last term is the embedding table, assuming $W_U$ reuses it. For $L=96$, $d = 12288$, $|\mathcal V| = 50257$ (the GPT-3 configuration) this gives about $1.75\times10^{11}$.

Note that $N$ does not involve the number of heads or the context length. Variants with other MLP designs change the constant.

## Counting compute

Count a multiplication and an addition as two floating-point operations (flops). Each weight matrix in a block is applied once per token, costing about $2N$ flops per token for the forward pass. Attention additionally forms $n^2$ scores and weighted sums. Exploiting the causal mask, position $t$ costs $4td$ flops per layer (scores plus values, all heads), so a sequence costs about $2n^2 d L$. The ratio of this to the matrix-weight cost $24 L d^2 n$ is

$$
\frac{n}{12\,d}.
$$

Attention's quadratic term is minor until $n$ approaches $12d$, then dominates. A backward pass costs about twice a forward pass, giving the rule of thumb of $6N$ flops per training token.

In generation, keys and values of past tokens are stored (the **KV cache**) so each new token costs $2N + 4tdL$ flops, at a memory cost of $2tdL$ numbers. Reading that memory is often the practical bottleneck.

## Limitations of this account

Real systems add variants: sparse attention patterns, keys and values shared across heads, MLPs replaced by mixtures of "expert" MLPs. None changes the logic of the causality proof, but several change the constants, and flop counts are a poor predictor of wall-clock time on their own.

```card
title: Relative position from rotations
body: 'Rotate query and key by angles proportional to their positions $m$ and $n$, and their inner product depends only on $m-n$: $R(m\theta)^\top R(n\theta) = R((n-m)\theta)$. That is RoPE.'
```

```quiz
question: |-
  A model has $N \approx 12Ld^2$. Keeping $d$ and $L$ fixed, the number of heads is doubled (so each head is half as wide). What happens to $N$?
options:
  - 'It doubles'
  - 'It halves'
  - 'It is essentially unchanged'
  - 'It grows by a factor of four'
answer: 2
explain: |-
  Each of $W_Q, W_K, W_V, W_O$ remains a $d \times d$ block in total, however it is partitioned.
```

```quiz
question: |-
  Which design change would break the guarantee that position t never sees future tokens, despite a causal attention mask?
options:
  - 'Replacing ReLU in the MLP by another pointwise nonlinearity'
  - 'Normalising each feature using its mean and variance across all positions of the sequence'
  - 'Using RoPE rather than additive position vectors'
answer: 1
explain: |-
  Statistics pooled over positions include future tokens. Layer norm is safe because it pools over coordinates of a single position.
```

```quiz
question: |-
  In RoPE, suppose all frequencies were equal, $\theta_j = \theta$. What is lost?
options:
  - 'Offsets differing by $2\pi/\theta$ become indistinguishable, and only one scale of distance is encoded'
  - 'The score no longer depends only on relative offset'
  - 'The rotations stop preserving norms'
answer: 0
explain: |-
  Relative dependence and orthogonality hold for any angles. A single frequency makes the positional factor periodic with one period.
```
