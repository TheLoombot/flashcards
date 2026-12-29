// Tiny set for trying out quiz mode: the answer is the same as the clue.
const data = [["cat", "cat"], ["dog", "dog"], ["sun", "sun"], ["red", "red"], ["map", "map"]];

export default {
  id: "test",
  frontLabel: "Word", backLabel: "Same word",
  title: "Test (5 short words)",
  description: "Five short words where the answer matches the clue. For testing quiz mode.",
  cards: data.map(([front, back, mnemonic]) => ({ front, back, mnemonic })),
};
