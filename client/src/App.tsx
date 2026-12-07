import type { GameView } from "@tonight/shared";
import { WakingHint } from "./components/waking-hint.tsx";
import { useHeldResults } from "./hooks/use-held-results.ts";
import { OnlineContext } from "./hooks/use-is-online.ts";
import { useSession, type SessionHandle } from "./hooks/use-session.ts";
import { EndedScreen } from "./screens/ended-screen.tsx";
import { LobbyScreen } from "./screens/game/lobby-screen.tsx";
import { QuestionScreen } from "./screens/game/question-screen.tsx";
import { ResultsScreen } from "./screens/game/results-screen.tsx";
import { PairedScreen } from "./screens/paired-screen.tsx";
import { StartScreen } from "./screens/start-screen.tsx";
import { WaitingScreen } from "./screens/waiting-screen.tsx";

/** Root: the screen for the session, plus a banner while the connection is being restored. */
export default function App() {
  const handle = useSession();
  const reconnecting = handle.session.kind === "connected" && handle.session.reconnecting;

  // The banner sits beside the screen, never instead of it: the screen keeps its place in
  // the tree, so its local state (a picked option, the reveal step) survives the drop.
  return (
    <>
      {reconnecting && (
        <p className="banner" role="status">
          <span className="banner__dot" aria-hidden="true" />
          Reconnecting...
        </p>
      )}
      <OnlineContext value={!reconnecting}>
        <SessionScreen handle={handle} />
      </OnlineContext>
    </>
  );
}

/** Picks what to show from the session alone. */
function SessionScreen({ handle }: { handle: SessionHandle }) {
  const { session, startSession, leave, forgetPair } = handle;

  if (session.kind === "connecting") return <ConnectingScreen />;
  if (session.kind === "needs_pairing") return <StartScreen onPairStarted={startSession} />;

  const { pairState, game } = session;
  switch (pairState.status) {
    case "waiting_for_partner":
      // The server always sends an invite while waiting; null would be a server bug.
      if (pairState.invite === null) return <ConnectingScreen />;
      return <WaitingScreen invite={pairState.invite} onCancel={leave} />;
    case "paired":
      return <PairedApp game={game} partnerOnline={pairState.partnerOnline} handle={handle} />;
    case "ended":
      return <EndedScreen onStartOver={forgetPair} />;
  }
}

/** For a paired couple: the home screen, or the game screen for the current phase. */
function PairedApp({
  game,
  partnerOnline,
  handle,
}: {
  game: GameView | null;
  partnerOnline: boolean;
  handle: SessionHandle;
}) {
  const { startGame, submitAnswer, leave } = handle;
  const { results, release } = useHeldResults(game);

  // Still revealing: stay here even if the partner already started a new game.
  if (results !== null) {
    /** Starts (or joins) the next game, and lets go of the results only if it was sent. */
    const playAgain = (): boolean => {
      const sent = startGame();
      if (sent) release();
      return sent;
    };
    const partnerWaiting = game?.phase === "lobby" && game.partnerStarted;
    return (
      <ResultsScreen
        game={results}
        partnerWaiting={partnerWaiting}
        onPlayAgain={playAgain}
        onLeave={leave}
      />
    );
  }

  // No game yet, or the last one was cancelled: the home screen with Start.
  if (game === null || game.phase === "cancelled") {
    return <PairedScreen partnerOnline={partnerOnline} onStart={startGame} onLeave={leave} />;
  }

  switch (game.phase) {
    case "lobby":
      return <LobbyScreen game={game} partnerOnline={partnerOnline} onStart={startGame} />;
    case "answering":
      // key: a new round remounts the screen, so the local selection starts empty.
      return <QuestionScreen key={game.round} game={game} onLockIn={submitAnswer} />;
    case "finished":
      // Released: Play again was sent, and the new lobby arrives in a moment.
      return <ConnectingScreen />;
  }
}

/** Shown while connecting or reconnecting. */
function ConnectingScreen() {
  return (
    <main className="screen">
      <p className="brand">Tonight</p>
      <p className="status" role="status">
        Connecting...
      </p>
      <WakingHint />
    </main>
  );
}
