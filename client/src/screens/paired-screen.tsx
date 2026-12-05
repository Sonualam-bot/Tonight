import { useState } from "react";
import { LeavePair } from "../components/leave-pair.tsx";

/** What the paired screen needs from its parent. */
type PairedScreenProps = {
  /** Whether the partner has the app open right now, as the server last pushed it. */
  partnerOnline: boolean;
  /** Taps Start; returns whether it was sent. */
  onStart: () => boolean;
  /** Ends the pair; returns whether the request was sent. */
  onLeave: () => boolean;
};

/**
 * Home for a paired couple with no game running: who's here, and tonight's Start button.
 */
export function PairedScreen({ partnerOnline, onStart, onLeave }: PairedScreenProps) {
  const [failed, setFailed] = useState(false);

  return (
    <main className="screen">
      <p className="brand">Tonight</p>
      <section className="card card--blush">
        <p className="kicker">Tonight's game</p>
        <h1>Guess my answer</h1>
        <p className="muted">
          Five quick questions. You both answer privately, then see if you matched.
        </p>
        <p className={partnerOnline ? "status status--on" : "status"} role="status">
          {partnerOnline ? "Your partner is here" : "Your partner is away"}
        </p>
        <button className="button--primary" onClick={() => setFailed(!onStart())}>
          Start
        </button>
        {failed && <p className="alert">Couldn't reach the server. Please try again.</p>}
      </section>
      <LeavePair
        label="Leave pair"
        confirmQuestion="Leave this pair? Your partner will be told it has ended."
        onLeave={onLeave}
      />
    </main>
  );
}
