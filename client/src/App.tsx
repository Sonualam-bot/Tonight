import { useSession } from "./hooks/use-session.ts";
import { StartScreen } from "./screens/start-screen.tsx";

/** Root screen. Picks what to show from the session kind. */
export default function App() {
  const { session, startSession } = useSession();

  if (session.kind === "connecting") return <p>Connecting...</p>;
  if (session.kind === "needs_pairing") return <StartScreen onPairCreated={startSession} />;

  // Temporary: raw pair state until the waiting and paired screens exist.
  // partnerOnline stays hidden until presence is tracked.
  return (
    <main>
      <p>Status: {session.pairState.status}</p>
    </main>
  );
}
