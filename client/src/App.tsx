import { useSession } from "./hooks/use-session.ts";
import { EndedScreen } from "./screens/ended-screen.tsx";
import { PairedScreen } from "./screens/paired-screen.tsx";
import { StartScreen } from "./screens/start-screen.tsx";
import { WaitingScreen } from "./screens/waiting-screen.tsx";

/** Root screen. Picks what to show from the session kind. */
export default function App() {
  const { session, startSession, leave, forgetPair } = useSession();

  if (session.kind === "connecting") return <p>Connecting...</p>;
  if (session.kind === "needs_pairing") return <StartScreen onPairStarted={startSession} />;

  const { pairState } = session;
  switch (pairState.status) {
    case "waiting_for_partner":
      // The server always sends an invite while waiting; null would be a server bug.
      if (pairState.invite === null) return <p>Connecting...</p>;
      return <WaitingScreen invite={pairState.invite} onCancel={leave} />;
    case "paired":
      return <PairedScreen partnerOnline={pairState.partnerOnline} onLeave={leave} />;
    case "ended":
      return <EndedScreen onStartOver={forgetPair} />;
  }
}
