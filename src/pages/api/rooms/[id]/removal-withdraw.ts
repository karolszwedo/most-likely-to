import type { APIRoute } from "astro";
import { actionAnswer, bodyNick, OUTSIDE_ROOM, readJsonBody, refuseForeignPost } from "@/lib/rooms/json-route";
import { ringLobby, withdrawRemovalVote } from "@/lib/rooms/server";
import { PLAYER_TOKEN_PATTERN, playerCookieName, UUID_PATTERN } from "@/lib/rooms/tokens";
import { createClient, createSessionlessClient } from "@/lib/supabase";

const OP = "removal-withdraw";

// "Cofnij": the caller's "Za" in the vote to remove a player taken back (S-31, decision 7;
// context/changes/removal-vote/plan.md, Faza 2 #3), for every player who gave one, the host by the session, a guest by
// the room's cookie. Taking back the last "Za" ends the vote without a removal, and its target gets a pause (decision
// 11). The body carries the target's nick as the screen shows it ({nick}); it goes only into withdraw_removal_vote's
// POST body, never into a URL or a log line. The answer is {ok: true} or {error: code} (src/lib/rooms/json-route.ts):
// removal_not_for when no vote over that nick runs or the caller has no "Za" in it, room_closed. Every screen learns
// the new count, or the end of the vote, from the bell. Without a session for a guest, as "Za"
// (src/pages/api/rooms/[id]/removal-vote.ts); the one log line is actionAnswer's {op, outcome, roomId[, status]}.
export const POST: APIRoute = async (context) => {
  const refused = refuseForeignPost(context, OP);
  if (refused) return refused;

  const roomId = context.params.id ?? "";
  if (!UUID_PATTERN.test(roomId)) return actionAnswer(OP, undefined, OUTSIDE_ROOM);

  const body = await readJsonBody(context, OP);
  if (!body.ok) return body.response;
  const nick = bodyNick(body.body);
  if (nick === undefined) return actionAnswer(OP, roomId, { ok: false, reason: "invalid_body" });

  // A cookie in another form is not ours (withdraw_removal_vote would raise on it), so it counts as none.
  const cookie = context.cookies.get(playerCookieName(roomId))?.value;
  const playerToken = cookie !== undefined && PLAYER_TOKEN_PATTERN.test(cookie) ? cookie : null;
  if (!context.locals.user && !playerToken) return actionAnswer(OP, roomId, OUTSIDE_ROOM);

  // A guest by the token alone, with no session; the host by the session (decision 6).
  const supabase =
    playerToken !== null ? createSessionlessClient() : createClient(context.request.headers, context.cookies);
  if (!supabase) return actionAnswer(OP, roomId, { ok: false, reason: "service_unavailable" });

  const result = await withdrawRemovalVote(supabase, roomId, nick, playerToken);
  if (result.ok) await ringLobby(context.locals, supabase, roomId);
  return actionAnswer(OP, roomId, result);
};
