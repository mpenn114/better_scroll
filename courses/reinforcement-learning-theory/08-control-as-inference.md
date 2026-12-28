---
title: Control as inference, KL control and RLHF
summary: 'Penalising divergence from a reference policy turns control into a generalised Bayes update, which yields DPO for preference data.'
minutes: 13
---

## A variational identity

For a reference distribution $\pi_0$ on actions, a function $Q$ and temperature $\tau>0$,

$$
\begin{aligned}
\max_\pi\big\{&\mathbb E_\pi Q-\tau\,\mathrm{KL}(\pi\|\pi_0)\big\}\\
&=\tau\log\sum_a\pi_0(a)e^{Q(a)/\tau},
\end{aligned}
$$

attained uniquely at $\pi^*(a)\propto\pi_0(a)e^{Q(a)/\tau}$. The proof is one line: with $Z$ the sum, the bracket equals $\tau\log Z-\tau\,\mathrm{KL}(\pi\|\pi^*)$.

You know this as the Gibbs variational principle. With $Q/\tau$ a log likelihood it says the posterior maximises the evidence lower bound. With $Q/\tau$ minus a scaled loss it gives the generalised posterior of Bissiri, Holmes and Walker (2016).

## Maximum-entropy RL

Apply this at every time step. The **KL-regularised** objective is

$$
\mathbb E_\pi\sum_t\gamma^t\big[r(s_t,a_t)-\tau\,\mathrm{KL}_{s_t}\big],
$$

where $\mathrm{KL}_s$ is the divergence of $\pi(\cdot\mid s)$ from $\pi_0(\cdot\mid s)$. With uniform $\pi_0$ this is, up to a constant, an entropy bonus, hence **maximum-entropy RL**. The optimality operator becomes

$$
\begin{aligned}
(T_\tau V)(s)=\tau\log\sum_a&\pi_0(a\mid s)\\
&\times e^{Q_V(s,a)/\tau},
\end{aligned}
$$

with $Q_V=r+\gamma PV$. The max has been replaced by a log-sum-exp, which is still monotone and satisfies the shift property, so $T_\tau$ is a $\gamma$-contraction. The optimal policy is stochastic, unique and smooth in $r$, and $\tau\to0$ recovers the ordinary maximum over the support of $\pi_0$.

## Control as inference

Take a finite horizon, $\gamma=1$, and shift rewards so $r\le0$. Introduce binary "optimality" variables with $\Pr(O_t=1\mid s_t,a_t)=e^{r(s_t,a_t)/\tau}$. Conditioning a trajectory $\xi$ on all $O_t=1$ gives

$$
\begin{aligned}
p(\xi\mid O)\propto p(s_1)\prod_t\;&\pi_0(a_t\mid s_t)\,e^{r_t/\tau}\\
&\times P(s_{t+1}\mid s_t,a_t).
\end{aligned}
$$

With deterministic dynamics this posterior is exactly the maximum-entropy optimal trajectory law. With stochastic dynamics it is not: conditioning on success also tilts the *transitions*, as if you could influence the dice. The result is optimistic, risk-seeking behaviour. The repair is variational: restrict the approximating family to trajectory laws that keep the true $p(s_1)$ and $P$ and vary only the policy. The evidence lower bound is then precisely $1/\tau$ times the KL-regularised return (Levine, 2018).

A related structure is Todorov's **linearly solvable MDP** (2006), where you choose the next-state law $u(\cdot\mid s)$ directly and pay $q(s)+\mathrm{KL}(u\|p)$. The same identity gives, for $z=e^{-V}$, the *linear* equation

