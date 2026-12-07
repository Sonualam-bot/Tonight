# How it works

How data moves through Tonight, with every file involved. This file is updated as each step of the roadmap lands.

## File map

### shared (types and validation used by both sides)

| File | Job |
|---|---|
| `shared/src/index.ts` | Message types (`ClientMessage`, `ServerMessage`), HTTP body types, the game views (`GameView`, `RoundView`, `QuestionView`), and the parse functions that turn untrusted input into typed values or `null`. |

### server

| File | Job |
|---|---|
| `server/src/index.ts` | Startup. Reads the database settings, waits for the database (top-level `await`), creates the stores, presence, the heartbeat, the serial queue, the HTTP server and the WebSocket server, and wires them together. The only file that knows which storage is used, and the only one that knows both HTTP and sockets, so it supplies `tellPairAboutJoin` to the HTTP layer. Closes the database on SIGINT and SIGTERM. |
| `server/src/database.ts` | `databaseConfigFrom(env)`: no `DATABASE_URL` means the local file `server/data/tonight.db`; on the host, `DATABASE_URL` and `DATABASE_AUTH_TOKEN` point at Turso. `openDatabase(config)`: connects with `@libsql/client`, turns on foreign keys (and WAL for a local file), and creates the tables if they are missing. |
| `server/src/serial-queue.ts` | Runs async tasks one at a time, in order. Every message and HTTP request that touches the stores goes through one queue, so no two read-change-save steps interleave (no lost updates), and one socket's messages run in the order they arrived. |
| `server/src/sqlite-pair-store.ts` | The `PairStore` used by the running server (a local SQLite file, or Turso). An upsert, `?` placeholders, and dates stored as ISO text. |
| `server/src/heartbeat.ts` | Every 30 s, terminates sockets that did not answer the last protocol ping, and pings the rest. Catches phones that vanished without closing. |
| `server/src/http/request-handler.ts` | Routing. `GET /health` (and `HEAD`) answers `{ ok: true }` at once: liveness only, no database and no queue, for the uptime monitor and for waking the server. For the pairing routes it picks a route, runs its store work through the serial queue (after reading the body, so a slow upload holds up nobody), catches unexpected errors as 500. Calls `onPlayerJoined` after a successful join, without knowing about sockets. |
| `server/src/http/read-json-body.ts` | Reads a request body (max 4 KB) and parses it as JSON. Returns `undefined` if it cannot. |
| `server/src/http/pair-routes.ts` | Translates between HTTP and pairing: validates the body, calls pairing, maps results to status codes. |
| `server/src/http/send-json.ts` | Writes a status code and a JSON body to the response. |
| `server/src/pairing.ts` | The pairing rules: create an invite, join with a code (every refusal reason), leave a pair (idempotent). No HTTP, no sockets. |
| `server/src/invite-code.ts` | Generates random invite codes and normalizes what people type. |
| `server/src/pair.ts` | The `Pair` record. Server only, because it holds tokens. |
| `server/src/pair-store.ts` | The `PairStore` interface: save and find pairs. |
| `server/src/in-memory-pair-store.ts` | A `PairStore` backed by a `Map`. Used by tests: fast, and fresh for every test. Passes the same contract tests as SQLite (`pair-store.test.ts`). |
| `server/src/connection.ts` | One WebSocket client: runs each message through the serial queue, parses it and replies. A message that fails (database unreachable, a bug) gets `error: server_error` instead of crashing the server. Remembers its player's token (a closure), registers it in presence on `hello`, removes it on close, and tells the partner both times. Carries out each `MessageOutcome`, and injects the real id maker and question picker. |
| `server/src/handle-message.ts` | Decides what happens for a valid client message and returns it as data (`reply`, `pair_changed` or `game_changed`). No sockets; async because it reads and saves through the stores. `connection.ts` carries it out. |
| `server/src/presence.ts` | Which sockets are open for each player: a `Map` from token to a `Set` of sockets. Empty Sets are deleted, so "online" means "has a key". |
| `server/src/pair-state.ts` | `pairStateFor`: builds the `pair_state` for one side (`partnerOnline` is about the other player). The only place that builds it. |
| `server/src/notify-pair.ts` | Pushes `pair_state` to one player, to the partner, or to both, on all their open sockets. |
| `server/src/send.ts` | Serializes a `ServerMessage` and sends it to a `MessageSink` (anything with `send(text)`: a real socket, or a recording object in tests). |
| `server/src/game/game.ts` | The game as a state machine: `lobby`, `answering`, `finished`, `cancelled`. Pure functions; `applyEvent` is the only way a game changes, and the only place a round is completed. |
| `server/src/game/questions.ts` | The question bank (written for couples still getting to know each other) and `pickQuestionIds`, a Fisher-Yates shuffle with an injectable `random`. |
| `server/src/game/game-store.ts` | The `GameStore` interface and `GameRecord` (id, pair, created time, game). Refuses a second active game for a pair. |
| `server/src/game/in-memory-game-store.ts` | A `GameStore` backed by a `Map`. Used by tests. Passes the same contract tests as SQLite (`game-store.test.ts`). |
| `server/src/game/sqlite-game-store.ts` | The `GameStore` used by the running server. The game is stored as JSON; `pair_id`, `created_at` and `active` are columns because we search by them. |
| `server/src/game/play.ts` | Turns a player's action into a game event: finds the pair and slot, finds or creates the active game, applies the event, saves. Also `cancelActiveGame` and `latestGame`. |
| `server/src/game/game-view.ts` | `gameViewFor(game, viewer)`: the only way game data leaves the server. Builds a per-player view and never includes an answer before `finished`. |
| `server/src/game/game-state.ts` | `gameStateFor`: the `game_state` message for one player, from a game record (or `null`). |

