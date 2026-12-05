import { useState } from "react";
import type { RoundView } from "@tonight/shared";
import type { FinishedGame } from "../../hooks/use-held-results.ts";
import { LeavePair } from "../../components/leave-pair.tsx";
import { optionLetter } from "../../components/option-letter.ts";
import { RoundProgress } from "../../components/round-progress.tsx";
import { ServerButton } from "../../components/server-button.tsx";
import { headlineFor } from "./headline.ts";

/** What the results screen needs from its parent. */
type ResultsScreenProps = {
  game: FinishedGame;
  /** The partner has already tapped Play again and is waiting in the new lobby. */
  partnerWaiting: boolean;
  /** Starts another game; returns whether it was sent. */
  onPlayAgain: () => boolean;
  /** Ends the pair; returns whether the request was sent. */
  onLeave: () => boolean;
};

/**
 * Where this phone is in the reveal. Local only: each partner flips at their own pace,
 * and the server already sent every answer, so there is nothing to ask it.
 * - `intro`: nothing shown yet.
 * - `round`: one round on screen; `flipped` says whether its answers are showing.
 * - `summary`: the score and every round.
 */
type RevealStep =
  | { kind: "intro" }
  | { kind: "round"; index: number; flipped: boolean }
  | { kind: "summary" };

/** The end of the game: answers are revealed one round at a time, then the score. */
export function ResultsScreen({ game, partnerWaiting, onPlayAgain, onLeave }: ResultsScreenProps) {
  const [step, setStep] = useState<RevealStep>({ kind: "intro" });
  const total = game.rounds.length;

  /** Moves to the next round, or to the summary after the last one. */
  function nextRound(index: number): void {
    const next = index + 1;
    setStep(next < total ? { kind: "round", index: next, flipped: false } : { kind: "summary" });
  }

  switch (step.kind) {
    case "intro":
      return (
        <RevealIntro total={total} onBegin={() => setStep({ kind: "round", index: 0, flipped: false })} />
      );
    case "round":
      return (
        <RoundReveal
          round={game.rounds[step.index]}
          index={step.index}
          total={total}
          flipped={step.flipped}
          partnerWaiting={partnerWaiting}
          onFlip={() => setStep({ ...step, flipped: true })}
          onNext={() => nextRound(step.index)}
        />
      );
    case "summary":
      return (
        <Summary game={game} partnerWaiting={partnerWaiting} onPlayAgain={onPlayAgain} onLeave={onLeave} />
      );
  }
}

/** Before the reveal: a moment of suspense. */
function RevealIntro({ total, onBegin }: { total: number; onBegin: () => void }) {
  return (
    <main className="screen">
      <p className="brand">Tonight</p>
      <section className="card card--blush">
        <p className="kicker">The reveal</p>
        <h1>All {total} answered.</h1>
        <p className="muted">Sit together, or call each other, and flip them one by one.</p>
      </section>
      <button className="button--primary" onClick={onBegin}>
        Start the reveal
      </button>
    </main>
  );
}

/** What one round of the reveal needs. */
type RoundRevealProps = {
  round: RoundView;
  /** Zero-based. */
  index: number;
  total: number;
  flipped: boolean;
  partnerWaiting: boolean;
  onFlip: () => void;
  onNext: () => void;
};

/** One round: the question first, then both answers on a tap. */
function RoundReveal({ round, index, total, flipped, partnerWaiting, onFlip, onNext }: RoundRevealProps) {
  const matched = round.yourAnswer === round.partnerAnswer;
  const isLast = index + 1 === total;
  const { options } = round.question;

  return (
    <main className="screen">
      <p className="brand">Tonight</p>
      <RoundProgress round={index} totalRounds={total} />

      <section className="card">
        <h2>{round.question.text}</h2>
        <div className="row">
          <AnswerBox label="You" text={flipped ? answerText(round.yourAnswer, options) : null} />
          <AnswerBox label="Your partner" text={flipped ? answerText(round.partnerAnswer, options) : null} />
        </div>
        {flipped && (
          <p className={matched ? "match match--yes" : "match match--no"} role="status">
            {matched ? "Same answer!" : "Different answers"}
          </p>
        )}
      </section>

      {flipped ? (
        <button className="button--primary" onClick={onNext}>
          {isLast ? "See our score" : "Next round"}
        </button>
      ) : (
        <button className="button--primary" onClick={onFlip}>
          Reveal
        </button>
      )}
      {partnerWaiting && <p className="status status--on">Your partner is ready for another game. No rush.</p>}
    </main>
  );
}

/** One player's answer, boxed. `null` text means it is still hidden. */
function AnswerBox({ label, text }: { label: string; text: string | null }) {
  return (
    <div className={text === null ? "answer-box answer-box--hidden" : "answer-box answer-box--shown"}>
      <span className="kicker">{label}</span>
      <span className="answer-box__text">{text ?? "?"}</span>
    </div>
  );
}

/** "B. Lazy at home": an option as shown in the reveal. */
function answerText(option: number, options: string[]): string {
  return `${optionLetter(option)}. ${options[option]}`;
}

/** What the summary needs. */
type SummaryProps = {
  game: FinishedGame;
  partnerWaiting: boolean;
  onPlayAgain: () => boolean;
  onLeave: () => boolean;
};

/** After the reveal: the score, every round at a glance, and what to do next. */
function Summary({ game, partnerWaiting, onPlayAgain, onLeave }: SummaryProps) {
  const total = game.rounds.length;
  const headline = headlineFor(game.rounds, game.matches);
  const [failed, setFailed] = useState(false);

  return (
    <main className="screen">
      <p className="brand">Tonight</p>
      <section className="card card--blush">
        <p className="kicker">Tonight's result</p>
        <p className="score">
          {game.matches}/{total}
        </p>
        <h2 lang={headline.lang}>{headline.text}</h2>
      </section>

      <ol className="results">
        {game.rounds.map((round, index) => {
          const matched = round.yourAnswer === round.partnerAnswer;
          return (
            <li key={index} className={matched ? "results__item results__item--match" : "results__item"}>
              <span className="kicker">{round.question.text}</span>
              <span>
                <strong>You:</strong> {round.question.options[round.yourAnswer]}
              </span>
              <span>
                <strong>Partner:</strong> {round.question.options[round.partnerAnswer]}
              </span>
            </li>
          );
        })}
      </ol>

      {partnerWaiting && (
        <p className="status status--on" role="status">
          Your partner is ready for another game
        </p>
      )}
      <ServerButton className="button--primary" onClick={() => setFailed(!onPlayAgain())}>
        Play again
      </ServerButton>
      {failed && <p className="alert">Couldn't reach the server. Please try again.</p>}
      <LeavePair
        label="Leave pair"
        confirmQuestion="Leave this pair? Your partner will be told it has ended."
        onLeave={onLeave}
      />
    </main>
  );
}
