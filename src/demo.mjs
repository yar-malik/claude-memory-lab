/* Run: node src/demo.mjs — shows what is kept, what is handed back, and what
   is deliberately left out. */
import { Memory } from "./memory.mjs";
import fs from "node:fs";

fs.rmSync("memory/demo.json", { force: true });
const mem = new Memory("memory/demo.json");

mem.remember("Ships videos on Fridays", { kind: "fact" });
mem.remember("Wants scripts checked before recording, never after", { kind: "preference" });
mem.remember("Hates emoji in commit messages", { kind: "preference" });
mem.remember("Recorded the DeepSeek Harness video", { kind: "event" });
mem.remember("Prefers 7 to 11 minute videos", { kind: "preference" });

console.log("stored:", mem.items.length);

/* Supersede: the same preference, changed. Should replace, not duplicate. */
mem.remember("Hates emoji in commit messages and in PR titles", { kind: "preference" });
console.log("after restating one preference:", mem.items.length, "(not 6 — it superseded)");

console.log("\nrecall for: \"how long should the video be?\"");
for (const m of mem.recall("how long should the video be")) {
  console.log(`  ${m.score.toFixed(3)}  [${m.kind}]  ${m.text}`);
}

console.log("\nrecall for: \"writing a commit message\"");
for (const m of mem.recall("writing a commit message for this change")) {
  console.log(`  ${m.score.toFixed(3)}  [${m.kind}]  ${m.text}`);
}

console.log("\nnothing relevant is returned for an unrelated turn:");
console.log(" ", mem.recall("what is the capital of France").length, "memories");

/* The honest bit. Word overlap only fires when words are shared, so a question
   that means the same thing in different words retrieves nothing. This is the
   exact point where embeddings stop being a buzzword and start being the fix —
   and every decision above it (budget, decay, supersede, kinds) is unchanged
   by that swap, which is why they are worth understanding separately. */
console.log("\nwhere word matching gives up:");
console.log("  query: \"what duration do we aim for\" ->",
  mem.recall("what duration do we aim for").length, "memories");
console.log("  (means the same as the question above, shares no words)");
