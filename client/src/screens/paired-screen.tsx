/** What the paired screen needs from its parent. */
type PairedScreenProps = {
  /** Whether the partner has the app open right now, as the server last pushed it. */
  partnerOnline: boolean;
};

/**
 * Shown once both players are in the pair. For now it only shows the partner's presence;
 * the game starts here in step 6.
 */
export function PairedScreen({ partnerOnline }: PairedScreenProps) {
  return (
    <main>
      <h1>You're paired</h1>
      <p role="status">
        {partnerOnline ? "Your partner is here" : "Your partner is away"}
      </p>
    </main>
  );
}
