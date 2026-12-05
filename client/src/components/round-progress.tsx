/** What the round progress needs. */
type RoundProgressProps = {
  /** Zero-based current round. */
  round: number;
  totalRounds: number;
};

/** "Round 2 of 5" with one square per round: filled if done, rose for the current one. */
export function RoundProgress({ round, totalRounds }: RoundProgressProps) {
  return (
    <div>
      <p className="kicker">
        Round {round + 1} of {totalRounds}
      </p>
      <div className="progress" aria-hidden="true">
        {Array.from({ length: totalRounds }, (_, index) => (
          <span
            key={index}
            className={
              "progress__step" +
              (index < round ? " progress__step--done" : "") +
              (index === round ? " progress__step--current" : "")
            }
          />
        ))}
      </div>
    </div>
  );
}
