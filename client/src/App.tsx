import { useSession } from "./hooks/use-session.ts";

/** Root screen. Temporary: shows the raw pair state to prove the connection works. */
export default function App() {
  const { session } = useSession();

  if (session.kind === "connecting") return <p>Connecting...</p>;
  if (session.kind === "needs_pairing") return <p>Start screen goes here</p>;

  // partnerOnline stays hidden until presence is tracked.
  return (
    <main>
      <p>Status: {session.pairState.status}</p>
    </main>
  );
}
