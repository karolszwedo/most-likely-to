import type { APIRoute } from "astro";
import { actionAnswer, bodyNick, OUTSIDE_ROOM, readJsonBody, refuseForeignPost } from "@/lib/rooms/json-route";
import { ringLobby, voteToRemove } from "@/lib/rooms/server";
import { PLAYER_TOKEN_PATTERN, playerCookieName, UUID_PATTERN } from "@/lib/rooms/tokens";
import { createClient, createSessionlessClient } from "@/lib/supabase";

const OP = "removal-vote";

// "Za" in the vote to remove a player (S-31, PRD FR-032; context/changes/removal-vote/plan.md, Faza 2 #3), for every
// player of the room: the host by the session, a guest (a co-host too) by the room's cookie, in the lobby and while the
// game is in play. With no vote running it opens one over the guest with that nick, and opening is the caller's "Za";
// with the vote over that guest running it adds the caller's "Za". Once the "Za" reach the threshold the database
// removes the guest in the same move, as a leader's "Usuń" does (S-09). The body carries the target's nick as the
// screen shows it ({nick}); it goes only into vote_to_remove's POST body, never into a URL or a log line. The answer is
// {ok: true}, whether or not anyone was removed, or {error: code} (src/lib/rooms/json-route.ts): removal_self,
// removal_busy, removal_paused, removal_already_for, player_unknown, room_closed. Every screen learns the vote, its
// count and a removal from the bell, the caller's own too.
// A guest's "Za" goes to the database without a session (createSessionlessClient), and the middleware reads no user for
// it (src/middleware.ts), so a guest signed in to an account of their own leaves it in no log next to the move
// (plan review, F1). The one log line is actionAnswer's {op, outcome, roomId[, status]}: nothing about the caller or
// the target.
export const POST: APIRoute = async (context) => {
  const refused = refuseForeignPost(context, OP);
  if (refused) return refused;

  const roomId = context.params.id ?? "";
  if (!UUID_PATTERN.test(roomId)) return actionAnswer(OP, undefined, OUTSIDE_ROOM);

  const body = await readJsonBody(context, OP);
  if (!body.ok) return body.response;
  const nick = bodyNick(body.body);
  if (nick === undefined) return actionAnswer(OP, roomId, { ok: false, reason: "invalid_body" });

  // A cookie in another form is not ours (vote_to_remove would raise on it), so it counts as none.
  const cookie = context.cookies.get(playerCookieName(roomId))?.value;
  const playerToken = cookie !== undefined && PLAYER_TOKEN_PATTERN.test(cookie) ? cookie : null;
  if (!context.locals.user && !playerToken) return actionAnswer(OP, roomId, OUTSIDE_ROOM);

  // A guest by the token alone, with no session; the host by the session (decision 6).
  const supabase =
    playerToken !== null ? createSessionlessClient() : createClient(context.request.headers, context.cookies);
  if (!supabase) return actionAnswer(OP, roomId, { ok: false, reason: "service_unavailable" });

  // Someone who is not a player of this room, another host's room included, answers room_unknown from the database,
  // the same 404 as no room at all.
  const result = await voteToRemove(supabase, roomId, nick, playerToken);
  // Every screen fetches the room's state again: the vote and its count, or the room without the removed guest, whose
  // own screen finds itself outside the room, and every leader's screen the new link.
  if (result.ok) await ringLobby(context.locals, supabase, roomId);
  return actionAnswer(OP, roomId, result);
};
