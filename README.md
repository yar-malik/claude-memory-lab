# Memory lab

"The model remembers you" is a product sentence. Underneath it are three
decisions, and this repo makes all three readable in about 150 lines you can run.

```sh
git clone https://github.com/yar-malik/claude-memory-lab.git
cd claude-memory-lab
node src/demo.mjs
```

> Built for the Yar Malik Vibe channel alongside the Claude Memory 2.0 video.
> This is our own implementation, written to show the mechanics — not a copy of
> anyone's system.

---

## The three decisions

Every memory feature, however it is marketed, has to answer these. Nothing else
about the design matters as much.

```mermaid
graph TD
  T[A turn arrives] --> R{Recall<br/>what is relevant?}
  R -->|scored, best first| B[Budget<br/>how much fits?]
  B --> C[Context for this turn]
  T --> W{Write<br/>is anything worth keeping?}
  W -->|yes| K{Kind?}
  K -->|fact| S[(Store)]
  K -->|preference| S
  K -->|event, decays| S
  S -.->|same thing, restated| SUP[Supersede,<br/>never duplicate]
  S -.->|old, unused, event| D[Decay out]
```

**1. What is worth keeping.** Not everything said. The repo splits memories into
three kinds because they behave differently:

| Kind | Example | Decays? |
|---|---|---|
| `fact` | ships videos on Fridays | no |
| `preference` | no emoji in commit messages | no |
| `event` | recorded the DeepSeek video | yes |

Store a preference as an event and it quietly evaporates. Store an event as a
fact and it becomes a lie the moment it stops being true.

**2. What comes back.** Recall is a **budget**, not a wish. Hand back everything
you ever stored and you have rebuilt the enormous conversation you were trying
to escape. Here it is 1,200 characters, best-scoring first, and things that do
not fit are simply left out.

**3. What is thrown away.** Events halve in weight every three weeks. Retrieval
counts as a use, so something recalled often gets easier to recall — otherwise
useful memories decay at the same rate as ones nobody has needed since the day
they were written.

---

## The failure nobody designs for

Contradiction. Someone says "no emoji in commits", and later "no emoji in
commits or PR titles". A naive store now holds both and answers with whichever
it happens to retrieve first.

```js
mem.remember("Hates emoji in commit messages", { kind: "preference" });
mem.remember("Hates emoji in commit messages and in PR titles", { kind: "preference" });
// -> 1 memory, updated. Not 2.
```

Restating something close enough **supersedes** it. That single rule is the
difference between a memory that gets sharper and one that gets noisier.

---

## What the demo prints

```
stored: 5
after restating one preference: 5 (not 6 — it superseded)

recall for: "how long should the video be?"
  0.350  [fact]        Ships videos on Fridays
  0.350  [event]       Recorded the DeepSeek Harness video
  0.350  [preference]  Prefers 7 to 11 minute videos

recall for: "writing a commit message"
  0.380  [preference]  Hates emoji in commit messages and in PR titles

nothing relevant is returned for an unrelated turn: 0 memories

where word matching gives up:
  query: "what duration do we aim for" -> 0 memories
```

That last line is deliberate and worth more than the ones above it.

---

## The honest limitation

Retrieval here is **word overlap**. Ask "what duration do we aim for" and it
returns nothing, even though "prefers 7 to 11 minute videos" is the answer,
because the two share no words.

That is precisely where embeddings stop being a buzzword and start being the
fix. The reason to build the crude version first: **every decision above is
unchanged by that swap.** Budget, decay, supersede, kinds — all identical
whether similarity comes from word overlap or a vector database. Reach for
embeddings when retrieval is the thing failing, not before, and you will still
have to make these three decisions yourself.

Two smaller deliberate choices, both visible in [`src/memory.mjs`](src/memory.mjs):

- **Scoring is asymmetric.** It asks how much of the *query* a memory covers,
  not how similar two strings are. A long memory should not be punished for
  knowing more than the question asked.
- **Plurals are folded.** Without it, "commit message" misses a memory about
  "commit messages" — the most infuriating way for recall to fail.

## Licence

MIT — see [LICENSE](LICENSE).
