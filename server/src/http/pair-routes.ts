import {
  parseJoinPairRequest,
  type CreatePairResponse,
  type JoinPairResponse,
  type JoinRefusal,
} from "@tonight/shared";
import type { PairStore } from "../pair-store.ts";
import { createInvite, joinWithCode } from "../pairing.ts";

/** An HTTP status and the JSON body to send with it. */
export type HttpReply<Body> = {
  status: number;
  body: Body;
};

/**
 * HTTP status for each refusal.
 * Typed as a Record so adding a new refusal is a compile error until it gets a status.
 */
const STATUS_BY_REFUSAL: Record<JoinRefusal, number> = {
  code_not_found: 404,
  code_expired: 410,
  invite_ended: 410,
  code_already_used: 409,
  own_invite: 409,
  already_paired: 409,
};

/**
 * Handles `POST /pairs`: starts a pair and returns A's invite.
 *
 * @param store - Where pairs are kept.
 * @param now - The current time.
 * @returns 201 Created with A's token and the invite code.
 */
export async function handleCreatePair(
  store: PairStore,
  now: Date,
): Promise<HttpReply<CreatePairResponse>> {
  const invite = await createInvite(store, now);
  return {
    status: 201,
    body: { ...invite, inviteCodeExpiresAt: invite.inviteCodeExpiresAt.toISOString() },
  };
}

/**
 * Handles `POST /pairs/join`: validates the body, then tries to join.
 *
 * @param store - Where pairs are kept.
 * @param body - The parsed JSON body, of unknown shape.
 * @param now - The current time.
 * @returns 200 with B's token, or a 4xx status with the refusal reason.
 */
export async function handleJoinPair(
  store: PairStore,
  body: unknown,
  now: Date,
): Promise<HttpReply<JoinPairResponse>> {
  const request = parseJoinPairRequest(body);
  if (request === null) {
    return { status: 400, body: { ok: false, reason: "invalid_request" } };
  }

  const result = await joinWithCode(store, request.code, request.existingToken, now);
  if (!result.ok) return { status: STATUS_BY_REFUSAL[result.reason], body: result };

  return { status: 200, body: result };
}