### client

| File | Job |
|---|---|
| `client/src/main.tsx` | Mounts React into the page. |
| `client/src/App.tsx` | Root screen. Picks what to show from the session, and for a paired couple, from the game phase (`PairedApp`). |
| `client/src/screens/start-screen.tsx` | Start screen for a player with no pair. Create an invite or join with a code; shows a kind message for each refusal. Hands the new token to `startSession`. |
| `client/src/screens/waiting-screen.tsx` | Shows A the invite code and a countdown derived from `expiresAt`, and offers Cancel invite (a leave). |
| `client/src/screens/paired-screen.tsx` | Home for a paired couple with no game running: tonight's game, whether the partner is here (live), Start, and Leave pair. |
| `client/src/screens/game/lobby-screen.tsx` | After one partner taps Start: "You're in, waiting..." or "Your partner is ready, tap Start". |
| `client/src/screens/game/question-screen.tsx` | One round: pick an option, then Lock in (two steps, so a mis-tap can be fixed). Shows whether the partner has locked in, never what. |
| `client/src/screens/game/results-screen.tsx` | The reveal: an intro, then each round face down until Reveal is tapped, then the score and every round. The steps are local state. |
| `client/src/screens/game/headline.ts` | The score line: a mood from the score, in English or Hinglish. The language is a pure function of the answers, so both phones show the same one. |
| `client/src/components/round-progress.tsx` | "Round X of Y" and one square per round. |
| `client/src/components/option-letter.ts` | Turns an option number into its letter: 0 is "A". |
| `client/src/screens/ended-screen.tsx` | Shown to the partner who did not leave: "This pair has ended" and Start over. |
| `client/src/components/leave-pair.tsx` | A leave button that asks "Are you sure?" in a native `<dialog>` modal, then "Leaving..." until the server confirms. |
| `client/src/hooks/use-now.ts` | The current time, refreshed on an interval, for countdowns. |
| `client/src/hooks/use-session.ts` | Holds the token in React state, connects while a token exists, and exposes the session (pair state and game) plus `startSession`, `leave`, `forgetPair`, `startGame` and `submitAnswer`. |
| `client/src/hooks/use-held-results.ts` | Keeps the finished game on screen until this player taps Play again, so a partner who starts a new game cannot pull them out of the reveal. |
| `client/src/socket/connection.ts` | Thin wrapper over the browser WebSocket. Reports open, message and close (but not closes we caused). Runs the heartbeat, and reports a silent socket exactly like a dropped one. Swallows `pong`. |
| `client/src/socket/heartbeat.ts` | After 25 s with no message, sends `ping`; if nothing comes back within 10 s, the connection is dead. |
| `client/src/socket/reconnect-delay.ts` | Exponential backoff with jitter: the wait before each reconnect attempt, capped at 10 s. |
| `client/src/hooks/use-is-online.ts` | `OnlineContext` and `useIsOnline()`: whether the connection is up, readable at any depth. |
| `client/src/components/server-button.tsx` | A button whose action needs the server: disabled with "Waiting for connection..." while reconnecting. Never queues. |
| `client/src/storage/player-token.ts` | Saves, loads and forgets the token in localStorage. Never throws. |
| `client/src/http/pairs-api.ts` | `createPair` and `joinPair`: HTTP calls to the pairing endpoints. Network failures return `null`; never throws. |
| `client/src/config.ts` | The server's WebSocket address. |
| `client/src/http/wake-server.ts` | `wakeServer()`: called once from `main.tsx`. A fire-and-forget `GET /health`, so the sleeping free server starts waking before a new player (no token, so no WebSocket yet) taps Create invite. Failures are ignored. |
| `client/src/components/waking-hint.tsx` | Renders nothing for 3 s, then "Waking up the server...". Shown under "Connecting..." and while Create or Join is pending. Its clock starts on mount and stops on unmount, so it needs no on/off prop. |
| `client/vite.config.ts` | In dev, proxies `/pairs` and `/health` to the server so the browser sees one origin (no CORS). |
| `client/vercel.json` | The same job in production: Vercel rewrites `/pairs`, `/pairs/join` and `/health` to the server on Render. The WebSocket goes straight to Render (`VITE_SERVER_URL`), because a rewrite cannot carry it. |

