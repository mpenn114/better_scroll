---
title: What attention can and cannot compute
summary: Depth lets attention heads compose into circuits such as induction heads, and generating intermediate tokens adds serial computation.
minutes: 13
---

Universal approximation is cheap: a big enough network can fit any function on a finite domain. The useful questions concern a **fixed** network applied to inputs of **growing** length. There the architecture imposes real constraints.

## One layer: a function of pairs

Take a single attention layer with no MLP. The logits at position $t$ are

$$
z_t = B x_t + \sum_{j\le t} a_{tj}\, C x_j ,
$$

where $x_j$ is the one-hot vector of token $j$, $B$ is a bigram table (current token to next), and $C$ maps an attended token to a logit update (one such term per head). The score of $j$ is computed from token $t$ and token $j$ (and their positions); other tokens enter only through the softmax normaliser. Elhage et al. (2021) describe this as a model of "skip-trigrams": source token, then current token, predicts next token.

The score of position $j$ cannot depend on what stands at $j-1$. Without positional information the limitation is stark.

**Proposition.** With one attention layer, no positional information, and any tokenwise maps before and after, the output at the last position depends only on the last token and the multiset of context tokens.

This is the equivariance result of lesson 2. So the contexts ABCDA and CBADA receive identical predictions, although "what followed the last A?" has answer B in one and D in the other.

## Two layers: the induction head

An **induction head** implements the rule: having seen $\dots AB \dots A$, predict $B$. Here is an explicit two-layer construction.

*Head 1* (previous-token head). At each position $j$, attend to $j-1$, using positional information, and write the identity of $x_{j-1}$ into an unused subspace of the residual stream. Position $j$ now holds the pair $(x_{j-1}, x_j)$.

*Head 2*. Let the query at $t$ encode $x_t$ and the key at $j$ encode the stored $x_{j-1}$, with value $x_j$. With one-hot codes and inverse temperature $\beta$,

$$
a_{tj} \propto \exp\big(\beta\, \mathbf 1[x_{j-1} = x_t]\big).
$$

As $\beta\to\infty$ the output is the empirical distribution of the tokens that followed earlier occurrences of $x_t$. It is a bigram model estimated from the context alone.

The second head's keys are built from the first head's output. This is called **composition**, and a set of components wired this way is called a **circuit**. Depth is what permits it: heads within one layer see the same input and cannot read each other.

Note the fallback: if there is no match, all scores are equal and the output is the unigram distribution of the context. Softmax must attend to something.

Olsson et al. (2022) found that induction heads appear abruptly during training, at about the same time as a sharp improvement in in-context prediction. Their causal evidence is strong for small attention-only models and largely correlational for large ones. The construction above is a theorem about what is possible; that training finds it is an empirical observation.

## A provable limitation

Consider **parity**: is the number of ones in a bit string odd? Flipping any one bit flips the answer.

**Theorem** (in the spirit of Hahn, 2020). Fix the parameters and depth $L$. Suppose attention scores are bounded by $B$ in absolute value, and values, MLPs and normalisations are bounded and Lipschitz on the relevant domain. Consider unmasked attention over $n$ positions. Changing one input token at position $i$ changes the state at every other position by $O(1/n)$.

```derivation
title: Sketch of the proof
---
Each weight satisfies $a_{tj} \le e^{2B}/n$, since numerator is at most $e^B$ and the denominator at least $ne^{-B}$.

Induct on layers. Suppose that before a layer, the state at $i$ has changed by $O(1)$ and all others by $O(1/n)$. Take a query at $t \ne i$. Its own state moved by $O(1/n)$, so each score moves by $O(1/n)$, except the score of key $i$, which moves by at most $2B$. The new weights differ from the old by $O(1/n)$ in total variation: small relative changes elsewhere, plus a change of $O(1/n)$ in the mass on $i$.

The values moved by $O(1)$ at $i$, which carries weight $O(1/n)$, and by $O(1/n)$ elsewhere. So the weighted average moves by $O(1/n)$. Lipschitz tokenwise maps preserve the orders.
```