$$
z(s)=e^{-q(s)}\sum_{s'}p(s'\mid s)\,z(s').
$$

It is the discrete analogue of the Cole-Hopf transformation, and Kappen's path integral control (2005) exploits the continuous version: a Hamilton-Jacobi-Bellman equation becomes linear and solvable by Feynman-Kac sampling.

## Learning the reward from preferences

In a **language model**, $\pi(y\mid x)$ is the probability of a response $y$ to a prompt $x$, built token by token (a token is a word fragment) by a neural network. Good behaviour is hard to write as a reward, so people compare pairs of responses. The **Bradley-Terry** model (1952) posits

$$
\Pr(y_1\succ y_2\mid x)=\sigma\big(r(x,y_1)-r(x,y_2)\big),
$$

with $\sigma(u)=1/(1+e^{-u})$. Fitting $r$ is logistic regression with a network for the linear predictor. Only differences are identified: adding any function of $x$ to $r$ changes nothing.

**RLHF**, RL from human feedback (Christiano and colleagues, 2017; Ouyang and colleagues, 2022), fits such an $r$, then maximises

$$
\mathbb E_{y\sim\pi}\,r(x,y)-\beta\,\mathrm{KL}\big(\pi\,\|\,\pi_{\rm ref}\big),
$$

typically with PPO, where $\pi_{\rm ref}$ is the model before preference training. By the identity, the unrestricted optimum is

$$
\pi^*(y\mid x)=\frac{\pi_{\rm ref}(y\mid x)\,e^{r(x,y)/\beta}}{Z(x)}.
$$

## Direct preference optimisation

**DPO** (Rafailov and colleagues, 2023) reads this backwards. Solve for the reward:

$$
r(x,y)=\beta\log\frac{\pi^*(y\mid x)}{\pi_{\rm ref}(y\mid x)}+\beta\log Z(x).
$$

Substitute into Bradley-Terry. The intractable $Z(x)$, a sum over all responses, cancels in the difference. Writing $\ell_\theta(y)=\log\pi_\theta(y\mid x)/\pi_{\rm ref}(y\mid x)$, fit the policy directly by minimising

$$
-\,\mathbb E\log\sigma\big(\beta[\ell_\theta(y_w)-\ell_\theta(y_l)]\big)
$$

over preferred and rejected pairs $(y_w,y_l)$. No separate reward model and no sampling during training.

## Where the equivalence ends

The derivation assumes that $\pi_\theta$ can represent any distribution and that preferences follow Bradley-Terry with one common $r$. With finite data and a restricted class, fitting a reward then optimising, and fitting the policy directly, give different answers. The loss constrains ratios only on the pairs observed, and if those are separable it keeps rewarding larger differences; early stopping does real regularising work. Heterogeneous raters are averaged into a model that may describe none of them.

The KL term is a prior in *function space*. It is not weight decay towards the reference weights, which penalises parameter distance: a tiny weight change can move the distribution a lot, and a large one not at all. Finally, $r$ is an estimate, and optimising hard against it exploits its errors. Gao, Schulman and Hilton (2023) documented empirically that true quality can rise and then fall as optimisation pressure against a proxy reward grows.

## Preferences from a random utility

Bradley-Terry has a latent variable story. Suppose a rater perceives quality $U_i=r(x,y_i)+G_i$ with independent standard Gumbel $G_i$ and picks the larger. A difference of independent Gumbels is logistic, so $\Pr(U_1>U_2)=\sigma(r_1-r_2)$. With many responses this is the softmax choice rule of Luce and of Plackett-Luce. It also exposes the assumptions: one scalar quality, independent noise of constant scale, and hence no intransitive cycles. If raters judge on several criteria and weigh them differently, majority preferences can cycle, and no $r$ reproduces them. A probit (Thurstone) model changes the link but not this limitation.

## What the DPO gradient does

Let $u=\beta[\ell_\theta(y_w)-\ell_\theta(y_l)]$. For one pair, the gradient of the loss is

$$
\begin{aligned}
\nabla_\theta L=-\beta\,&\big(1-\sigma(u)\big)\\
&\times\big[\nabla\log\pi_\theta(y_w)\\
&\quad-\nabla\log\pi_\theta(y_l)\big].
\end{aligned}
$$

Compare the policy gradient of lesson 5: a score multiplied by a signal. Here the winner is pushed up and the loser down, weighted by how surprised the current model is by the label. It is ordinary logistic regression with offset $\log\pi_{\rm ref}$ terms. Note that only the *difference* is controlled. Both log-probabilities can fall together, with the lost mass moving to responses that appear in no pair. A normalised model cannot lower everything, but it can move mass somewhere you never looked.

Contrast the data distributions too. PPO-based RLHF samples from the current policy and asks the reward model about those responses, so it sees its own mistakes but may query $r$ far from where $r$ was trained. DPO uses a fixed set of pairs, so it is an **offline** method, with the coverage problem familiar from fitted iteration in lesson 4.

## The thread through the course

The operator $T_\tau$ is Bellman's from lesson 1 with a soft maximum. The optimal policy has the exponential-tilt form of the natural gradient step in lesson 5, where each iteration was itself a small KL-regularised improvement. Probability matching in lessons 6 and 7 is another place where a posterior serves as a policy, although there the randomness reflects uncertainty about the model, whereas here it is chosen by a penalty with a temperature you set. Keep the two apart: maximum-entropy exploration is undirected dithering, and on the chain of lesson 7 it is no better than uniform until reward has been seen.

## Choosing the temperature

The parameter $\beta$ plays the role of an inverse learning rate in a generalised posterior, and it is not identified by the preference data alone: in DPO it multiplies the log ratio, so for a fully flexible policy changing $\beta$ simply rescales how far $\pi_\theta$ must move to give the same preference probabilities. Small $\beta$ allows large departures from the reference. In practice it is chosen by evaluating the resulting model, and its effect depends on the optimiser and on early stopping as much as on the formula.

```card
title: The partition function that vanishes
body: |-
  The KL-regularised optimal policy involves a sum over every possible response. Because preferences depend only on reward differences, DPO never computes it.
```

```quiz
question: |-
  With stochastic dynamics, why does exact conditioning on optimality give the wrong controller?
options:
  - 'The prior over actions is improper'
  - 'It also reweights transition probabilities, which the agent cannot choose'
  - 'The likelihood exceeds one'
  - 'Conditioning destroys the Markov property'
answer: 1
explain: |-
  The posterior path law remains Markov but its transitions are tilted towards lucky outcomes. A ticket buyer conditioned on winning believes buying is an excellent policy.
```

```quiz
question: |-
  In $\pi^*\propto\pi_{\rm ref}e^{r/\beta}$, a response has $\pi_{\rm ref}(y\mid x)=0$ but the largest reward. What is $\pi^*(y\mid x)$?
options:
  - '$1$ as $\beta\to0$'
  - 'Positive for every $\beta>0$'
  - '$0$ for every $\beta>0$'
  - 'Undefined'
answer: 2
explain: |-
  The KL penalty is infinite off the support of the reference. As $\beta\to0$ the policy concentrates on the best responses within that support.
```

```quiz
question: |-
  You add $c(x)$, depending only on the prompt, to every reward. What changes?
options:
  - 'The KL-regularised optimal policy changes'
  - 'Only the preference probabilities change'
  - 'Both the policy and the preference probabilities change'
  - 'Neither the policy nor the preference probabilities change'
answer: 3
explain: |-
  The constant cancels in Bradley-Terry differences and is absorbed into $Z(x)$.
```