## Flow 1: Create a pair (`POST /pairs`)

Player A asks for an invite. The server creates a pair with A in it and returns A's token and the code to share.

```mermaid
sequenceDiagram
    participant C as start-screen.tsx via createPair() (or Postman)
    participant RH as request-handler.ts
    participant PR as pair-routes.ts
    participant P as pairing.ts
    participant IC as invite-code.ts
    participant S as in-memory-pair-store.ts

    C->>RH: POST /pairs
    RH->>PR: handleCreatePair(store, now)
    PR->>P: createInvite(store, now)
    P->>IC: generateInviteCode() (until unused)
    IC-->>P: "K7MQ2X"
    P->>S: savePair({ id, inviteCode, playerAToken, status: waiting_for_partner, ... })
    P-->>PR: { playerToken, inviteCode, inviteCodeExpiresAt: Date }
    PR-->>RH: { status: 201, body: ...expiry as ISO string }
    RH->>C: 201 { playerToken, inviteCode, inviteCodeExpiresAt }
```

Things to notice:
- `now` is created once in `request-handler.ts` and passed down, so tests can pass a fixed time.
- `pairing.ts` returns a `Date`; `pair-routes.ts` turns it into a string because JSON has no date type.
- The code expires 10 minutes after creation.

## Flow 2: Join a pair (`POST /pairs/join`)

Player B types the code. The server checks it and either adds B to the pair or refuses with a reason.

```mermaid
sequenceDiagram
    participant C as start-screen.tsx via joinPair() (or Postman)
    participant RH as request-handler.ts
    participant RB as read-json-body.ts
    participant PR as pair-routes.ts
    participant P as pairing.ts
    participant S as in-memory-pair-store.ts

    C->>RH: POST /pairs/join { code, existingToken }
    RH->>RB: readJsonBody(request)
    RB-->>RH: unknown (or undefined if too big / not JSON)
    RH->>PR: handleJoinPair(store, body, now)
    PR->>PR: parseJoinPairRequest(body)
    alt body has the wrong shape
        PR-->>C: 400 { ok: false, reason: invalid_request }
    end
    PR->>P: joinWithCode(store, code, existingToken, now)
    P->>S: findPairByInviteCode(normalized code)
    alt a refusal applies
        P-->>PR: { ok: false, reason }
        PR-->>C: 404 / 409 / 410 { ok: false, reason }
    else ok
        P->>S: cancel B's own pending invite, if any
        P->>S: savePair({ ...pair, playerBToken, status: paired })
        P-->>PR: { ok: true, playerToken }
        PR-->>C: 200 { ok: true, playerToken }
    end
```

Refusals and their status codes (from `STATUS_BY_REFUSAL` in `pair-routes.ts`):

| Reason | Status | Meaning | What the player reads |
|---|---|---|---|
| `code_not_found` | 404 | No pair has this code. | We couldn't find that code. Check it and try again. |
| `code_expired` | 410 | The code is older than 10 minutes. | This code has expired. Ask your partner for a new one. |
| `invite_ended` | 410 | The pair was ended. | This invite is no longer active. Ask your partner for a new one. |
| `code_already_used` | 409 | Someone already joined with it. | This code can't be used anymore. Ask your partner for a new one. |
| `own_invite` | 409 | You tried to join your own invite. | That's your own code. Share it with your partner instead. |
| `already_paired` | 409 | Your token is already in a paired pair. | You're already paired with someone. |
| `invalid_request` | 400 | The body had the wrong shape. | Something went wrong. Please try again. |

