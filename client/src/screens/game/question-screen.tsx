import { useState } from "react";
import type { GameView } from "@tonight/shared";
import { optionLetter } from "../../components/option-letter.ts";
import { ServerButton } from "../../components/server-button.tsx";
import { RoundProgress } from "../../components/round-progress.tsx";

/** What the question screen needs from its parent. */
type QuestionScreenProps = {
  game: Extract<GameView, { phase: "answering" }>;
  /** Locks in an option; returns whether it was sent. */
  onLockIn: (option: number) => boolean;
};

/**
 * One round: pick an option, then lock it in. Locking is two steps on purpose, so a
 * mis-tap can be changed before it counts. The parent remounts this per round (via `key`),
 * so the selection starts empty every round.
 */
export function QuestionScreen({ game, onLockIn }: QuestionScreenProps) {
  const [selected, setSelected] = useState<number | null>(null);
  // The game this pick was sent from. Any newer push (including the reply after a reconnect)
  // is a new object, so "sending" clears by itself if the message was lost in a drop.
  // A tap that goes twice is fine: the server treats the same answer again as a retry.
  const [sentFrom, setSentFrom] = useState<typeof game | null>(null);
  const sending = sentFrom === game;
  const [failed, setFailed] = useState(false);

  const lockedIn = game.yourAnswer !== null;
  // Once locked, show what the server recorded, not the local pick.
  const shown = lockedIn ? game.yourAnswer : selected;

  /** Sends the pick; the server's next push confirms it as `yourAnswer`. */
  function handleLockIn(): void {
    if (selected === null) return;
    const sent = onLockIn(selected);
    setSentFrom(sent ? game : null);
    setFailed(!sent);
  }

  return (
    <main className="screen">
      <p className="brand">Tonight</p>
      <RoundProgress round={game.round} totalRounds={game.totalRounds} />

      <section className="card">
        <h2>{game.question.text}</h2>
        <div className="options" role="radiogroup" aria-label={game.question.text}>
          {game.question.options.map((text, option) => (
            <button
              key={option}
              role="radio"
              aria-checked={shown === option}
              className={shown === option ? "option option--selected" : "option"}
              disabled={lockedIn || sending}
              onClick={() => setSelected(option)}
            >
              <span className="option__letter">{optionLetter(option)}</span>
              {text}
            </button>
          ))}
        </div>
      </section>

      {lockedIn ? (
        <p className="status status--on" role="status">
          {game.partnerLockedIn ? "Both locked in. Revealing..." : "Locked in. Waiting for your partner..."}
        </p>
      ) : (
        <>
          <ServerButton
            className="button--primary"
            disabled={selected === null || sending}
            onClick={handleLockIn}
          >
            {sending ? "Locking in..." : "Lock in"}
          </ServerButton>
          {game.partnerLockedIn && (
            <p className="status status--on" role="status">
              Your partner has locked in
            </p>
          )}
        </>
      )}

      {failed && <p className="alert">Couldn't reach the server. Please try again.</p>}
    </main>
  );
}
