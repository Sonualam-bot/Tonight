import { OPTION_COUNT } from "./game.ts";

/** One question: both players pick their own answer, and it is a match if they pick the same. */
export type Question = {
  id: string;
  text: string;
  /** Exactly four, so the type matches OPTION_COUNT and option numbers 0-3. */
  options: readonly [string, string, string, string];
};

/**
 * The fixed question bank. Cute and a little flirty, but never something that could start
 * a real fight. AI-generated questions replace this later; the game only needs ids.
 */
export const QUESTIONS: readonly Question[] = [
  // Nights in
  { id: "night-in", text: "Perfect night in?", options: ["Netflix and chill", "Cuddles and snacks", "Cooking together", "Bath and candles"] },
  { id: "sweet-or-salty", text: "Sweet or salty?", options: ["Sweet, always", "Salty, always", "Sweet and salty", "Whatever you're eating"] },
  { id: "falls-asleep", text: "Who falls asleep first during the movie?", options: ["Me", "You", "Both, ten minutes in", "Neither, it's a good movie"] },
  { id: "couple-snack", text: "Pick our couple snack", options: ["Popcorn", "Ice cream", "Chocolate", "Fries at midnight"] },
  { id: "blanket-hog", text: "Who steals the blanket?", options: ["Me, proudly", "You, every night", "We both do", "We need two blankets"] },
  { id: "pizza-topping", text: "Our pizza, our rules. Topping?", options: ["Extra cheese", "Pineapple, yes really", "Spicy everything", "Half and half, obviously"] },
  { id: "sunday-morning", text: "Lazy Sunday morning?", options: ["Breakfast in bed", "Sleep till noon", "Pancakes together", "Coffee and cuddles"] },
  { id: "rainy-day", text: "Rainy day plan?", options: ["Blanket fort", "Board games", "Baking something", "Nap, obviously"] },

  // Us
  { id: "sorry-first", text: "Who says sorry first?", options: ["Me", "You", "Whoever's hungrier", "We just hug it out"] },
  { id: "love-language", text: "What makes you feel most loved?", options: ["Sweet words", "Time together", "Little surprises", "A long hug"] },
  { id: "pet-name", text: "Best pet name?", options: ["Babe", "Love", "Something silly only we get", "My actual name, said softly"] },
  { id: "first-to-text", text: "Who texts first in the morning?", options: ["Me", "You", "Whoever wakes up first", "We're in the same bed"] },
  { id: "cute-habit", text: "Cutest thing about us?", options: ["Our inside jokes", "How we fight over food", "Our weird little songs", "How we just get each other"] },
  { id: "fridge-raid", text: "Midnight fridge raid. Who started it?", options: ["Me", "You", "It was a team effort", "The fridge called us"] },
  { id: "better-cook", text: "Who's the better cook?", options: ["Me, clearly", "You, clearly", "We're great together", "Takeaway is the real chef"] },
  { id: "dance", text: "Our song comes on. We...", options: ["Dance in the kitchen", "Sing very badly", "Slow dance, cheesy", "Pretend we're too cool"] },
  { id: "surprise", text: "Best surprise from you?", options: ["A love note", "My favourite food", "A spontaneous date", "Just showing up"] },
  { id: "who-gets-lost", text: "Who gets us lost?", options: ["Me", "You", "The map app", "We never get lost (we do)"] },

  // Dates and dreams
  { id: "date-night", text: "Dream date night?", options: ["Candlelit dinner", "Stargazing", "Arcade and milkshakes", "Picnic at sunset"] },
  { id: "dream-trip", text: "Run away together to...", options: ["A beach and sunsets", "A snowy cabin", "A big city", "A road trip, no plan"] },
  { id: "first-dance", text: "Our first dance would be...", options: ["Slow and romantic", "Totally rehearsed", "Funny on purpose", "We'd just sway and laugh"] },
  { id: "pet", text: "If we got a pet?", options: ["A fluffy dog", "A grumpy cat", "Something tiny, like a hamster", "A plant counts"] },
  { id: "dessert-date", text: "Sharing one dessert. Which?", options: ["Chocolate lava cake", "Tiramisu", "Waffles with everything", "Two spoons, one ice cream"] },
  { id: "photo", text: "Our couple photo style?", options: ["Cute selfie", "Silly faces", "Fancy and posed", "Candid, caught laughing"] },
  { id: "holiday-pace", text: "On holiday, we should...", options: ["Plan every day", "Plan nothing", "One plan a day", "Just find good food"] },

  // Little things
  { id: "car-music", text: "Who controls the music in the car?", options: ["Me", "You", "We take turns", "Duet, loudly"] },
  { id: "cafe-order", text: "Our café order?", options: ["Two coffees", "Hot chocolates", "Bubble tea", "Whatever has cake"] },
  { id: "texting-style", text: "Your texting style with me?", options: ["Lots of emojis", "Voice notes", "Memes, mostly", "Short but sweet"] },
  { id: "morning-or-night", text: "Morning person or night owl?", options: ["Up with the sun", "A slow morning", "Best after dark", "Depends on the coffee"] },
  { id: "superpower", text: "Superpower for a day together?", options: ["Teleport anywhere", "Pause time", "Read each other's minds", "Unlimited snacks"] },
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
