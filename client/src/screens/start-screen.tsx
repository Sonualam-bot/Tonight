import { useState } from "react";
import { createPair } from "../http/pairs-api.ts";

/** What the start screen needs from its parent. */
type StartScreenProps = {
  /** Called with the new player token once the server has created the pair. */
  onPairCreated: (playerToken: string) => void;
};

/**
 * First screen for a player with no pair: create an invite (entering a code comes next).
 */
export function StartScreen({ onPairCreated }: StartScreenProps) {
  const [isCreating, setIsCreating] = useState(false);
  const [failed, setFailed] = useState(false);

  /** Asks the server for a new pair and hands the token up, or shows an error. */
  async function handleCreateInvite(): Promise<void> {
    setIsCreating(true);
    setFailed(false);

    const created = await createPair();

    if (created === null) {
      setIsCreating(false);
      setFailed(true);
      return;
    }

    // No need to reset isCreating: the parent swaps this screen out on success.
    onPairCreated(created.playerToken);
  }

  return (
    <main>
      <h1>Tonight</h1>
      <button onClick={handleCreateInvite} disabled={isCreating}>
        {isCreating ? "Creating..." : "Create invite"}
      </button>
      {failed && <p role="alert">Couldn't create an invite. Please try again.</p>}
    </main>
  );
}
