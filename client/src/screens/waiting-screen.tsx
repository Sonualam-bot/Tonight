import type { PairInvite } from "@tonight/shared";
import { LeavePair } from "../components/leave-pair.tsx";
import { useNow } from "../hooks/use-now.ts";

/** How often the countdown refreshes. */
const TICK_MS = 1000;

/** What the waiting screen needs from its parent. */
type WaitingScreenProps = {
  /** The invite to share, from the server's `pair_state`. */
  invite: PairInvite;
  /** Cancels the invite by leaving the pair; returns whether the request was sent. */
  onCancel: () => boolean;
};

/**
 * Shown to player A after creating an invite: the code to share and how long it lasts.
 */
export function WaitingScreen({ invite, onCancel }: WaitingScreenProps) {
  const now = useNow(TICK_MS);
  const secondsLeft = secondsUntil(invite.expiresAt, now);

  return (
    <main className="screen">
      <p className="brand">Tonight</p>
      <section className="card">
        <p className="kicker">Your invite</p>
        <h1>Share this code</h1>
        <p className="invite-code">{invite.code}</p>
        {secondsLeft > 0 ? (
          <p className="muted">Expires in {formatCountdown(secondsLeft)}</p>
        ) : (
          <p className="alert">This code has expired. Cancel it and create a new one.</p>
        )}
      </section>
      <p className="status">Waiting for your partner to join...</p>
      {/* Also the way out of an expired code: cancel, then create a new one. */}
      <LeavePair
        label="Cancel invite"
        confirmQuestion="Cancel this invite? The code will stop working."
        onLeave={onCancel}
      />
    </main>
  );
}

/**
 * Whole seconds from `now` until `deadline`, never below zero.
 *
 * @param deadline - An ISO 8601 time.
 * @param now - The current time in milliseconds.
 */
function secondsUntil(deadline: string, now: number): number {
  return Math.max(0, Math.ceil((Date.parse(deadline) - now) / 1000));
}

/**
 * Formats seconds as minutes and seconds, e.g. 582 becomes "9:42".
 *
 * @param totalSeconds - A whole number of seconds, zero or more.
 */
function formatCountdown(totalSeconds: number): string {
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${String(seconds).padStart(2, "0")}`;
}