The messages live in `JOIN_REFUSAL_MESSAGES` in `start-screen.tsx`. `code_already_used` is worded neutrally on purpose: "already used" would hint that someone else joined.

`joinPair` treats a 4xx as a normal answer (a refusal with a reason). Only a 5xx or no response at all returns `null`.

B always gets a **fresh** token, so each token belongs to exactly one pair, forever.

## Flow 3: Connect and say hello (WebSocket)

A WebSocket connection is anonymous. The first thing the client sends is `hello` with its token, so the server knows who it is. This happens on every connect.

```mermaid
sequenceDiagram
    participant UI as App.tsx
    participant US as use-session.ts
    participant PT as player-token.ts
    participant CC as client connection.ts
    participant SC as server connection.ts
    participant HM as handle-message.ts
    participant S as in-memory-pair-store.ts

    UI->>US: useSession()
    US->>PT: loadPlayerToken()
    alt no token
        US-->>UI: { kind: needs_pairing }
    else token
        US-->>UI: { kind: connecting }
        US->>CC: connectToServer(url, handlers)
        CC->>SC: WebSocket open
        CC->>SC: { type: hello, playerToken }
        SC->>SC: parseClientMessage(raw)
        SC->>HM: handleMessage(message, store)
        HM->>S: findPairByPlayerToken(token)
        alt pair found
            HM-->>SC: { type: pair_state, status, partnerOnline, invite }
            SC-->>CC: pair_state
            CC-->>US: onMessage
            US-->>UI: { kind: connected, pairState }
        else no pair
            HM-->>SC: { type: unknown_player }
            SC-->>CC: unknown_player
            CC-->>US: onMessage
            US->>PT: forgetPlayerToken()
            US-->>UI: { kind: needs_pairing }
        end
    end
```

Things to notice:
- The reply never contains any token, so a partner can never learn the other's token.
- Invalid JSON or an unknown message type gets `{ type: error, reason: invalid_message }`; the connection stays open.
- When `startSession(token)` is called after Flow 1 or 2, the token changes in React state, the effect reruns, and this flow starts.
- When the client closes on purpose (token changed, screen unmounted), `connection.ts` does not report it, so the session is not overwritten.
- `invite` is `{ code, expiresAt }` only while waiting for a partner, and `null` once paired or ended. The screen always shows the code from here, never from the `POST /pairs` reply, so a reload shows the same thing.
- After replying, the server registers the socket in presence and pushes the partner a fresh `pair_state` (Flow 4).
- While paired, the reply to `hello` also includes a `game_state` with the pair's latest game. That one line is how a reload or reconnect resumes mid-game (Flow 6).

## Flow 4: Push to the partner (presence)

The server pushes a fresh `pair_state` whenever something changes that the other player should see. The client needs no extra code: `useSession` already turns every `pair_state` into a new session, so the screen updates by itself.

When the server pushes:

| Event | Who gets a push | What changes for them |
|---|---|---|
| A says `hello` | B (A gets the normal reply) | `partnerOnline` becomes true |
| A's socket closes | B | `partnerOnline` becomes false, if A has no other tab open |
| B joins over HTTP | A and B | A's `status` becomes `paired`, `invite` becomes `null` |

```mermaid
sequenceDiagram
    participant A as A's browser
    participant B as B's browser
    participant RH as request-handler.ts
    participant IX as index.ts (tellPairAboutJoin)
    participant SC as server connection.ts
    participant PR as presence.ts
    participant NP as notify-pair.ts

    Note over A,SC: A is on the waiting screen, its socket is in presence
    B->>RH: POST /pairs/join { code }
    RH-->>B: 200 { ok: true, playerToken }
    RH->>IX: onPlayerJoined(B's token)
    IX->>NP: pushPairStateToBoth(pair, presence)
    NP->>PR: socketsOf(A's token)
    NP-->>A: pair_state { status: paired, partnerOnline: false }
    B->>SC: WebSocket open, hello
    SC-->>B: pair_state { status: paired, partnerOnline: true }
    SC->>PR: add(B's token, socket)
    SC->>NP: pushPairStateToPartner(pair, B's token)
    NP-->>A: pair_state { status: paired, partnerOnline: true }
    B->>SC: socket closes
    SC->>PR: remove(B's token, socket)
    SC->>NP: pushPairStateToPartner(pair, B's token)
    NP-->>A: pair_state { status: paired, partnerOnline: false }
```

