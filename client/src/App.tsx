import { useSession } from "./hooks/use-session.ts";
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

  // Temporary: raw pair state until the paired screen exists.
  // partnerOnline stays hidden until presence is tracked.
  return (
    <main>
      <p>Status: {session.pairState.status}</p>
    </main>
  );
}