So a readout at a position other than $i$ cannot change by a fixed margin: a fixed network cannot compute parity with confidence bounded away from chance for all $n$. The constants grow with $B$ and $L$, so this is asymptotic, not a statement about length 20.

The hypotheses matter. Chiang and Cholak (2022) gave constructions that circumvent Hahn's arguments, including one using layer normalisation, which is not uniformly Lipschitz near a constant vector, to keep the output confident at any length.

There are also complexity-theoretic ceilings. Merrill and Sabharwal (2023) showed that transformers whose arithmetic uses $O(\log n)$ bits can be expressed in a first-order logic with majority quantifiers, placing them in the circuit class uniform $\mathsf{TC}^0$. One forward pass is highly parallel, with depth independent of $n$. (This is an upper bound. Parity lies inside $\mathsf{TC}^0$, so it is not excluded there; the theorem above concerns the narrower class with bounded scores and Lipschitz maps.) Problems believed to need serial computation, such as composing a long list of permutations of five objects (complete for $\mathsf{NC}^1$), are then out of reach unless $\mathsf{TC}^0 = \mathsf{NC}^1$.

## Chain of thought

A model that writes intermediate tokens before answering (**chain of thought**) is running a loop. Each token requires a forward pass, and its value feeds all later passes. With $m$ generated tokens, the longest chain of dependent computation grows from order $L$ to order $mL$.

Parity becomes easy: emit the running parity after each input bit. Each step needs only the previous emitted symbol and the current bit, a local operation. The same holds for composing permutations, writing the partial product at each step. Feng et al. (2023) prove results of this kind for evaluating arithmetic expressions and solving linear equations: constant-size transformers can solve them with intermediate steps, while bounded-depth, polynomial-size ones answering directly cannot, assuming standard complexity separations and limited precision.

State the claim carefully. Chain of thought **enlarges the class of computable functions per parameter** by allowing serial steps and a scratch memory. It does not follow that:

- training will find the right procedure;
- per-step errors are harmless (with independent error probability $\epsilon$, all $m$ steps are right with probability $(1-\epsilon)^m$);
- the written text reports the computation that produced the answer. Turpin et al. (2023) give examples where models were swayed by a planted bias and offered explanations that never mentioned it.

## Reading expressivity results

Each theorem fixes a precision model, a uniformity condition and a notion of success. An upper bound says no parameters work; a construction says some parameters work; neither says gradient descent will find them. It is the familiar gap between approximation error and estimation error, with a third term for optimisation.

```card
title: Two layers to copy a pattern
body: 'Without positions, one attention layer cannot tell ABCDA from CBADA. Compose two heads and the model can answer "what came after the last time I saw this?"'
```

```quiz
question: |-
  In the induction construction, what happens if both heads are placed in the same layer?
options:
  - 'Nothing changes, since heads in a layer run one after another'
  - 'The second head cannot form keys from the output of the first'
  - 'The previous-token head stops working'
  - 'The softmax weights no longer sum to one'
answer: 1
explain: |-
  Heads in one layer read the same residual stream in parallel. Composition requires one head to write before the other reads.
```

```quiz
question: |-
  The context is A B A C A, followed by a prediction, with an idealised induction head at large $\beta$. What does it output?
options:
  - 'C with probability 1'
  - 'B and C with probability one half each'
  - 'A with probability 1'
answer: 1
explain: |-
  Both earlier occurrences of A have equal scores, so their successors B and C are averaged.
```

```quiz
question: |-
  Which hypothesis of the $O(1/n)$ theorem fails if the attention temperature is allowed to shrink like $1/\log n$?
options:
  - 'The boundedness of attention scores'
  - 'The fixed depth'
  - 'The boundedness of values'
answer: 0
explain: |-
  Scores then grow with $n$, so one key can receive weight of order one however long the sequence is.
```