Things to notice:
- Each partner gets their own `pair_state`, built by `pairStateFor`, because `partnerOnline` is about the other player.
- One player can have several sockets (two tabs, phone and laptop). A push goes to all of them, and a player is online while at least one is open.
- `request-handler.ts` never imports anything about sockets. It calls `onPlayerJoined`, and `index.ts` decides that means a push. This is dependency inversion: the socket detail plugs into the HTTP code, not the other way round.
- An `unknown_player` hello is never registered, so made-up tokens take no memory and trigger no pushes.
- A socket that says `hello` twice is removed under the old token first, so it never counts as two players.

## Flow 5: Leave a pair

Either partner can end the pair at any time. Leaving is **confirmed**, not optimistic: the leaver forgets their token only after the server says the pair has ended. If the `leave` message were lost and the token already gone, the leaver could not retry and the partner would be stuck in a pair with nobody.

```mermaid
sequenceDiagram
    participant A as A's browser (leaver)
    participant SC as server connection.ts
    participant HM as handle-message.ts
    participant P as pairing.ts
    participant NP as notify-pair.ts
    participant B as B's browser

    A->>A: Leave pair, "Yes, leave", shows "Leaving..."
    A->>SC: { type: leave }
    SC->>HM: handleMessage(leave, { senderToken: A's token, ... })
    HM->>P: leavePair(store, A's token, now)
    P-->>HM: { ok: true, pair (ended) }
    HM-->>SC: { kind: pair_changed, pair }
    SC->>NP: pushPairStateToBoth(pair, presence)
    NP-->>A: pair_state { status: ended }
    NP-->>B: pair_state { status: ended }
    A->>A: leave was requested, so forgetPair(): start screen
    B->>B: EndedScreen; Start over calls forgetPair()
```

Things to notice:
- `leave` carries no token. The server uses the token from this socket's earlier `hello` (the closure in `connection.ts`). Before a successful `hello`, it replies `error: not_identified`.
- `leavePair` is idempotent: leaving an ended pair succeeds and keeps the first `endedAt`, so a retry after a dropped connection is safe.
- Both partners get the same `ended` fact. The client tells them apart with `leaveRequestedRef` in `use-session.ts`: the leaver goes straight to the start screen, the partner sees the calm ended screen.
- Leaving while waiting cancels the invite. The code then refuses with `invite_ended`, with no extra code.
- `handleMessage` returns what to do as data (`MessageOutcome`) and `connection.ts` does it: a functional core with an imperative shell.
- Leaving also cancels any game in progress (`cancelActiveGame`), and both get `game_state { cancelled }`. A cancelled game shows nothing, not even rounds both had answered.
- Not yet: hiding history after leaving (lands with SQLite).

## Flow 6: Play "Guess my answer"

Both partners get the same questions at the same time. Each one picks their own answer, and a round is a match if they picked the same option. **No answer is sent to anyone until the game is finished.**

### The state machine (`game.ts`)

```mermaid
stateDiagram-v2
    [*] --> lobby: first Start (game created)
    lobby --> lobby: one Start
    lobby --> answering: second Start (round 1)
    answering --> answering: first answer (locked in)
    answering --> answering: second answer, more rounds left (next round)
    answering --> finished: second answer on the last round
    lobby --> cancelled: a partner leaves
    answering --> cancelled: a partner leaves
    finished --> [*]
    cancelled --> [*]
```

Things to notice:
- **"The second one triggers it."** The second Start opens round 1; the second answer completes the round and opens the next. That decision lives in one place (`answer()` in `game.ts`), so a round can never complete twice.
- "Locked in" is data (`answers.a` is set), not its own state.
- Every event is checked: a wrong phase, an invalid option or a changed answer is refused with a reason. Repeating the same Start or the same answer is a harmless retry.
- `applyEvent` never changes the game it is given; it returns a new one. New phases are built from `baseOf(game)`, so fields of an old phase (like `answers`) cannot leak into the next.
- The timer is deliberately not here yet (see "Cut from the first version" in the README).

### One round on the wire

