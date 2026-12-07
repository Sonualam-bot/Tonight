import { randomUUID } from "node:crypto";
import type { JoinRefusal } from "@tonight/shared";
import type { Pair } from "./pair.ts";
import type { PairStore } from "./pair-store.ts";
import { generateInviteCode, normalizeInviteCode } from "./invite-code.ts";

/** How long an invite code stays valid. */
const INVITE_CODE_LIFETIME_MS = 10 * 60 * 1000;

/** What Partner A's phone receives after creating an invite. */
export type CreatedInvite = {
  playerToken: string;
  inviteCode: string;
  inviteCodeExpiresAt: Date;
};

/**
 * Starts a new pair for Partner A and issues an invite code for Partner B.
 *
 * @param store - Where pairs are kept.
 * @param now - The current time, passed in so tests can control it.
 * @returns A's secret token and the invite code to share.
 */
export async function createInvite(store: PairStore, now: Date): Promise<CreatedInvite> {
  const pair: Pair = {
    id: randomUUID(),
    inviteCode: await generateUniqueInviteCode(store),
    inviteCodeExpiresAt: new Date(now.getTime() + INVITE_CODE_LIFETIME_MS),
    status: "waiting_for_partner",
    playerAToken: randomUUID(),
    playerBToken: null,
    createdAt: now,
    endedAt: null,
  };

  await store.savePair(pair);

  return {
    playerToken: pair.playerAToken,
    inviteCode: pair.inviteCode,
    inviteCodeExpiresAt: pair.inviteCodeExpiresAt,
  };
}

/** Outcome of trying to join with a code. */
export type JoinResult =
  | { ok: true; playerToken: string }
  | { ok: false; reason: JoinRefusal };

/**
 * Lets Partner B join a pair using A's invite code.
 * Issues B a fresh token: each token belongs to exactly one pair, forever.
 *
 * @param store - Where pairs are kept.
 * @param typedCode - The code as B typed it.
 * @param existingToken - B's current token, or `null` if B has never paired.
 * @param now - The current time, passed in so tests can control it.
 * @returns B's new token, or the reason the join was refused.
 */
export async function joinWithCode(
  store: PairStore,
  typedCode: string,
  existingToken: string | null,
  now: Date,
): Promise<JoinResult> {
  const pair = await store.findPairByInviteCode(normalizeInviteCode(typedCode));
  if (pair === undefined) return { ok: false, reason: "code_not_found" };

  const refusal = await findJoinRefusal(store, pair, existingToken, now);
  if (refusal !== null) return { ok: false, reason: refusal };

  await cancelOwnPendingInvite(store, existingToken, now);

  const playerToken = randomUUID();
  await store.savePair({ ...pair, playerBToken: playerToken, status: "paired" });
  return { ok: true, playerToken };
}

/** @returns Why this player may not join this pair, or `null` if they may. */
async function findJoinRefusal(
  store: PairStore,
  pair: Pair,
  existingToken: string | null,
  now: Date,
): Promise<JoinRefusal | null> {
  if (pair.status === "ended") return "invite_ended";
  if (pair.status === "paired") return "code_already_used";
  if (now >= pair.inviteCodeExpiresAt) return "code_expired";
  if (existingToken === pair.playerAToken) return "own_invite";

  const currentPair =
    existingToken === null ? undefined : await store.findPairByPlayerToken(existingToken);
  if (currentPair?.status === "paired") return "already_paired";

  return null;
}

/**
 * Ends the joining player's own unused invite, if they have one.
 * Safe to do automatically: no other person is in that pair.
 */
async function cancelOwnPendingInvite(
  store: PairStore,
  existingToken: string | null,
  now: Date,
): Promise<void> {
  if (existingToken === null) return;

  const ownPair = await store.findPairByPlayerToken(existingToken);
  if (ownPair?.status !== "waiting_for_partner") return;

  await store.savePair({ ...ownPair, status: "ended", endedAt: now });
}

/** Generates invite codes until one is not used by any pair, past or present. */
async function generateUniqueInviteCode(store: PairStore): Promise<string> {
  let code = generateInviteCode();
  while ((await store.findPairByInviteCode(code)) !== undefined) {
    code = generateInviteCode();
  }
  return code;
}

/** The result of leaving a pair. */
export type LeaveResult =
  | { ok: true; pair: Pair }
  | { ok: false; reason: "unknown_player" };

/**
 * Ends the pair this player belongs to. Either partner can do it, at any time,
 * without the other's agreement.
 * Idempotent: leaving an already ended pair succeeds and changes nothing, so a
 * retry after a dropped connection is safe.
 *
 * @param store - Where pairs are kept.
 * @param token - The token of the player who is leaving.
 * @param now - The current time.
 * @returns The pair as it is after leaving, or a refusal if the token matches no pair.
 */
export async function leavePair(store: PairStore, token: string, now: Date): Promise<LeaveResult> {
  const pair = await store.findPairByPlayerToken(token);
  if (pair === undefined) return { ok: false, reason: "unknown_player" };

  // Already ended: keep the first endedAt, so a retry never rewrites history.
  if (pair.status === "ended") return { ok: true, pair };

  const ended: Pair = { ...pair, status: "ended", endedAt: now };
  await store.savePair(ended);
  return { ok: true, pair: ended };
}
