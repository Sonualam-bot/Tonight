# How it works

How data moves through Tonight, with every file involved. This file is updated as each step of the roadmap lands.

## File map

### shared (types and validation used by both sides)

| File | Job |
|---|---|
| `shared/src/index.ts` | Message types (`ClientMessage`, `ServerMessage`), HTTP body types, and the parse functions that turn untrusted input into typed values or `null`. |

### server

| File | Job |
|---|---|
| `server/src/index.ts` | Startup. Creates the store, presence, the HTTP server and the WebSocket server, and wires them together. The only file that knows both HTTP and sockets, so it supplies `tellPairAboutJoin` to the HTTP layer. |
| `server/src/http/request-handler.ts` | Routing. Looks at method and URL, picks a route, catches unexpected errors as 500. Calls `onPlayerJoined` after a successful join, without knowing about sockets. |
| `server/src/http/read-json-body.ts` | Reads a request body (max 4 KB) and parses it as JSON. Returns `undefined` if it cannot. |
| `server/src/http/pair-routes.ts` | Translates between HTTP and pairing: validates the body, calls pairing, maps results to status codes. |
| `server/src/http/send-json.ts` | Writes a status code and a JSON body to the response. |
| `server/src/pairing.ts` | The pairing rules: create an invite, join with a code (every refusal reason), leave a pair (idempotent). No HTTP, no sockets. |
| `server/src/invite-code.ts` | Generates random invite codes and normalizes what people type. |
| `server/src/pair.ts` | The `Pair` record. Server only, because it holds tokens. |
| `server/src/pair-store.ts` | The `PairStore` interface: save and find pairs. |
| `server/src/in-memory-pair-store.ts` | A `PairStore` backed by a `Map`. Replaced by SQLite in step 10. |
| `server/src/connection.ts` | One WebSocket client: parses each message and replies. Remembers its player's token (a closure), registers it in presence on `hello`, removes it on close, and tells the partner both times. |
| `server/src/handle-message.ts` | Decides what happens for a valid client message and returns it as data (`reply` or `pair_changed`). Pure logic, no sockets; `connection.ts` carries it out. |
| `server/src/presence.ts` | Which sockets are open for each player: a `Map` from token to a `Set` of sockets. Empty Sets are deleted, so "online" means "has a key". |
| `server/src/pair-state.ts` | `pairStateFor`: builds the `pair_state` for one side (`partnerOnline` is about the other player). The only place that builds it. |
| `server/src/notify-pair.ts` | Pushes `pair_state` to one player, to the partner, or to both, on all their open sockets. |
| `server/src/send.ts` | Serializes a `ServerMessage` and sends it to a `MessageSink` (anything with `send(text)`: a real socket, or a recording object in tests). |

### client

| File | Job |
|---|---|
| `client/src/main.tsx` | Mounts React into the page. |
| `client/src/App.tsx` | Root screen. Picks what to show from the session kind. |
| `client/src/screens/start-screen.tsx` | Start screen for a player with no pair. Create an invite or join with a code; shows a kind message for each refusal. Hands the new token to `startSession`. |
| `client/src/screens/waiting-screen.tsx` | Shows A the invite code and a countdown derived from `expiresAt`, and offers Cancel invite (a leave). |
| `client/src/screens/paired-screen.tsx` | Shown once both are in the pair. Shows whether the partner is here, live, and offers Leave pair. |
| `client/src/screens/ended-screen.tsx` | Shown to the partner who did not leave: "This pair has ended" and Start over. |
| `client/src/components/leave-pair.tsx` | A leave button with an in-page "Are you sure?" step, then "Leaving..." until the server confirms. |
| `client/src/hooks/use-now.ts` | The current time, refreshed on an interval, for countdowns. |
| `client/src/hooks/use-session.ts` | Holds the token in React state, connects while a token exists, and exposes the session plus `startSession`, `leave` and `forgetPair`. |
| `client/src/socket/connection.ts` | Thin wrapper over the browser WebSocket. Reports open, message and close (but not closes we caused). |
| `client/src/storage/player-token.ts` | Saves, loads and forgets the token in localStorage. Never throws. |
| `client/src/http/pairs-api.ts` | `createPair` and `joinPair`: HTTP calls to the pairing endpoints. Network failures return `null`; never throws. |
| `client/src/config.ts` | The server's WebSocket address. |
| `client/vite.config.ts` | In dev, proxies `/pairs` to the server so the browser sees one origin (no CORS). |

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
- Not yet: cancelling a game in progress (step 6) and hiding history (steps 9 and 10).

## Which screen App shows

`App.tsx` picks a screen from the session alone:

| Session | Screen |
|---|---|
| `connecting` | "Connecting..." |
| `needs_pairing` | `StartScreen`: create an invite, or join with a code |
| `connected`, `waiting_for_partner`, with an invite | `WaitingScreen`: the code and a countdown from `expiresAt` |
| `connected`, `paired` | `PairedScreen`: "Your partner is here" or "away", updated live |
| `connected`, `ended` | `EndedScreen`: "This pair has ended" and Start over (only the partner who did not leave sees it) |