```mermaid
sequenceDiagram
    participant A as A's browser
    participant SC as server connection.ts
    participant HM as handle-message.ts
    participant PL as play.ts
    participant G as game.ts
    participant GS as in-memory-game-store.ts
    participant NP as notify-pair.ts
    participant B as B's browser

    A->>SC: { type: submit_answer, option: 2 }
    SC->>HM: handleMessage
    HM->>PL: playerAction(deps, A's token, { answer, 2 })
    PL->>GS: findActiveGame(pair)
    PL->>G: applyEvent(game, { answer, slot: a, option: 2 })
    G-->>PL: answering, answers { a: 2 }
    PL->>GS: saveGame
    HM-->>SC: { kind: game_changed, pair, record }
    SC->>NP: pushGameStateToBoth
    NP-->>A: game_state { answering, yourAnswer: 2, partnerLockedIn: false }
    NP-->>B: game_state { answering, yourAnswer: null, partnerLockedIn: true }
    B->>SC: { type: submit_answer, option: 0 }
    Note over SC,G: same path; the second answer saves round 1 into results and opens round 2
    NP-->>A: game_state { answering, round: 1, yourAnswer: null, ... }
    NP-->>B: game_state { answering, round: 1, yourAnswer: null, ... }
    Note over A,B: ... after the last round: game_state { finished, rounds, matches } to both
```

### Three layers that stop an early reveal

| Layer | Where | What it guarantees |
|---|---|---|
| State machine | `game.ts` | A round only completes when both answers are in; a cancelled game never moves to `finished`. |
| View | `game-view.ts` | `gameViewFor` is the only exit. While `answering` it sends whether the partner locked in, never what, and never any earlier round from `results`. Only `finished` sends answers. |
| Type | `shared/src/index.ts` | The `answering` variant of `GameView` has no field for the partner's answer, so even a mistake in the view would not compile. |

Storing an answer is not the same as showing it: `results` fills up during the game, but nothing reads it for players until `finished`. Tests check whole views with `toEqual`, so any extra field fails them.

### Resume, cancel, and the reveal

- **Resume:** on `hello`, the server sends the latest game for the pair. A player who reloads mid-round lands on the same question, with their lock still in place.
- **Cancel:** leaving cancels the active game (Flow 5). The cancelled game is kept as history, but shows nothing.
- **The reveal is client-only.** The `finished` view already has every answer, so flipping rounds is local state in `results-screen.tsx`, and each phone flips at its own pace.
- **Play again** sends `start_game`, which creates a new game in the lobby and pushes it to both. `use-held-results.ts` keeps the finished game on the partner's screen until they tap Play again themselves, with a note that the other is ready.
- One game at a time: the stores are async, so between `findActiveGame` and `saveGame` Node could start another message. Two Starts at once would both find no game and both create one. Every message therefore goes through the serial queue (`serial-queue.ts`), so B's Start runs after A's and joins A's game. The store also refuses a second active game (the unique index), as a backstop.

## Which screen App shows

`App.tsx` picks a screen from the session alone:

| Session | Screen |
|---|---|
| `connecting` | "Connecting..." |
| `needs_pairing` | `StartScreen`: create an invite, or join with a code |
| `connected`, `waiting_for_partner`, with an invite | `WaitingScreen`: the code and a countdown from `expiresAt` |
| `connected`, `paired`, results still held | `ResultsScreen`: the reveal, kept until this player taps Play again |
| `connected`, `paired`, no game or `cancelled` | `PairedScreen`: tonight's game, partner here or away, Start |
| `connected`, `paired`, `lobby` | `LobbyScreen`: waiting for the partner, or "tap Start" |
| `connected`, `paired`, `answering` | `QuestionScreen` (remounted per round with `key={game.round}`) |
| `connected`, `paired`, `finished`, released | "Connecting..." for a moment, until the new lobby arrives |
| `connected`, `ended` | `EndedScreen`: "This pair has ended" and Start over (only the partner who did not leave sees it) |

## Flow 7: Reconnect, heartbeat and storage

A dropped connection is normal on a phone. The client recovers by itself, and the server keeps everything in SQLite, so even a server restart is just another reconnect.

