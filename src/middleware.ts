import { defineMiddleware } from "astro:middleware";
import { readUser } from "@/lib/auth-user";
import { devPreviewLang } from "@/lib/i18n";
import { LANG_COOKIE, screenLang } from "@/lib/i18n/screen-lang";
import { PLAYER_TOKEN_PATTERN, playerCookieName, UUID_PATTERN } from "@/lib/rooms/tokens";
import { withSecurityHeaders } from "@/lib/security-headers";
import { createClient, getPublicSupabaseConfig } from "@/lib/supabase";

// "Twoje gry" (S-13): the host's list of own games, and under the same prefix a game's history (S-26, /gry/<id>), for a
// signed-in host only.
const PROTECTED_ROUTES = ["/gry"];

// The routes of "Za" and "Cofnij" in a vote to remove a player (removal-vote), with the room's id; with a slash at the
// end too, since Astro (trailingSlash "ignore") hands that path to the same route (implementation review, F4).
const REMOVAL_MOVE = /^\/api\/rooms\/([^/]+)\/removal-(?:vote|withdraw)\/?$/;
// The room's state the screen fetches after each bell, after its own move and on its poll, with the room's id.
const ROOM_STATE = /^\/api\/rooms\/([^/]+)\/lobby\/?$/;

// A request of a guest of the room, known by the room's cookie, that goes to Supabase without a session: "Za" or
// "Cofnij" in a vote to remove a player (a POST to one of those routes) and the room's state (a GET of it), with a
// cookie of that room in the token's form, the one the route itself takes the guest by
// (src/pages/api/rooms/[id]/removal-vote.ts, lobby.ts). Without such a cookie the caller is the host, known by the
// session. The room's state is here too since the screen fetches it at once after its own "Za" (RoomScreen's act),
// before the bell wakes the other screens: with the session, the first account in the gateway log after a vote would
// be the voter's (implementation review, F1).
function guestWithoutSession(method: string, pathname: string, cookie: (name: string) => string | undefined): boolean {
  const route = method === "POST" ? REMOVAL_MOVE : method === "GET" ? ROOM_STATE : null;
  const roomId = route?.exec(pathname)?.[1];
  if (roomId === undefined || !UUID_PATTERN.test(roomId)) return false;
  const token = cookie(playerCookieName(roomId));
  return token !== undefined && PLAYER_TOKEN_PATTERN.test(token);
}

// Every answer it returns, a redirect too, leaves with the security headers (src/lib/security-headers.ts). Their
// Content-Security-Policy lets the page connect to Realtime at the same SUPABASE_URL the room's page hands its screen.
export const onRequest = defineMiddleware(async (context, next) => {
  const supabaseUrl = getPublicSupabaseConfig()?.supabaseUrl ?? null;
  // removal-vote (plan review, F1; implementation review, F1; decision 6 of context/changes/removal-vote/change.md): a
  // guest's "Za" or "Cofnij", and a guest's fetch of the room's state, carry no session to Supabase in any call of the
  // request, so a guest signed in to an account of their own leaves it in no gateway log next to the move. The route
  // calls the database without a session; here the request gets no session client at all, since reading the user would
  // ask Auth with the session (GET /auth/v1/user), and even a client only made may refresh an expired session in the
  // background (@supabase/ssr's createServerClient loads the session for its onAuthStateChange). locals.user stays
  // null; the database knows the guest by the token.
  const sessionless = guestWithoutSession(
    context.request.method,
    context.url.pathname,
    (name) => context.cookies.get(name)?.value,
  );
  const supabase = sessionless ? null : createClient(context.request.headers, context.cookies);

  // The screen's language (S-27): the person's own pick (the switch's cookie), else their browser's; no page adds one of
  // its own, as the game has none. A preview (/dev/*, `astro dev` only) takes it from its ?lang=.
  context.locals.lang =
    devPreviewLang(context.url) ??
    screenLang(context.cookies.get(LANG_COOKIE)?.value, context.request.headers.get("Accept-Language"));

  if (supabase) {
    context.locals.user = await readUser(supabase.auth);
  } else {
    context.locals.user = null;
  }

  // A signed-in host has nothing to do on the sign-in screens and goes home. Sign-in errors (S-05, and Supabase's OAuth
  // state errors) come back to /auth/signin with ?error= or ?error_code=, so those still reach a host with a session.
  const { pathname, searchParams } = context.url;
  if (
    context.locals.user &&
    pathname.startsWith("/auth/") &&
    !searchParams.has("error") &&
    !searchParams.has("error_code")
  ) {
    return withSecurityHeaders(context.redirect("/"), supabaseUrl);
  }

  if (PROTECTED_ROUTES.some((route) => context.url.pathname.startsWith(route))) {
    if (!context.locals.user) {
      return withSecurityHeaders(context.redirect("/auth/signin"), supabaseUrl);
    }
  }

  return withSecurityHeaders(await next(), supabaseUrl);
});
