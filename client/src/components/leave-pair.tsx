import { useState } from "react";

/** What the leave control needs from its parent. */
type LeavePairProps = {
  /** Button text before confirming, e.g. "Leave pair" or "Cancel invite". */
  label: string;
  /** The question asked before leaving. */
  confirmQuestion: string;
  /** Sends the leave request; returns whether it was sent. */
  onLeave: () => boolean;
};

/**
 * A leave button with an in-page "Are you sure?" step (no browser dialog).
 * After confirming it waits: the parent swaps the screen once the server confirms.
 */
export function LeavePair({ label, confirmQuestion, onLeave }: LeavePairProps) {
  const [step, setStep] = useState<"idle" | "confirming" | "leaving">("idle");
  const [failed, setFailed] = useState(false);

  /** Sends the request, or shows an error if the connection is down. */
  function handleConfirm(): void {
    if (onLeave()) {
      setStep("leaving");
      setFailed(false);
    } else {
      setStep("idle");
      setFailed(true);
    }
  }

  if (step === "leaving") return <p className="muted">Leaving...</p>;

  if (step === "confirming") {
    return (
      <div className="card">
        <p>{confirmQuestion}</p>
        <div className="row">
          <button className="button--primary" onClick={handleConfirm}>
            Yes, leave
          </button>
          <button onClick={() => setStep("idle")}>Stay</button>
        </div>
      </div>
    );
  }

  return (
    <div>
      <button className="button--quiet" onClick={() => setStep("confirming")}>
        {label}
      </button>
      {failed && (
        <p className="alert" role="alert">
          Couldn't reach the server. Please try again.
        </p>
      )}
    </div>
  );
}