```mermaid
sequenceDiagram
    participant UI as App.tsx
    participant US as use-session.ts
    participant CC as client connection.ts
    participant SC as server connection.ts
    participant DB as SQLite or Turso (database.ts)

    Note over CC,SC: the socket closes, or goes silent (heartbeat: no message for 25 s, then no answer to ping for 10 s)
    CC-->>US: onClose (a silent socket is reported the same way)
    US-->>UI: session stays connected, reconnecting: true (banner, ServerButtons wait)
    loop until it connects
        US->>US: wait reconnectDelay(attempt), or retry now on "online" / tab visible
        US->>CC: connectToServer
    end
    CC->>SC: hello { playerToken }
    SC->>DB: find pair and latest game
    SC-->>CC: pair_state, game_state
    CC-->>US: first message: attempt count back to 0
    US-->>UI: reconnecting: false, same screen with the current state
```

Things to notice:
- **Backoff with jitter.** The wait doubles from 0.5 s up to 10 s, and each client picks a random point in the upper half, so thousands of phones dropped by one restart do not come back in the same instant (the thundering herd).
- **The screen is never swapped out.** The banner sits beside it, so local state (a picked option, the reveal step, held results) survives the drop.
- **Nothing is queued.** Buttons that need the server wait; the reveal keeps working because it is local. A `leave` that may have been lost is resent after `hello`, which is safe because leaving is idempotent.
- **Two heartbeats.** The server sends protocol pings, which browsers answer automatically. Browser JavaScript cannot send those, so the client sends an app-level `ping` message instead.
- **Storage is behind interfaces.** Only `index.ts` knows SQLite is used. Contract tests run the same suite against the in-memory and SQLite stores.
- **Async storage, one message at a time.** Turso answers over the network, so every store method returns a Promise, and `await` spread up through pairing, play, `handleMessage` and the HTTP routes ("async is contagious"). While one message awaits the database, Node can start another, so two read-change-save steps could interleave and the second save would overwrite the first (a lost update). The serial queue runs them one after another. That works because there is one server process; with several, the database would have to refuse conflicting saves instead.
- **Where the data lives.** Locally a file, `server/data/tonight.db`. On the host, Turso (`DATABASE_URL`, `DATABASE_AUTH_TOKEN`), so a sleeping or redeployed server loses nothing.
- **One active game per pair** is enforced twice: in code, and by the partial unique index `one_active_game_per_pair` in the database.
- The database holds every token, so `server/data/` is in `.gitignore`, and the Turso token is only ever an environment variable.

## Deployment

Three free services, one job each:

```mermaid
flowchart LR
    B[Browser] -- "page, /pairs, /health (HTTPS)" --> V[Vercel: static client + rewrites]
    V -- "rewrite /pairs, /pairs/join, /health" --> R[Render: Node server, Singapore]
    B -- "WebSocket (wss), direct" --> R
    R -- "SQL over the network" --> T[(Turso: SQLite, Tokyo)]
    U[Uptime monitor] -- "GET /health every few minutes" --> R
```

| Piece | Where | Settings |
|---|---|---|
| Client | Vercel, Root Directory `client` | `VITE_SERVER_URL=wss://<server>.onrender.com`, baked into the bundle at build time, so changing it needs a redeploy. `vercel.json` rewrites the HTTP routes, so the browser only talks to its own origin (no CORS). |
| Server | Render, free web service, repo root | Build `npm ci` (at the root, so the `@tonight/shared` link exists). Start `npm start -w server`: plain `node src/index.ts`, Node 24 strips the types. `PORT` is set by Render; `DATABASE_URL` and `DATABASE_AUTH_TOKEN` point at Turso. Health check path `/health`. |
| Database | Turso | Checked with `server/scripts/check-database.ts`: tables created, foreign keys enforced. |

Things to notice:
- **Why not all on Vercel.** Its functions are short-lived copies that cannot hold our socket map, keep sockets open all evening, or keep a file. Vercel serves the static client; one long-running process on Render holds the sockets.
- **Sleeping.** Render's free plan sleeps after 15 quiet minutes and takes about a minute to wake. An uptime monitor calling `/health` keeps it awake; `wakeServer()` and `WakingHint` cover the times it sleeps anyway. Sleeping loses nothing, because the data is in Turso.
- **Config from the environment** (twelve-factor): the same code runs locally and on the host; only `PORT`, `DATABASE_URL`, `DATABASE_AUTH_TOKEN` and `VITE_SERVER_URL` differ.
- **Latency.** Render (Singapore) to Turso (Tokyo) is a few tens of milliseconds per query, and a message makes 2 to 4 queries. Moving the database closer is a settings change, not a code change.

