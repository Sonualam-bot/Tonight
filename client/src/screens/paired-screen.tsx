import { LeavePair } from "../components/leave-pair.tsx";

/** What the paired screen needs from its parent. */
type PairedScreenProps = {
  /** Whether the partner has the app open right now, as the server last pushed it. */
  partnerOnline: boolean;
  /** Ends the pair; returns whether the request was sent. */
  onLeave: () => boolean;
};

/**
 * Shown once both players are in the pair. For now it only shows the partner's presence;
 * the game starts here in step 6.
 */
export function PairedScreen({ partnerOnline, onLeave }: PairedScreenProps) {
  return (
    <main>
      <h1>You're paired</h1>
      <p role="status">
        {partnerOnline ? "Your partner is here" : "Your partner is away"}
      </p>
      <LeavePair
        label="Leave pair"
        confirmQuestion="Leave this pair? Your partner will be told it has ended."
        onLeave={onLeave}
      />
    </main>
  );
}
