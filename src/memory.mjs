/**
 * A tiny memory layer, to make the tradeoffs visible.
 *
 * "The model remembers you" is a product sentence. Underneath, something has to
 * decide what is worth keeping, what to hand back on the next turn, and what to
 * throw away — and those three decisions are the whole design. This file is
 * small enough to read in one sitting and does all three explicitly.
 *
 * Deliberately dependency-free and file-backed: the point is to see the moving
 * parts, not to ship a database.
 */
import fs from "node:fs";
import path from "node:path";

const DEFAULTS = {
  /* Recall is a budget, not a wish. Hand back everything you ever stored and
     you have reinvented the long conversation you were trying to escape. */
  budgetChars: 1200,
  /* Below this, a memory is noise that survived. */
  minScore: 0.25,
  /* Halving time. A fact you last used two weeks ago should not outrank one
     from this morning purely by having been written first. */
  halfLifeDays: 21,
};

export class Memory {
  constructor(file, opts = {}) {
    this.file = file;
    this.opts = { ...DEFAULTS, ...opts };
    this.items = [];
    this.load();
  }

  load() {
    try {
      this.items = JSON.parse(fs.readFileSync(this.file, "utf8"));
    } catch {
      this.items = [];
    }
  }

  save() {
    fs.mkdirSync(path.dirname(this.file), { recursive: true });
    fs.writeFileSync(this.file, JSON.stringify(this.items, null, 1));
  }

  /**
   * Write. `kind` matters more than it looks:
   *   fact       stable, rarely changes    ("ships on Fridays")
   *   preference how they want things done ("no emoji in commits")
   *   event      happened once, decays     ("shipped v2 on the 3rd")
   *
   * A preference stored as an event evaporates; an event stored as a fact
   * becomes a lie the moment it stops being current.
   */
  remember(text, { kind = "fact", weight = 1 } = {}) {
    const clean = String(text || "").trim();
    if (!clean) return null;

    /* Supersede rather than accumulate. Two contradictory memories is the
       failure people actually hit: it kept the old one AND the new one, and
       then answered with whichever it happened to retrieve. */
    /* Symmetric here on purpose: superseding asks whether these two are the
       same memory, not whether one answers the other. */
    const near = this.items.find(
      (m) => m.kind === kind &&
        Math.min(overlap(m.text, clean), overlap(clean, m.text)) > 0.5,
    );
    if (near) {
      near.text = clean;
      near.updated = Date.now();
      near.hits = (near.hits || 0) + 1;
      this.save();
      return near;
    }

    const item = {
      id: Math.random().toString(36).slice(2, 10),
      text: clean,
      kind,
      weight,
      created: Date.now(),
      updated: Date.now(),
      hits: 0,
    };
    this.items.push(item);
    this.save();
    return item;
  }

  /** Forget on purpose. A memory system with no delete is a liability. */
  forget(id) {
    const before = this.items.length;
    this.items = this.items.filter((m) => m.id !== id);
    if (this.items.length !== before) this.save();
    return before - this.items.length;
  }

  /**
   * Read. Scores every memory against the incoming turn and returns as many as
   * fit the budget, best first.
   */
  recall(query, { budgetChars = this.opts.budgetChars } = {}) {
    const scored = this.items
      .map((m) => ({ m, score: this.score(m, query) }))
      .filter((x) => x.score >= this.opts.minScore)
      .sort((a, b) => b.score - a.score);

    const out = [];
    let used = 0;
    for (const { m, score } of scored) {
      if (used + m.text.length > budgetChars) continue;
      out.push({ ...m, score: Number(score.toFixed(3)) });
      used += m.text.length;
    }
    /* Retrieval is a use. Something recalled often should get easier to
       recall — otherwise the useful memories decay at the same rate as the
       ones nobody has needed since the day they were written. */
    out.forEach((o) => {
      const live = this.items.find((m) => m.id === o.id);
      if (live) live.hits = (live.hits || 0) + 1;
    });
    if (out.length) this.save();
    return out;
  }

  score(m, query) {
    const rel = overlap(m.text, query);

    /* Preferences and facts do not go stale the way events do. */
    const decays = m.kind === "event";
    const days = (Date.now() - (m.updated || m.created)) / 86400000;
    const freshness = decays ? Math.pow(0.5, days / this.opts.halfLifeDays) : 1;

    const used = Math.min(1, (m.hits || 0) / 5);

    /* Relevance dominates; the rest only breaks ties. A memory that is not
       about the current turn should not surface because it is popular. */
    return rel * (0.7 + 0.3 * used) * freshness * (m.weight || 1);
  }
}

/* Word overlap, deliberately crude: swap in embeddings and every tradeoff
   above stays exactly the same, which is the point of keeping it readable.
 *
 * Two details that matter more than the algorithm:
 *
 * 1. It is asymmetric. We ask "how much of the QUERY does this memory cover",
 *    not "how similar are these two strings". A long memory should not be
 *    punished for containing more than the question asked.
 * 2. Plurals are folded. Without it, "commit message" misses a memory about
 *    "commit messages", which is the single most infuriating way for a recall
 *    system to fail.
 */
const STOP = new Set("a an the and or but if then of to in on for with is are was were be been it this that i you my your we our how what when should about".split(" "));
const stem = (w) => (w.length > 3 && w.endsWith("s") && !w.endsWith("ss") ? w.slice(0, -1) : w);
function words(s) {
  return new Set(
    String(s).toLowerCase().replace(/[^a-z0-9\s]/g, " ").split(/\s+/)
      .filter((w) => w.length > 2 && !STOP.has(w))
      .map(stem),
  );
}
function overlap(memory, query) {
  const M = words(memory), Q = words(query);
  if (!M.size || !Q.size) return 0;
  let shared = 0;
  for (const w of Q) if (M.has(w)) shared++;
  /* Share of the query that this memory speaks to. */
  return shared / Q.size;
}
