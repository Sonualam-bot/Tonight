import { useId, useRef, useState, type MouseEvent } from "react";
import { ServerButton } from "./server-button.tsx";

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
 * A leave button that asks "Are you sure?" in a modal. Uses the native `<dialog>`:
 * `showModal()` gives the top layer, an inert page behind, focus inside, and Esc to close,
 * with no focus-trap code of our own. After confirming it waits: the parent swaps the
 * screen once the server confirms, which removes the dialog with it.
 */
export function LeavePair({ label, confirmQuestion, onLeave }: LeavePairProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const [leaving, setLeaving] = useState(false);
  const [failed, setFailed] = useState(false);

  /** Opens the modal. */
  function open(): void {
    setFailed(false);
    dialogRef.current?.showModal();
  }

  /** Closes the modal, unless the leave is already on its way. */
  function close(): void {
    if (!leaving) dialogRef.current?.close();
  }

  /** Sends the request, or closes and shows an error if the connection is down. */
  function handleConfirm(): void {
    if (onLeave()) {
      setLeaving(true);
    } else {
      dialogRef.current?.close();
      setFailed(true);
    }
  }

  /** A click on the dimmed backdrop lands on the dialog itself, not its content: treat it as "Stay". */
  function handleBackdropClick(event: MouseEvent<HTMLDialogElement>): void {
    if (event.target === event.currentTarget) close();
  }

  return (
    <div>
      <button className="button--quiet" onClick={open}>
        {label}
      </button>
      {failed && (
        <p className="alert" role="alert">
          Couldn't reach the server. Please try again.
        </p>
      )}

      <dialog
        ref={dialogRef}
        className="modal"
        aria-labelledby={titleId}
        onClick={handleBackdropClick}
        // Esc fires "cancel"; once leaving, the request is sent, so the modal stays.
        onCancel={(event) => leaving && event.preventDefault()}
      >
        <div className="modal__body">
          <p className="kicker">{label}</p>
          <h2 id={titleId}>{confirmQuestion}</h2>
          {leaving ? (
            <p className="status" role="status">
              Leaving...
            </p>
          ) : (
            <div className="row">
              <ServerButton className="button--primary" onClick={handleConfirm}>
                Yes, leave
              </ServerButton>
              <button autoFocus onClick={close}>
                Stay
              </button>
            </div>
          )}
        </div>
      </dialog>
    </div>
  );
}
