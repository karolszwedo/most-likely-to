import type { APIRoute } from "astro";
import { htmlLang } from "@/lib/i18n";
import { askedLang } from "@/lib/i18n/screen-lang";
import { logEvent } from "@/lib/log";
import { jsonAnswer } from "@/lib/rooms/json-route";
import { leaderQuestionsLeft, roomLobby, roomView } from "@/lib/rooms/server";
import { PLAYER_TOKEN_PATTERN, playerCookieName, UUID_PATTERN } from "@/lib/rooms/tokens";
import { createClient, createSessionlessClient } from "@/lib/supabase";

const ROUTE = "/api/rooms/[id]/lobby";

// The room's state the room screen fetches after each bell and on its own poll (ROOM_POLL_MS), with the round's
// question as text in the screen's language (RoomView, src/lib/rooms/shared.ts; english-version): the one the screen
// asks for in ?lang=, so a player's switch of the language holds at once and with cookies blocked, else the request's own
// (locals.lang); another value is a 400. The database is the source of truth, the channel only says "check". The host is
// recognised by the session, a guest by the room's cookie; a leader (the host or a co-host, S-07) also learns whether
// questions are left once a round is revealed or skipped, and gets the players' link on this request's origin (S-09),
// so a link replaced by a removal reaches every leader with the next fetch. Anyone else, a malformed id and a room that
// does not exist get the same 404, so the endpoint does not tell which rooms exist.
export const GET: APIRoute = async (context) => {
  const roomId = context.params.id ?? "";
  if (!UUID_PATTERN.test(roomId)) {
    return jsonAnswer({ error: "not_found" }, 404);
  }
  const lang = askedLang(context.url.searchParams, htmlLang(context.locals.lang));
  if (lang === null) {
    return jsonAnswer({ error: "invalid_lang" }, 400);
  }

  // A guest of the room (a cookie of the room in the token's form) fetches without a session, and the middleware reads
  // no user for it: room_lobby knows a guest by the token, and the screen fetches at once after its own "Za" in a vote
  // to remove a player, before the bell wakes the others, so with the session the first account in Supabase's gateway
  // log after a vote would be the voter's (implementation review F1 of context/changes/removal-vote; decision 6). The
  // host, with no such cookie, is known by the session.
  const playerToken = context.cookies.get(playerCookieName(roomId))?.value;
  const supabase =
    playerToken !== undefined && PLAYER_TOKEN_PATTERN.test(playerToken)
      ? createSessionlessClient()
      : createClient(context.request.headers, context.cookies);
  if (!supabase) {
    return jsonAnswer({ error: "service_unavailable" }, 503);
  }

  const result = await roomLobby(supabase, roomId, playerToken);
  if (!result.ok) {
    return jsonAnswer({ error: result.reason }, result.reason === "service_unavailable" ? 503 : 500);
  }
  if (!result.lobby) {
    // A stranger guessing ids, a host whose session did not refresh and a phone that dropped the cookie all end here
    // (audit L3); the flags tell them apart, never the values.
    logEvent("warn", {
      route: ROUTE,
      roomId,
      hasUser: Boolean(context.locals.user),
      hasPlayerCookie: playerToken !== undefined,
    });
    return jsonAnswer({ error: "not_found" }, 404);
  }
  return jsonAnswer(roomView(result.lobby, roomId, leaderQuestionsLeft(result.lobby), context.url.origin, lang));
};
