import { OPTION_COUNT } from "./game.ts";

/** One question: both players pick their own answer, and it is a match if they pick the same. */
export type Question = {
  id: string;
  text: string;
  /** Exactly four, so the type matches OPTION_COUNT and option numbers 0-3. */
  options: readonly [string, string, string, string];
};

/**
 * The fixed question bank, written for couples who are still getting to know each other.
 * The rule: every question is about the player, never about a shared past ("who steals the
 * blanket?" needs history a new couple does not have). Light and a little flirty, never
 * something that could start a real fight. AI-generated questions replace this later.
 */
export const QUESTIONS: readonly Question[] = [
  // Nights in
  { id: "night-in", text: "Perfect night in?", options: ["Netflix and chill", "Snacks and a long chat", "Cooking something new", "Games and music"] },
  { id: "sweet-or-salty", text: "Sweet or salty?", options: ["Sweet, always", "Salty, always", "Sweet and salty together", "Depends on the mood"] },
  { id: "movie-pick", text: "Movie night pick?", options: ["Rom-com", "Thriller", "Something that makes me cry", "Animated, no shame"] },
  { id: "late-night-snack", text: "Late-night snack?", options: ["Maggi", "Ice cream", "Chocolate", "Fries"] },
  { id: "pizza-topping", text: "Pizza topping you'd defend?", options: ["Extra cheese", "Pineapple, yes really", "Spicy everything", "Just margherita"] },
  { id: "rainy-day", text: "Rainy day plan?", options: ["Chai and pakode", "Blanket and a series", "A long drive", "Nap, obviously"] },

  // Dates
  { id: "first-date", text: "Dream first-date vibe?", options: ["Coffee and a long talk", "Candlelit dinner", "Something fun, like bowling", "A walk with street food"] },
  { id: "date-night", text: "Ideal date night?", options: ["Fancy dinner", "Stargazing", "Arcade and milkshakes", "Picnic at sunset"] },
  { id: "dessert-date", text: "Sharing one dessert. Which?", options: ["Chocolate lava cake", "Tiramisu", "Waffles with everything", "Two spoons, one ice cream"] },
  { id: "dream-trip", text: "Dream getaway?", options: ["A beach and sunsets", "A snowy cabin", "A big city", "A road trip, no plan"] },
  { id: "photo", text: "Your photo style?", options: ["Cute selfies", "Silly faces", "Aesthetic and posed", "Candid, caught laughing"] },
  { id: "concert", text: "Concert you'd drag me to?", options: ["Bollywood night", "Indie gig", "EDM festival", "Ghazals and chai"] },

  // How you love
  { id: "love-language", text: "What makes you feel most liked?", options: ["Sweet words", "Time together", "Little surprises", "A long hug"] },
  { id: "texting-style", text: "Your texting style?", options: ["Lots of emojis", "Voice notes", "Memes, mostly", "Short but sweet"] },
  { id: "call-or-text", text: "Good night message: text or call?", options: ["A long call", "A sweet text", "A voice note", "A meme, then sleep"] },
  { id: "pet-name", text: "Pet names: yes or no?", options: ["Babe", "Something silly and unique", "Just my name, said nicely", "Ask me in a few months"] },
  { id: "flirt", text: "Best way to flirt with you?", options: ["Make me laugh", "Compliments", "Good food", "Remember the little things"] },
  { id: "green-flag", text: "Biggest green flag?", options: ["Replies on time", "Kind to waiters", "Makes plans", "Laughs at my jokes"] },

  // Little things
  { id: "morning-or-night", text: "Morning person or night owl?", options: ["Up with the sun", "A slow morning", "Best after dark", "Depends on the coffee"] },
  { id: "cafe-order", text: "Your café order?", options: ["Coffee", "Chai", "Bubble tea", "Whatever has cake"] },
  { id: "car-music", text: "Road trip: who controls the music?", options: ["Me", "You", "We take turns", "Duet, loudly"] },
  { id: "pet", text: "Dog person or cat person?", options: ["Dogs, all the way", "Cats, obviously", "Both!", "A plant is enough"] },
  { id: "weekend", text: "Perfect Sunday?", options: ["Brunch out", "Lazy at home", "A long walk", "Movie marathon"] },
  { id: "superpower", text: "Pick a superpower", options: ["Teleporting", "Pausing time", "Reading minds", "Unlimited snacks"] },
  { id: "dance", text: "Your song comes on. You...", options: ["Dance, no matter where", "Sing very badly", "Tap my foot, quietly", "Pretend I'm too cool"] },
  { id: "holiday-pace", text: "On a trip, you...", options: ["Plan every day", "Plan nothing", "One plan a day", "Just find good food"] },
  { id: "chai-or-coffee", text: "Chai or coffee?", options: ["Chai, forever", "Coffee, forever", "Both, depends on the hour", "Neither, juice please"] },
  { id: "spice-level", text: "Spice level?", options: ["No spice, please", "A little kick", "Proper teekha", "Bring tears to my eyes"] },
  { id: "gift", text: "Best kind of gift?", options: ["Something handmade", "An experience together", "Something I mentioned once", "Food, honestly"] },
  { id: "comfort-show", text: "Comfort show on repeat?", options: ["A sitcom", "A K-drama", "Anime", "Old Bollywood films"] },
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
