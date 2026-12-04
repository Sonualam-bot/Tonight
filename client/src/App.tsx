import { useSession } from "./hooks/use-session.ts";
import { PairedScreen } from "./screens/paired-screen.tsx";
import { StartScreen } from "./screens/start-screen.tsx";
import { WaitingScreen } from "./screens/waiting-screen.tsx";

/** Root screen. Picks what to show from the session kind. */
export default function App() {
  const { session, startSession } = useSession();

  if (session.kind === "connecting") return <p>Connecting...</p>;
  if (session.kind === "needs_pairing") return <StartScreen onPairStarted={startSession} />;

  const { pairState } = session;
  if (pairState.status === "waiting_for_partner" && pairState.invite !== null) {
    return <WaitingScreen invite={pairState.invite} />;
  }
  if (pairState.status === "paired") {
    return <PairedScreen partnerOnline={pairState.partnerOnline} />;
  }

  // Temporary: raw status until the ended screen exists (step 4).
  return (
    <main>
      <p>Status: {pairState.status}</p>
    </main>
  );
}
