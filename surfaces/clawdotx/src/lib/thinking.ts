/** Words for the strip that shows while a turn is in flight.
 *
 * All gerunds, so the shape is uniform and the line never reflows as it swaps. The
 * register is deliberately warm-but-competent — the brand voice is 亲近但不幼稚 /
 * 聪明但不炫技, so: no exclamation, no emoji, nothing that claims more than "working
 * on it". Kitchen and knot metaphors carry most of it; they suggest effort taking
 * time, which is exactly what the user is waiting through. */
const WORDS = [
  "Pondering",
  "Noodling",
  "Mulling",
  "Percolating",
  "Simmering",
  "Brewing",
  "Marinating",
  "Untangling",
  "Wrangling",
  "Puzzling",
  "Ruminating",
  "Digesting",
  "Tinkering",
  "Deliberating",
  "Cogitating",
  "Musing",
  "Hatching",
  "Assembling",
  "Sifting",
  "Whittling",
  "Chewing",
  "Plotting",
  "Unfurling",
  "Distilling",
] as const;

/** Picked once per turn and held in the store — deriving it during render would
 *  reshuffle on every streamed token. */
export function pickThinkingWord(): string {
  return WORDS[Math.floor(Math.random() * WORDS.length)];
}
