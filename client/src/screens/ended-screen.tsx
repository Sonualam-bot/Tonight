/** What the ended screen needs from its parent. */
type EndedScreenProps = {
  /** Forgets this pair and returns to the start screen. */
  onStartOver: () => void;
};

/**
 * Shown to a player whose partner ended the pair. Calm on purpose: no blame, no details,
 * just what happened and a way forward.
 */
export function EndedScreen({ onStartOver }: EndedScreenProps) {
  return (
    <main className="screen">
      <p className="brand">Tonight</p>
      <section className="card">
        <h1>This pair has ended</h1>
        <p className="muted">You can start a new one whenever you're ready.</p>
        <button className="button--primary" onClick={onStartOver}>
          Start over
        </button>
      </section>
    </main>
  );
}
