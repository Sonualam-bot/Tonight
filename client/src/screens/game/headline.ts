import type { RoundView } from "@tonight/shared";

/** The languages a headline can be in. `hi-Latn` is Hinglish: Hindi written in Latin letters. */
export type HeadlineLanguage = "en" | "hi-Latn";

/** A headline and its language, so the page can set `lang` and screen readers pronounce it right. */
export type Headline = { text: string; lang: HeadlineLanguage };

/** How the score felt, from best to most surprising. */
type Mood = "perfect" | "close" | "tuned" | "surprised" | "opposite";

/**
 * Every line in every language. Each language says it its own way, not as a translation:
 * a line that is playful in Hinglish often sounds flat word for word in English, and the other
 * way round. Warm, never a judgement: different answers are something to talk about.
 */
const LINES: Record<Mood, Record<HeadlineLanguage, string>> = {
  perfect: {
    en: "Two bodies, one soul.",
    "hi-Latn": "Do jism, ek jaan!",
  },
  close: {
    en: "Almost one heartbeat.",
    "hi-Latn": "Bina kahe sab samajh gaye!",
  },
  tuned: {
    en: "Your hearts are humming the same tune.",
    "hi-Latn": "Dil ki dhun aaj match ho gayi!",
  },
  surprised: {
    en: "Every surprise, a new reason to fall for you.",
    "hi-Latn": "Abhi toh kahaani shuru hui hai!",
  },
  opposite: {
    en: "Two different songs, one beautiful melody.",
    "hi-Latn": "Tum chai, main coffee, phir bhi perfect jodi!",
  },
};

/** The order languages rotate in. */
const LANGUAGES: readonly HeadlineLanguage[] = ["en", "hi-Latn"];

/**
 * The headline for a finished game, in a language that rotates from game to game.
 *
 * @param rounds - Every round of the game.
 * @param matches - How many rounds matched.
 * @returns The line to show, and its language.
 */
export function headlineFor(rounds: RoundView[], matches: number): Headline {
  const lang = languageFor(rounds);
  return { text: LINES[moodOf(matches, rounds.length)][lang], lang };
}

/** Which line fits the score. With 5 rounds: 5, 4, 3, 1-2, then 0. */
function moodOf(matches: number, total: number): Mood {
  if (matches === total) return "perfect";
  if (matches === 0) return "opposite";
  if (matches === total - 1) return "close";
  // At least half: "matches / total >= 0.5", written without division.
  if (matches * 2 >= total) return "tuned";
  return "surprised";
}

/**
 * Picks the language from the answers themselves. Not random on purpose: a pure function of
 * the game gives the same language on both phones, after a reload, and on every re-render,
 * while still changing from one game to the next. Adding "yours + partner's" per round is
 * symmetric, so A and B get the same sum even though their views are mirrored.
 */
function languageFor(rounds: RoundView[]): HeadlineLanguage {
  const sum = rounds.reduce((total, round) => total + round.yourAnswer + round.partnerAnswer, 0);
  return LANGUAGES[sum % LANGUAGES.length];
}
