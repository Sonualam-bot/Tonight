import { OPTION_COUNT } from "./game.ts";

/** One question: both players pick their own answer, and it is a match if they pick the same. */
export type Question = {
  id: string;
  text: string;
  /** Exactly four, so the type matches OPTION_COUNT and option numbers 0-3. */
  options: readonly [string, string, string, string];
};

/**
 * The fixed question bank. Light and warm on purpose: no question should be able to
 * start a fight. AI-generated questions replace this later; the game only needs ids.
 */
export const QUESTIONS: readonly Question[] = [
  { id: "perfect-sunday", text: "Perfect Sunday?", options: ["Brunch out", "Lazy at home", "A long walk or hike", "Movie marathon"] },
  { id: "dream-trip", text: "Dream trip together?", options: ["Beach and sunsets", "Mountains and snow", "A big city", "A road trip, no plan"] },
  { id: "date-night", text: "Ideal date night?", options: ["Fancy dinner", "Cooking together", "Live music or comedy", "Takeaway and a film"] },
  { id: "comfort-food", text: "Go-to comfort food?", options: ["Pizza", "Noodles or ramen", "Something sweet", "A home-cooked classic"] },
  { id: "morning-or-night", text: "Morning person or night owl?", options: ["Up with the sun", "A slow morning", "Best after dark", "Depends on the coffee"] },
  { id: "superpower", text: "Which superpower would you pick?", options: ["Teleporting", "Reading minds", "Pausing time", "Flying"] },
  { id: "rainy-day", text: "Rainy day plan?", options: ["Blanket and a book", "Board games", "Baking something", "Nap, obviously"] },
  { id: "pet", text: "If we got a pet?", options: ["A dog", "A cat", "Something small, like a rabbit", "A plant counts"] },
  { id: "music-in-car", text: "Who controls the music in the car?", options: ["Me", "You", "We take turns", "Silence, please"] },
  { id: "celebrate", text: "Best way to celebrate good news?", options: ["A nice dinner out", "Tell everyone", "Quiet night, just us", "Plan a trip"] },
  { id: "holiday-pace", text: "On holiday, we should...", options: ["Plan every day", "Plan nothing", "One plan a day", "Just find good food"] },
  { id: "first-thing-new-city", text: "First thing to do in a new city?", options: ["Find the best food", "Walk everywhere", "See the famous sights", "Find a rooftop view"] },
  { id: "chores", text: "Chore you'd happily take forever?", options: ["Cooking", "Dishes", "Laundry", "Grocery shopping"] },
  { id: "gift", text: "Best kind of gift?", options: ["Something handmade", "An experience together", "Something I mentioned once", "A surprise trip"] },
  { id: "movie-genre", text: "Movie night pick?", options: ["Comedy", "Thriller", "Romance", "Animated"] },
  { id: "season", text: "Favourite season?", options: ["Spring", "Summer", "Autumn", "Winter"] },
  { id: "drink", text: "Order at a café?", options: ["Coffee", "Tea", "Hot chocolate", "Something cold"] },
  { id: "weekend-away", text: "Surprise weekend away. Where?", options: ["A cabin in the woods", "A beach town", "A city we've never seen", "A spa, no phones"] },
  { id: "game-night", text: "Game night: what are we playing?", options: ["Cards", "A board game", "Video games", "Charades"] },
  { id: "love-language", text: "What makes you feel most loved?", options: ["Kind words", "Time together", "Little surprises", "A long hug"] },
];

/**
 * Picks `count` different questions in random order.
 *
 * @param count - How many questions; must not exceed the bank.
 * @param random - Returns a number in [0, 1). Defaults to Math.random; tests pass their own.
 * @returns The chosen question ids.
 */
export function pickQuestionIds(count: number, random: () => number = Math.random): string[] {
  if (count > QUESTIONS.length) {
    // A programming mistake, not a player action, so failing loudly is right.
    throw new Error(`asked for ${count} questions, but the bank has ${QUESTIONS.length}`);
  }

  // Fisher-Yates shuffle on a copy: every order is equally likely, and the bank is untouched.
  const ids = QUESTIONS.map((question) => question.id);
  for (let i = ids.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [ids[i], ids[j]] = [ids[j], ids[i]];
  }
  return ids.slice(0, count);
}

/**
 * Finds a question by id.
 *
 * @param id - A question id, e.g. from a game's `questionIds`.
 * @returns The question, or `undefined` if there is none with that id.
 */
export function findQuestion(id: string): Question | undefined {
  return QUESTIONS.find((question) => question.id === id);
}

// Fails at startup (and in tests) if a question ever disagrees with the game's option count.
if (QUESTIONS.some((question) => question.options.length !== OPTION_COUNT)) {
  throw new Error(`every question must have ${OPTION_COUNT} options`);
}
