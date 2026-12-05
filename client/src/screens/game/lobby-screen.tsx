import type { GameView } from "@tonight/shared";
import { ServerButton } from "../../components/server-button.tsx";

/** What the lobby needs from its parent. */
type LobbyScreenProps = {
  game: Extract<GameView, { phase: "lobby" }>;
  partnerOnline: boolean;
  /** Taps Start; returns whether it was sent. */
  onStart: () => boolean;
};

/** Before round 1: waits until both have tapped Start. */
export function LobbyScreen({ game, partnerOnline, onStart }: LobbyScreenProps) {
  return (
    <main className="screen">
      <p className="brand">Tonight</p>
      <section className="card card--blush">
        <p className="kicker">Guess my answer</p>
        {game.youStarted ? (
          <>
            <h1>You're in</h1>
            <p className="status" role="status">
              {partnerOnline
                ? "Waiting for your partner to tap Start..."
                : "Your partner is away. They'll see the game when they open the app."}
            </p>
          </>
        ) : (
          <>
            <h1>Your partner is ready</h1>
            <p className="muted">Tap Start to begin.</p>
            <ServerButton className="button--primary" onClick={onStart}>
              Start
            </ServerButton>
          </>
        )}
      </section>
    </main>
  );
}
