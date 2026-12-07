import { useState, type FormEvent } from "react";
import type { JoinPairResponse } from "@tonight/shared";
import { WakingHint } from "../components/waking-hint.tsx";
import { createPair, joinPair } from "../http/pairs-api.ts";

/** Every reason a join can be refused, as the server names it. */
type JoinFailureReason = Extract<JoinPairResponse, { ok: false }>["reason"];

/**
 * What the player reads for each refused join.
 * Typed as a Record so a new refusal is a compile error until it gets a message.
 */
const JOIN_REFUSAL_MESSAGES: Record<JoinFailureReason, string> = {
  code_not_found: "We couldn't find that code. Check it and try again.",
  code_expired: "This code has expired. Ask your partner for a new one.",
  // Neutral on purpose: "already used" would hint that someone else joined.
  code_already_used: "This code can't be used anymore. Ask your partner for a new one.",
  invite_ended: "This invite is no longer active. Ask your partner for a new one.",
  own_invite: "That's your own code. Share it with your partner instead.",
  already_paired: "You're already paired with someone.",
  invalid_request: "Something went wrong. Please try again.",
};

/** Shown when the server cannot be reached or breaks. */
const NETWORK_FAILURE_MESSAGE = "Something went wrong. Please try again.";

/** Shown when creating an invite fails. */
const CREATE_FAILURE_MESSAGE = "Couldn't create an invite. Please try again.";

/** What the start screen needs from its parent. */
type StartScreenProps = {
  /** Called with this player's new token once they have created or joined a pair. */
  onPairStarted: (playerToken: string) => void;
};

/**
 * First screen for a player with no pair: create an invite, or join with a partner's code.
 */
export function StartScreen({ onPairStarted }: StartScreenProps) {
  const [code, setCode] = useState("");
  // Which request is in flight, if any. One value, so both buttons disable together.
  const [pending, setPending] = useState<"create" | "join" | null>(null);
  const [error, setError] = useState<string | null>(null);

  /** Asks the server for a new pair and hands the token up, or shows an error. */
  async function handleCreateInvite(): Promise<void> {
    setPending("create");
    setError(null);

    const created = await createPair();

    if (created === null) {
      setPending(null);
      setError(CREATE_FAILURE_MESSAGE);
      return;
    }

    // No need to reset pending: the parent swaps this screen out on success.
    onPairStarted(created.playerToken);
  }

  /** Joins with the typed code and hands the token up, or shows why it was refused. */
  async function handleJoin(event: FormEvent<HTMLFormElement>): Promise<void> {
    // Stop the browser's default form submit, which would reload the page.
    event.preventDefault();
    setPending("join");
    setError(null);

    // A player on this screen has no token, so there is no existing pair to leave.
    const result = await joinPair(code, null);

    if (result === null) {
      setPending(null);
      setError(NETWORK_FAILURE_MESSAGE);
      return;
    }

    if (!result.ok) {
      setPending(null);
      setError(JOIN_REFUSAL_MESSAGES[result.reason]);
      return;
    }

    onPairStarted(result.playerToken);
  }

  const isBusy = pending !== null;

  return (
    <main className="screen">
      <p className="brand">Tonight</p>
      <h1>One small game, every night, just the two of you.</h1>

      <section className="card">
        <h2>Start a pair</h2>
        <p className="muted">Get a code and send it to your partner.</p>
        <button className="button--primary" onClick={handleCreateInvite} disabled={isBusy}>
          {pending === "create" ? "Creating..." : "Create invite"}
        </button>
      </section>

      <p className="divider">or</p>

      <form className="card" onSubmit={handleJoin}>
        <label htmlFor="invite-code">Have a code from your partner?</label>
        <input
          id="invite-code"
          value={code}
          onChange={(event) => setCode(event.target.value)}
          placeholder="K7MQ2X"
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
        />
        <button type="submit" disabled={isBusy || code.trim() === ""}>
          {pending === "join" ? "Joining..." : "Join"}
        </button>
      </form>

      {isBusy && <WakingHint />}

      {error !== null && (
        <p className="alert" role="alert">
          {error}
        </p>
      )}
    </main>
  );
}
